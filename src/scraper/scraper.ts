import { z } from 'zod';
import { env } from '~/config/env';
import {
  calculateChunkSize,
  chunkContent,
  estimateTokens,
  extractArticle,
} from '~/utils/contentExtractor';
import { logger } from '~/utils/logger';
import { newPage, withBrowser, type BrowserDeps } from './playwrightClient';
import type { Browser } from 'playwright-core';

/**
 * Error type for HTTP 429 rate limiting.
 * @property retryAfterMs - Optional milliseconds to wait before retrying
 */
class RateLimitError extends Error {
  retryAfterMs?: number;
  constructor(message: string, retryAfterMs?: number) {
    super(message);
    this.name = 'RateLimitError';
    this.retryAfterMs = retryAfterMs;
  }
}

/**
 * Detects the browser's user agent by navigating to example.com and strips "Headless" if present.
 * Caches the result to avoid repeated lookups.
 *
 * @param deps - Browser connection dependencies
 * @returns The cleaned user agent string without "Headless"
 */
/**
 * Detects the browser's user agent and strips "Headless" if present.
 * Caches the result to avoid repeated lookups.
 * @param deps - Browser connection dependencies
 * @returns Cleaned user agent string
 */
let cachedUserAgent: string | null = null;
async function detectAndCleanUserAgent(deps: BrowserDeps): Promise<string> {
  if (cachedUserAgent) return cachedUserAgent;

  try {
    const ua = await withBrowser(deps, async (browser: Browser) => {
      const page = await newPage(browser, deps.userAgent);
      await page.goto('https://example.com', { waitUntil: 'domcontentloaded', timeout: 10000 });
      const userAgent = await page.evaluate(() => navigator.userAgent);
      await page.close();
      return userAgent;
    });

    // Strip "Headless" (case-insensitive)
    const cleaned = ua.replace(/Headless/gi, '');
    cachedUserAgent = cleaned;
    logger.debug({ original: ua, cleaned }, 'User agent detected and cleaned');
    return cleaned;
  } catch (err) {
    logger.warn({ error: err }, 'Failed to detect user agent, using default');
    // Fallback to a standard user agent
    const fallback =
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
    cachedUserAgent = fallback;
    return fallback;
  }
}

/**
 * Zod schema for validating scrape results.
 */
export const ScrapeResultSchema = z.object({
  url: z.string().url(),
  status: z.number(),
  contentType: z.string().optional(),
  headers: z.record(z.string(), z.string()).optional(),
  html: z.string().optional(),
  article: z
    .object({
      title: z.string().nullable(),
      byline: z.string().nullable(),
      content: z.string().nullable(),
      textContent: z.string().nullable(),
      length: z.number(),
      excerpt: z.string().nullable(),
      siteName: z.string().nullable(),
    })
    .nullable()
    .optional(),
  chunks: z.array(z.string()).optional(),
  chunkSize: z.number().optional(),
});
/**
 * Type for validated scrape results.
 */
export type ScrapeResult = z.infer<typeof ScrapeResultSchema>;

/**
 * Options for fetching a rendered HTML document.
 */
export type FetchOptions = {
  url: string;
  timeoutMs?: number;
  retries?: number;
  backoffMs?: number;
  signal?: AbortSignal;
  extractContent?: boolean;
  enableChunking?: boolean;
  waitAfterNetworkIdleMs?: number;
  waitForSelector?: string;
  requestNumber?: number;
};

/**
 * Fetch a fully-rendered HTML document using a remote Playwright browser.
 * Applies retry/backoff and basic 429 handling, and respects AbortSignal.
 */
/**
 * Fetch a fully-rendered HTML document using a remote Playwright browser.
 * Applies retry/backoff and basic 429 handling, and respects AbortSignal.
 * @param deps - BrowserDeps connection info
 * @param opts - FetchOptions for request
 * @returns Promise resolving to ScrapeResult
 */
