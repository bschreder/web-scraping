import { isAllowedByRobots } from '~/robots/robotsClient';
import { type BrowserDeps } from '~/scraper/playwrightClient';
import { fetchRenderedHTML, type ScrapeResult } from '~/scraper/scraper';

/**
 * A single queued request with depth, retry policy, and an AbortController for cancellation.
 * @property id - Unique identifier for the queue item
 * @property url - URL to be scraped
 * @property depth - Link-following depth
 * @property addedAt - Timestamp when added to queue
 * @property attempts - Number of attempts made
 * @property maxRetries - Maximum retries allowed
 * @property controller - AbortController for cancellation
 */
export interface QueueItem {
  id: string;
  url: string;
  depth: number;
  addedAt: number;
  attempts: number;
  maxRetries: number;
  controller: AbortController;
}

/**
 * Event callbacks for queue lifecycle.
 * @property onStart - Called when an item begins processing
 * @property onSuccess - Called when an item completes successfully
 * @property onError - Called when an item exhausts retries or fails fatally
 * @property onSkip - Called when an item is skipped (robots, depth, canceled, aborted)
 * @property onDrain - Called when the queue fully drains
 */
export interface QueueEvents {
  onStart?(item: QueueItem): void;
  onSuccess?(item: QueueItem, result: ScrapeResult): void | Promise<void>;
  onError?(item: QueueItem, error: unknown): void;
  onSkip?(item: QueueItem, reason: string): void;
  onDrain?(): void;
}

/**
 * Configuration for the request queue.
 * @property maxRequests - Overall limit across a run
 * @property maxDepth - Maximum link-following depth
 * @property rateWindowMs - Rate limit window in ms
 * @property maxPerWindow - Max requests per window
 * @property baseDelayMs - Baseline inter-request delay
 * @property timeoutMs - Page load timeout
 * @property userAgent - User agent string for requests
 * @property robotsEnabled - Whether to respect robots.txt
 */
export interface QueueConfig {
  maxRequests: number;
  maxDepth: number;
  rateWindowMs: number;
  maxPerWindow: number;
  baseDelayMs: number;
  timeoutMs: number;
  userAgent?: string;
  robotsEnabled?: boolean;
}

/**
 * Options for enqueuing a new request.
 * @property depth - Link-following depth
 * @property maxRetries - Maximum retries allowed
 */
export interface EnqueueOptions {
  depth: number;
  maxRetries?: number;
}

/**
 * RequestQueue manages scraping requests, rate limiting, retries, and robots.txt compliance.
 * @remarks Use {@link enqueue} to add URLs and {@link stop} to cancel all pending work.
 */
export class RequestQueue {
  private queue: QueueItem[] = [];
  private active = false;
  private stopped = false;
  private completedCount = 0;
  private recentTimestamps: number[] = [];
  private currentItem: QueueItem | null = null;
  private scrapedUrls = new Set<string>(); // Track all URLs that have been scraped

  constructor(
    private deps: BrowserDeps,
    private cfg: QueueConfig,
    private events: QueueEvents = {},
  ) {}

  /**
   * Enqueue a URL for processing at a given link depth.
   * @param url - URL to enqueue
   * @param opts - Enqueue options
   * @returns Item id or null if already scraped or in queue
   */
  enqueue(url: string, opts: EnqueueOptions): string | null {
    if (this.stopped) throw new Error('queue_stopped');

    // Normalize URL to prevent duplicates (remove trailing slash, hash, etc.)
    const normalizedUrl = this.normalizeUrl(url);

    // Skip if already scraped or in queue
    if (this.scrapedUrls.has(normalizedUrl)) {
      return null; // Already scraped, don't enqueue
    }

    // Check if URL is already in queue
    if (this.queue.some((item) => this.normalizeUrl(item.url) === normalizedUrl)) {
      return null; // Already in queue
    }

    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const item: QueueItem = {
      id,
      url: normalizedUrl,
      depth: opts.depth,
      addedAt: Date.now(),
      attempts: 0,
      maxRetries: opts.maxRetries ?? 3,
      controller: new AbortController(),
    };
    this.queue.push(item);
    this.process();
    return id;
  }

  /**
   * Stop the queue and abort pending/current items with a skip reason.
   * @param reason - Reason for stopping
   */
  stop(reason = 'stopped') {
    this.stopped = true;
    if (this.currentItem) {
      this.currentItem.controller.abort();
    }
    for (const q of this.queue) {
      q.controller.abort();
      this.events.onSkip?.(q, reason);
    }
    this.queue = [];
  }

  /**
   * Get dynamic queue stats, including pending and completed counts.
   * @returns Object with pending, completed, limit, and recentRate
   */
  getStats() {
    return {
      pending: this.queue.length,
      completed: this.completedCount,
      limit: this.cfg.maxRequests,
      recentRate: this.recentTimestamps.length,
    };
  }

  /**
   * Get list of pending URLs in the queue.
   * @returns Array of pending URLs
   */
  getPendingUrls(): string[] {
    return this.queue.map((item) => item.url);
  }

