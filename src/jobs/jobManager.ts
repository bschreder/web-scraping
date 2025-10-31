import { analyzeWithChunking } from '~/llm/ollamaClient';
import { RequestQueue, type QueueConfig } from '~/queue/requestQueue';
import { logger } from '~/utils/logger';
import type { AnalyzeResult } from '~/llm/ollamaClient';
import type { BrowserDeps } from '~/scraper/playwrightClient';

/**
 * Status values for a scraping job.
 * @remarks Used to track job lifecycle.
 */
export type JobStatus = 'pending' | 'running' | 'completed' | 'canceled' | 'error';

/**
 * Configuration for a scraping job.
 * @property url - Initial URL to scrape
 * @property question - Question to answer from scraped data
 * @property systemPrompt - Optional LLM system prompt
 * @property maxDepth - Maximum link-following depth
 * @property maxRequests - Maximum requests allowed
 * @property maxRetries - Maximum retries per request
 * @property timeoutMs - Page load timeout in milliseconds
 */
export interface JobConfig {
  url: string;
  question: string;
  systemPrompt?: string;
  maxDepth: number;
  maxRequests: number;
  maxRetries: number;
  timeoutMs: number;
}

/**
 * Progress snapshot for a scraping job.
 * @property id - Job ID
 * @property status - Current job status
 * @property currentUrl - URL currently being processed
 * @property processed - Number of URLs processed
 * @property totalLimit - Maximum URLs allowed
 * @property pending - Number of URLs pending
 * @property pendingUrls - List of pending URLs
 * @property lastError - Last error message, if any
 * @property answer - Final answer, if found
 * @property links - Latest suggested links
 * @property currentChunks - Chunking progress
 * @property chunkSize - Size of each chunk
 */
export interface JobProgress {
  id: string;
  status: JobStatus;
  currentUrl?: string;
  processed: number;
  totalLimit: number;
  pending: number;
  pendingUrls: string[];
  lastError?: string;
  answer?: string;
  links?: Array<{ url: string; title?: string; priority: number }>;
  currentChunks?: { total: number; processed: number };
  chunkSize?: number;
}

/**
 * In-memory job registry.
 */
const jobs = new Map<string, JobManager>();

/**
 * Orchestrates a multi-step scraping job with queue management and LLM analysis.
 * @remarks Use {@link createJob} to instantiate and start a job.
 */
export class JobManager {
  id: string;
  status: JobStatus = 'pending';
  private queue: RequestQueue;
  private answer?: string;
  private lastError?: string;
  private lastLinks?: Array<{ url: string; title?: string; priority: number }>;
  private currentUrl?: string;
  private subscribers = new Set<(p: JobProgress) => void>();

  /**
   * Create a new JobManager instance.
   * @param deps - Browser dependencies (Playwright, user agent, etc.)
   * @param cfg - Job configuration
   */
  constructor(
    private deps: BrowserDeps,
    private cfg: JobConfig,
  ) {
    this.id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const qCfg: QueueConfig = {
      maxRequests: cfg.maxRequests,
      maxDepth: cfg.maxDepth,
      rateWindowMs: 90_000,
      maxPerWindow: 5,
      baseDelayMs: 250,
      timeoutMs: cfg.timeoutMs,
      userAgent: deps.userAgent,
      robotsEnabled: true,
    };
    this.queue = new RequestQueue(deps, qCfg, {
      onStart: (item) => {
        this.status = 'running';
        this.currentUrl = item.url;
        logger.debug({ jobId: this.id, url: item.url, depth: item.depth }, 'queue start');
        this.notify();
      },
      onSuccess: async (_item, scrape) => {
        if (!scrape.html) return; // non-HTML: skip
        logger.debug({ jobId: this.id, url: scrape.url }, 'scrape success');

        // Use chunked analysis if chunks are available
        const res: AnalyzeResult = await analyzeWithChunking({
          html: scrape.html,
          question: this.cfg.question,
          systemPrompt: this.cfg.systemPrompt,
          url: scrape.url,
          linkDepth: _item.depth,
          signal: _item.controller.signal,
          chunks: scrape.chunks,
        });

        if (res.status === 'ok') {
          this.answer = res.answer;
          this.status = 'completed';
          logger.info({ jobId: this.id }, 'job completed with answer');
          this.queue.stop('answer_found');
          this.notify();
        } else {
          this.lastLinks = res.links || [];
          logger.debug(
            { jobId: this.id, links: this.lastLinks?.length },
            'analyze suggested links',
          );

          // enqueue next links if within depth
          const nextDepth = _item.depth + 1;
          if (nextDepth <= this.cfg.maxDepth) {
            for (const link of (res.links || []).sort((a, b) => a.priority - b.priority)) {
              this.queue.enqueue(link.url, { depth: nextDepth, maxRetries: this.cfg.maxRetries });
            }
          }
          this.notify();
        }
      },
      onError: (_item, err) => {
        this.lastError = err instanceof Error ? err.message : String(err);
        logger.warn({ jobId: this.id, err: this.lastError }, 'queue item failed');
        this.notify();
      },
      onDrain: () => {
        if (this.status !== 'completed') {
          this.status = this.answer ? 'completed' : 'error';
          if (!this.answer && !this.lastError) this.lastError = 'answer_not_found';
          logger.info({ jobId: this.id, status: this.status }, 'queue drained');
        }
        this.notify();
      },
    });
  }

  /**
   * Start the job by enqueuing the initial URL.
   */
  start() {
    this.queue.enqueue(this.cfg.url, { depth: 1, maxRetries: this.cfg.maxRetries });
  }

  /**
   * Cancel the job and stop the queue.
   */
  cancel() {
    this.status = 'canceled';
    this.queue.stop('canceled');
    this.notify();
  }

  /**
   * Get a snapshot of current job progress.
   * @returns JobProgress object
   */
  toProgress(): JobProgress {
    const stats = this.queue.getStats();
    return {
      id: this.id,
      status: this.status,
      currentUrl: this.currentUrl,
      processed: stats.completed,
      totalLimit: stats.limit,
      pending: stats.pending,
      pendingUrls: this.queue.getPendingUrls(),
      lastError: this.lastError,
      answer: this.answer,
      links: this.lastLinks,
    };
  }

  /**
   * Subscribe to job progress updates.
   * @param fn - Callback invoked with each progress update
   * @returns Unsubscribe function
   */
  subscribe(fn: (p: JobProgress) => void): () => void {
    this.subscribers.add(fn);
    return () => this.subscribers.delete(fn);
  }

  /**
   * Notify all subscribers with the latest job progress.
   * @private
   */
  private notify() {
    const snapshot = this.toProgress();
    for (const fn of this.subscribers) {
      try {
        fn(snapshot);
      } catch {
        // ignore subscriber errors
      }
    }
  }
}

/**
 * Create and start a new scraping job.
 * @param deps - Browser dependencies
 * @param cfg - Job configuration
 * @returns JobManager instance
 * @example
 * const job = createJob(deps, cfg);
 */
export function createJob(deps: BrowserDeps, cfg: JobConfig): JobManager {
  const job = new JobManager(deps, cfg);
  jobs.set(job.id, job);
  job.start();
  return job;
}

/**
 * Get a job by ID.
 * @param id - Job ID
 * @returns JobManager instance or undefined
 */
export function getJob(id: string): JobManager | undefined {
  return jobs.get(id);
}

/**
 * Cancel a job by ID.
 * @param id - Job ID
 */
export function cancelJob(id: string) {
  const job = jobs.get(id);
  if (job) job.cancel();
}