export async function fetchRenderedHTML(
  deps: BrowserDeps,
  opts: FetchOptions,
): Promise<ScrapeResult> {
  const timeout = opts.timeoutMs ?? 30_000;
  const maxRetries = Math.max(0, opts.retries ?? 3);
  const backoff = Math.max(100, opts.backoffMs ?? 500);

  // Detect and clean the user agent before scraping
  const cleanedUserAgent = await detectAndCleanUserAgent(deps);
  const depsWithCleanedUA: BrowserDeps = {
    ...deps,
    userAgent: cleanedUserAgent,
  };

  let attempt = 0;
  let lastErr: unknown;
  while (attempt <= maxRetries) {
    try {
      return await withBrowser(depsWithCleanedUA, async (browser: Browser) => {
        const page = await newPage(browser, depsWithCleanedUA.userAgent);
        if (opts.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
        const resp = await page.goto(opts.url, { timeout, waitUntil: 'load' });
        if (!resp) throw new Error('navigation_failed');
        const status = resp.status();
        const headers = resp.headers();
        const contentType = headers['content-type'];

        // 429 Too Many Requests with optional Retry-After guidance
        if (status === 429) {
          const ra = headers['retry-after'];
          let retryAfterMs: number | undefined;
          if (ra) {
            const asInt = Number(ra);
            if (Number.isFinite(asInt)) {
              retryAfterMs = asInt * 1000;
            } else {
              const d = Date.parse(ra);
              if (!Number.isNaN(d)) {
                const delta = d - Date.now();
                if (delta > 0) retryAfterMs = delta;
              }
            }
          }
          throw new RateLimitError('rate_limited_429', retryAfterMs);
        }

        if (!contentType?.includes('text/html')) {
          return { url: opts.url, status, contentType, headers };
        }

        if (opts.signal?.aborted) throw new DOMException('Aborted', 'AbortError');

        // Wait for initial network idle (500ms threshold - Playwright default)
        await page.waitForLoadState('networkidle', { timeout });

        // Extended network idle check: wait an additional period to ensure
        // no new network activity starts (effectively 2s total idle time)
        await page.waitForTimeout(1500);

        // Wait for specific selector if provided (critical for JS-heavy sites)
        if (opts.waitForSelector) {
          try {
            await page.waitForSelector(opts.waitForSelector, { timeout: 10000, state: 'visible' });
            logger.debug({ url: opts.url, selector: opts.waitForSelector }, 'Selector found');
          } catch (err) {
            logger.warn(
              { url: opts.url, selector: opts.waitForSelector },
              'Selector not found, continuing anyway',
            );
            logger.warn({ error: err });
          }
        }

        // Give widgets/lazy content extra time to render after network settles
        const extraWait = opts.waitAfterNetworkIdleMs ?? 2000;
        if (extraWait > 0) {
          await page.waitForTimeout(extraWait);
        }

        const html = await page.content();
        await page.close();

        // Extract article content if requested
        let article = null;
        let chunks: string[] | undefined;
        let chunkSize: number | undefined;

        if (opts.extractContent !== false && html) {
          article = extractArticle(html, opts.url);

          if (article) {
            logger.debug(
              {
                url: opts.url,
                title: article.title,
                length: article.length,
                hasContent: !!article.content,
              },
              'Article extracted',
            );

            // Chunk content if requested and content exists
            if (opts.enableChunking && article.content) {
              chunkSize = calculateChunkSize(
                env.OLLAMA_CONTEXT_LENGTH,
                env.CHUNK_SIZE_PERCENTAGE,
                env.MAX_CHUNK_SIZE,
              );

              chunks = chunkContent(article.content, chunkSize);

              // Use Readability text output for token/word counts
              const fullText = article.textContent ?? '';
              const totalTokens = estimateTokens(fullText);
              const totalWords = fullText.trim() ? fullText.trim().split(/\s+/).length : 0;
              const chunkTokenEstimates = chunks.map((c) => estimateTokens(c));
              const chunkWordCounts = chunks.map((c) =>
                c.trim() ? c.trim().split(/\s+/).length : 0,
              );
              const wasActuallySplit = chunks.length > 1;

              logger.info(
                {
                  url: opts.url,
                  requestNumber: opts.requestNumber,
                  chunkSize,
                  chunkCount: chunks.length,
                  wasActuallySplit,
                  // Character/word counts based on Readability textContent
                  totalCharacters: fullText.length,
                  totalWords,
                  totalTokens,
                  chunkTokenEstimates,
                  chunkWordCounts,
                },
                wasActuallySplit
                  ? 'Content split into multiple chunks'
                  : 'Content fits in single chunk (no splitting needed)',
              );
            }
          } else {
            logger.warn({ url: opts.url }, 'Failed to extract article content');
          }
        }

        return {
          url: opts.url,
          status,
          contentType,
          headers,
          html,
          article,
          chunks,
          chunkSize,
        };
      });
    } catch (err) {
      lastErr = err;
      if (attempt === maxRetries) break;
      let waitMs = backoff * 2 ** attempt;
      if (err instanceof RateLimitError && err.retryAfterMs) {
        waitMs = Math.max(waitMs, err.retryAfterMs);
      }
      const jitter = 100 + Math.floor(Math.random() * 200);
      await new Promise((r) => setTimeout(r, waitMs + jitter));
      attempt++;
    }
  }
  throw lastErr ?? new Error('scrape_failed');
}
