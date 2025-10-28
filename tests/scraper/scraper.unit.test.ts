import type { Browser, Page, Response } from 'playwright-core';
import { describe, expect, it, vi } from 'vitest';
import { fetchRenderedHTML } from '~/scraper/scraper';

vi.mock('~/scraper/playwrightClient', () => ({
  withBrowser: vi.fn(async (_deps, fn) => {
    const mockBrowser = {} as Browser;
    return fn(mockBrowser);
  }),
  newPage: vi.fn(async () => {
    const mockResponse = {
      status: () => 200,
      headers: () => ({ 'content-type': 'text/html' }),
    } as unknown as Response;

    const mockPage = {
      goto: vi.fn().mockResolvedValue(mockResponse),
      waitForLoadState: vi.fn(),
      waitForTimeout: vi.fn(),
      content: vi.fn().mockResolvedValue('<html><body>Test</body></html>'),
      close: vi.fn(),
    } as unknown as Page;

    return mockPage;
  }),
}));

vi.mock('~/utils/contentExtractor', () => ({
  extractArticle: vi.fn(() => ({
    title: 'Test Article',
    byline: null,
    content: '<p>Test content</p>',
    textContent: 'Test content',
    length: 100,
    excerpt: 'Test',
    siteName: null,
  })),
  chunkContent: vi.fn(() => ['<p>Chunk 1</p>', '<p>Chunk 2</p>']),
  calculateChunkSize: vi.fn(() => 8192),
  estimateTokens: vi.fn(() => 100),
}));

