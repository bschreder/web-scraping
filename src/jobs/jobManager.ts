import { analyzeWithChunking } from '~/llm/ollamaClient';
import { RequestQueue, type QueueConfig } from '~/queue/requestQueue';
import { logger } from '~/utils/logger';
import type { AnalyzeResult } from '~/llm/ollamaClient';
import type { BrowserDeps } from '~/scraper/playwrightClient';

export type JobStatus = 'pending' | 'running' | 'completed' | 'canceled' | 'error';

export interface JobConfig {
  url: string;
  question: string;
  systemPrompt?: string;
  maxDepth: number;
  maxRequests: number;
}

export interface JobProgress {
  id: string;
  status: JobStatus;
  currentUrl?: string;
  processed: number;
  totalLimit: number;
  pending: number;
  lastError?: string;
  answer?: string;
  links?: Array<{ url: string; title?: string; priority: number }>;
  currentChunks?: { total: number; processed: number };
  chunkSize?: number;
}

const jobs = new Map<string, JobManager>();

export class JobManager {
  id: string;
  status: JobStatus = 'pending';
  private queue: RequestQueue;
  private answer?: string;
  private lastError?: string;
  private lastLinks?: Array<{ url: string; title?: string; priority: number }>;
  private currentUrl?: string;
  private subscribers = new Set<(p: JobProgress) => void>();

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
              this.queue.enqueue(link.url, { depth: nextDepth, maxRetries: 2 });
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

  start() {
    this.queue.enqueue(this.cfg.url, { depth: 1, maxRetries: 3 });
  }

  cancel() {
    this.status = 'canceled';
    this.queue.stop('canceled');
    this.notify();
  }

  toProgress(): JobProgress {
    const stats = this.queue.getStats();
    return {
      id: this.id,
      status: this.status,
      currentUrl: this.currentUrl,
      processed: stats.completed,
      totalLimit: stats.limit,
      pending: stats.pending,
      lastError: this.lastError,
      answer: this.answer,
      links: this.lastLinks,
    };
  }

  subscribe(fn: (p: JobProgress) => void): () => void {
    this.subscribers.add(fn);
    return () => this.subscribers.delete(fn);
  }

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

export function createJob(deps: BrowserDeps, cfg: JobConfig): JobManager {
  const job = new JobManager(deps, cfg);
  jobs.set(job.id, job);
  job.start();
  return job;
}

export function getJob(id: string): JobManager | undefined {
  return jobs.get(id);
}

export function cancelJob(id: string) {
  const job = jobs.get(id);
  if (job) job.cancel();
}