  /**
   * Internal processing loop respecting rate limits, robots, and retries.
   * @private
   */
  private async process() {
    if (this.active) return;
    this.active = true;
    try {
      while (!this.stopped && this.queue.length) {
        if (this.completedCount >= this.cfg.maxRequests) {
          this.stop('max_requests_reached');
          break;
        }
        const next = (this.currentItem = this.queue.shift()!);
        // Depth check (skip if beyond max depth)
        if (next.depth > this.cfg.maxDepth) {
          this.events.onSkip?.(next, 'max_depth_exceeded');
          continue;
        }
        // Rate limiting window cleanup
        const now = Date.now();
        this.recentTimestamps = this.recentTimestamps.filter(
          (t) => now - t < this.cfg.rateWindowMs,
        );
        if (this.recentTimestamps.length >= this.cfg.maxPerWindow) {
          // Requeue and wait until window has space so we don't drop the item
          this.queue.unshift(next);
          const firstTimestamp = this.recentTimestamps[0];
          if (firstTimestamp === undefined) throw new Error('recentTimestamps_empty');
          const waitFor = this.cfg.rateWindowMs - (now - firstTimestamp) + 25;
          try {
            await this.delay(waitFor, next.controller.signal);
          } catch (e) {
            if (e instanceof DOMException && e.name === 'AbortError') {
              break; // stopped
            }
            throw e;
          }
          continue; // re-check conditions from loop start
        }
        // Robots enforcement
        if (this.cfg.robotsEnabled) {
          const allowed = await isAllowedByRobots(next.url).catch(() => true);
          if (!allowed) {
            this.events.onSkip?.(next, 'robots_disallow');
            continue;
          }
        }
        // Inter-request randomized delay
        const jitter = this.cfg.baseDelayMs === 0 ? 0 : 100 + Math.floor(Math.random() * 300);
        try {
          await this.delay(this.cfg.baseDelayMs + jitter, next.controller.signal);
        } catch (e) {
          if (e instanceof DOMException && e.name === 'AbortError') {
            continue; // aborted current item
          }
          throw e;
        }
        this.recentTimestamps.push(Date.now());
        this.events.onStart?.(next);
        try {
          const result = await fetchRenderedHTML(this.deps, {
            url: next.url,
            timeoutMs: this.cfg.timeoutMs,
            retries: next.maxRetries,
            backoffMs: 500,
            signal: next.controller.signal,
            extractContent: true,
            enableChunking: true,
            requestNumber: this.completedCount + 1,
          });
          this.completedCount++;
          // Mark URL as scraped
          this.scrapedUrls.add(this.normalizeUrl(next.url));
          // Await onSuccess to ensure async work completes before considering the item done
          await this.events.onSuccess?.(next, result);
        } catch (err) {
          if (err instanceof DOMException && err.name === 'AbortError') {
            this.events.onSkip?.(next, 'aborted');
            continue;
          }
          next.attempts++;
          if (next.attempts <= next.maxRetries) {
            // requeue with incremental backoff (simple push to end)
            this.queue.push(next);
          } else {
            this.events.onError?.(next, err);
          }
        }
        this.currentItem = null;
      }
      if (!this.queue.length) {
        this.events.onDrain?.();
      }
    } finally {
      this.active = false;
    }
  }

  /**
   * Sleep helper with abort support.
   * @param ms - Milliseconds to sleep
   * @param signal - Optional AbortSignal
   * @returns Promise that resolves after delay or rejects on abort
   * @private
   */
  private delay(ms: number, signal?: AbortSignal) {
    if (!ms) return Promise.resolve();
    return new Promise<void>((resolve, reject) => {
      const t = setTimeout(() => {
        cleanup();
        resolve();
      }, ms);
      const cleanup = () => {
        clearTimeout(t);
        if (signal) signal.removeEventListener('abort', onAbort);
      };
      const onAbort = () => {
        cleanup();
        reject(new DOMException('Aborted', 'AbortError'));
      };
      if (signal) {
        if (signal.aborted) return onAbort();
        signal.addEventListener('abort', onAbort, { once: true });
      }
    });
  }

  /**
   * Normalize URL to prevent duplicate scraping of the same resource.
   * Removes hash fragments, trailing slashes, and standardizes the URL format.
   * @param url - URL to normalize
   * @returns Normalized URL string
   * @private
   */
  private normalizeUrl(url: string): string {
    try {
      const parsed = new URL(url);
      // Remove hash fragment
      parsed.hash = '';
      // Remove trailing slash from pathname (except for root)
      if (parsed.pathname !== '/' && parsed.pathname.endsWith('/')) {
        parsed.pathname = parsed.pathname.slice(0, -1);
      }
      // Sort query parameters for consistent comparison
      if (parsed.search) {
        const params = new URLSearchParams(parsed.search);
        const sortedParams = new URLSearchParams(
          Array.from(params.entries()).sort(([a], [b]) => a.localeCompare(b)),
        );
        parsed.search = sortedParams.toString();
      }
      return parsed.toString().toLowerCase();
    } catch {
      // If URL parsing fails, return original URL lowercased
      return url.toLowerCase();
    }
  }
}
