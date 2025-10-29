import { isAllowedByRobots } from '~/robots/robotsClient';
import { type BrowserDeps } from '~/scraper/playwrightClient';
import { fetchRenderedHTML, type ScrapeResult } from '~/scraper/scraper';

/**
 * A single queued request with depth, retry policy, and an AbortController for cancellation.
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

export interface QueueEvents {
  /** called when an item begins processing */
  onStart?(item: QueueItem): void;
  /** called when an item completes successfully with scrape result */
  onSuccess?(item: QueueItem, result: ScrapeResult): void | Promise<void>;
  /** called when an item exhausts retries or fails fatally */
  onError?(item: QueueItem, error: unknown): void;
  /** called when an item is skipped (robots, depth, canceled, aborted) */
  onSkip?(item: QueueItem, reason: string): void;
  /** called when the queue fully drains */
  onDrain?(): void;
}

export interface QueueConfig {
  maxRequests: number; // overall limit across a run
  maxDepth: number;
  rateWindowMs: number; // 90s window
  maxPerWindow: number; // 5 requests
  baseDelayMs: number; // baseline inter-request delay
  userAgent?: string;
  robotsEnabled?: boolean;
}

export interface EnqueueOptions {
  depth: number;
  maxRetries?: number;
}

export class RequestQueue {
  private queue: QueueItem[] = [];
  private active = false;
  private stopped = false;
  private completedCount = 0;
  private recentTimestamps: number[] = [];
  private robotsCache = new Map<string, Promise<RobotsTxtRuleSet>>();
  private currentItem: QueueItem | null = null;
  private scrapedUrls = new Set<string>(); // Track all URLs that have been scraped

  constructor(
    private deps: BrowserDeps,
    private cfg: QueueConfig,
    private events: QueueEvents = {},
  ) {}

  /** Enqueue a URL for processing at a given link depth. Returns the item id or null if already scraped. */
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

  /** Stop the queue and abort pending/current items with a skip reason. */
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

  /** Get dynamic queue stats, including pending and completed counts. */
  getStats() {
    return {
      pending: this.queue.length,
      completed: this.completedCount,
      limit: this.cfg.maxRequests,
      recentRate: this.recentTimestamps.length,
    };
  }

  /** internal processing loop respecting rate limits, robots, and retries */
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
          const waitFor = this.cfg.rateWindowMs - (now - this.recentTimestamps[0]) + 25;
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
            timeoutMs: 30_000,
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

  /** sleep helper with abort support */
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

// Basic robots.txt parsing placeholder
interface RobotsTxtRuleSet {
  allowAll: boolean;
}