describe('scraper', () => {
  describe('fetchRenderedHTML', () => {
    it('should fetch HTML successfully', async () => {
      const result = await fetchRenderedHTML(
        { connectWSEndpoint: 'ws://test', userAgent: 'Test Agent' },
        { url: 'https://example.com' },
      );

      expect(result.url).toBe('https://example.com');
      expect(result.status).toBe(200);
      expect(result.contentType).toBe('text/html');
      expect(result.html).toBe('<html><body>Test</body></html>');
    });

    it('should extract article content when enabled', async () => {
      const result = await fetchRenderedHTML(
        { connectWSEndpoint: 'ws://test' },
        { url: 'https://example.com', extractContent: true },
      );

      expect(result.article).toBeDefined();
      expect(result.article?.title).toBe('Test Article');
    });

    it('should chunk content when enabled', async () => {
      const result = await fetchRenderedHTML(
        { connectWSEndpoint: 'ws://test' },
        { url: 'https://example.com', extractContent: true, enableChunking: true },
      );

      expect(result.chunks).toBeDefined();
      expect(result.chunks).toHaveLength(2);
      expect(result.chunkSize).toBe(8192);
    });

    it('should handle non-HTML content', async () => {
      const { newPage } = await import('~/scraper/playwrightClient');
      vi.mocked(newPage).mockResolvedValueOnce({
        goto: vi.fn().mockResolvedValue({
          status: () => 200,
          headers: () => ({ 'content-type': 'application/json' }),
        } as unknown as Response),
        waitForLoadState: vi.fn(),
        waitForTimeout: vi.fn(),
        content: vi.fn().mockResolvedValue('{"test": true}'),
        close: vi.fn(),
      } as unknown as Page);

      const result = await fetchRenderedHTML(
        { connectWSEndpoint: 'ws://test' },
        { url: 'https://example.com' },
      );

      expect(result.contentType).toBe('application/json');
      expect(result.html).toBeUndefined();
    });

    it('should handle 429 rate limiting', async () => {
      const { newPage } = await import('~/scraper/playwrightClient');
      vi.mocked(newPage).mockResolvedValueOnce({
        goto: vi.fn().mockResolvedValue({
          status: () => 429,
          headers: () => ({ 'retry-after': '5' }),
        } as unknown as Response),
        waitForLoadState: vi.fn(),
        waitForTimeout: vi.fn(),
        close: vi.fn(),
      } as unknown as Page);

      await expect(
        fetchRenderedHTML(
          { connectWSEndpoint: 'ws://test' },
          { url: 'https://example.com', retries: 0 },
        ),
      ).rejects.toThrow();
    });

    it('should retry on failure', async () => {
      const { newPage } = await import('~/scraper/playwrightClient');
      let callCount = 0;

      vi.mocked(newPage).mockImplementation(async () => {
        callCount++;
        if (callCount === 1) {
          throw new Error('First attempt failed');
        }
        return {
          goto: vi.fn().mockResolvedValue({
            status: () => 200,
            headers: () => ({ 'content-type': 'text/html' }),
          } as unknown as Response),
          waitForLoadState: vi.fn(),
          waitForTimeout: vi.fn(),
          content: vi.fn().mockResolvedValue('<html><body>Test</body></html>'),
          close: vi.fn(),
        } as unknown as Page;
      });

      const result = await fetchRenderedHTML(
        { connectWSEndpoint: 'ws://test' },
        { url: 'https://example.com', retries: 2, backoffMs: 100 },
      );

      expect(result.status).toBe(200);
      expect(callCount).toBe(2);
    });

    it('should respect abort signal', async () => {
      const controller = new AbortController();
      controller.abort();

      const { newPage } = await import('~/scraper/playwrightClient');
      vi.mocked(newPage).mockResolvedValueOnce({
        goto: vi.fn(),
        waitForLoadState: vi.fn(),
        waitForTimeout: vi.fn(),
        close: vi.fn(),
      } as unknown as Page);

      await expect(
        fetchRenderedHTML(
          { connectWSEndpoint: 'ws://test' },
          { url: 'https://example.com', signal: controller.signal },
        ),
      ).rejects.toThrow();
    });

    it('should handle navigation failure', async () => {
      const { newPage } = await import('~/scraper/playwrightClient');
      vi.mocked(newPage).mockResolvedValueOnce({
        goto: vi.fn().mockResolvedValue(null),
        waitForLoadState: vi.fn(),
        waitForTimeout: vi.fn(),
        close: vi.fn(),
      } as unknown as Page);

      await expect(
        fetchRenderedHTML(
          { connectWSEndpoint: 'ws://test' },
          { url: 'https://example.com', retries: 0 },
        ),
      ).rejects.toThrow();
    });

    it('should wait for custom selector when provided', async () => {
      const mockWaitForSelector = vi.fn();
      const { newPage } = await import('~/scraper/playwrightClient');
      vi.mocked(newPage).mockResolvedValueOnce({
        goto: vi.fn().mockResolvedValue({
          status: () => 200,
          headers: () => ({ 'content-type': 'text/html' }),
        } as unknown as Response),
        waitForLoadState: vi.fn(),
        waitForTimeout: vi.fn(),
        waitForSelector: mockWaitForSelector,
        content: vi.fn().mockResolvedValue('<html><body>Test</body></html>'),
        close: vi.fn(),
      } as unknown as Page);

      await fetchRenderedHTML(
        { connectWSEndpoint: 'ws://test' },
        { url: 'https://example.com', waitForSelector: '.content' },
      );

      expect(mockWaitForSelector).toHaveBeenCalledWith('.content', {
        timeout: 10000,
        state: 'visible',
      });
    });

    it('should handle selector not found and continue anyway', async () => {
      const mockWaitForSelector = vi.fn().mockRejectedValue(new Error('Selector not found'));
      const { newPage } = await import('~/scraper/playwrightClient');
      vi.mocked(newPage).mockResolvedValueOnce({
        goto: vi.fn().mockResolvedValue({
          status: () => 200,
          headers: () => ({ 'content-type': 'text/html' }),
        } as unknown as Response),
        waitForLoadState: vi.fn(),
        waitForTimeout: vi.fn(),
        waitForSelector: mockWaitForSelector,
        content: vi.fn().mockResolvedValue('<html><body>Test</body></html>'),
        close: vi.fn(),
      } as unknown as Page);

      const result = await fetchRenderedHTML(
        { connectWSEndpoint: 'ws://test' },
        { url: 'https://example.com', waitForSelector: '.missing-selector' },
      );

      expect(result.status).toBe(200);
      expect(result.html).toBe('<html><body>Test</body></html>');
      expect(mockWaitForSelector).toHaveBeenCalled();
    });

    it('should handle 429 with retry-after as date', async () => {
      const { newPage } = await import('~/scraper/playwrightClient');
      const futureDate = new Date(Date.now() + 5000).toUTCString();

      vi.mocked(newPage).mockResolvedValueOnce({
        goto: vi.fn().mockResolvedValue({
          status: () => 429,
          headers: () => ({ 'retry-after': futureDate }),
        } as unknown as Response),
        waitForLoadState: vi.fn(),
        waitForTimeout: vi.fn(),
        close: vi.fn(),
      } as unknown as Page);

      await expect(
        fetchRenderedHTML(
          { connectWSEndpoint: 'ws://test' },
          { url: 'https://example.com', retries: 0 },
        ),
      ).rejects.toThrow('rate_limited_429');
    });

    it('should apply retry-after delay from RateLimitError', async () => {
      const { newPage } = await import('~/scraper/playwrightClient');
      let callCount = 0;

      vi.mocked(newPage).mockImplementation(async () => {
        callCount++;
        if (callCount === 1) {
          return {
            goto: vi.fn().mockResolvedValue({
              status: () => 429,
              headers: () => ({ 'retry-after': '2' }),
            } as unknown as Response),
            waitForLoadState: vi.fn(),
            waitForTimeout: vi.fn(),
            close: vi.fn(),
          } as unknown as Page;
        }
        return {
          goto: vi.fn().mockResolvedValue({
            status: () => 200,
            headers: () => ({ 'content-type': 'text/html' }),
          } as unknown as Response),
          waitForLoadState: vi.fn(),
          waitForTimeout: vi.fn(),
          content: vi.fn().mockResolvedValue('<html><body>Success</body></html>'),
          close: vi.fn(),
        } as unknown as Page;
      });

      const result = await fetchRenderedHTML(
        { connectWSEndpoint: 'ws://test' },
        { url: 'https://example.com', retries: 2, backoffMs: 100 },
      );

      expect(result.status).toBe(200);
      expect(callCount).toBe(2);
    });
  });
});
