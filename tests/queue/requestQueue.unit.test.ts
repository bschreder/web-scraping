import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RequestQueue } from '~/queue/requestQueue';

vi.mock('~/scraper/scraper', () => ({
  fetchRenderedHTML: vi.fn(async (_deps, opts) => ({
    url: opts.url,
    status: 200,
    contentType: 'text/html',
    html: '<html></html>',
  })),
}));

vi.mock('~/robots/robotsClient', () => ({
  isAllowedByRobots: vi.fn(async () => true),
}));

describe('RequestQueue', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  it('respects max depth by skipping items beyond limit', async () => {
    const events: Array<{ url: string; reason: string }> = [];
    const q = new RequestQueue(
      { connectWSEndpoint: 'ws://localhost:3002/' },
      {
        maxRequests: 10,
        maxDepth: 1,
        rateWindowMs: 90_000,
        maxPerWindow: 5,
        baseDelayMs: 0,
        robotsEnabled: false,
        timeoutMs: 30000,
      },
      {
        onSkip: (item, reason) => events.push({ url: item.url, reason }),
      },
    );
    q.enqueue('https://a.com/1', { depth: 1 });
    q.enqueue('https://a.com/2', { depth: 2 });
    await vi.runAllTimersAsync();
    expect(events.some((e) => e.reason === 'max_depth_exceeded')).toBe(true);
  });

  it('rate limits to maxPerWindow within window', async () => {
    const hits: string[] = [];
    const q = new RequestQueue(
      { connectWSEndpoint: 'ws://localhost:3002/' },
      {
        maxRequests: 10,
        maxDepth: 3,
        rateWindowMs: 1000,
        maxPerWindow: 2,
        baseDelayMs: 0,
        robotsEnabled: false,
        timeoutMs: 30000,
      },
      {
        onSuccess: (item) => {
          hits.push(item.url);
        },
      },
    );
    q.enqueue('https://a.com/1', { depth: 1 });
    q.enqueue('https://a.com/2', { depth: 1 });
    q.enqueue('https://a.com/3', { depth: 1 });
    await vi.advanceTimersByTimeAsync(0);
    // After first tick, only 2 should be processed
    expect(hits.length).toBeLessThanOrEqual(2);
    // Advance window to allow next batch
    await vi.advanceTimersByTimeAsync(1100);
    expect(hits.length).toBeGreaterThanOrEqual(2);
  });

  it('cancels pending items with onSkip reason', async () => {
    const skips: Array<{ url: string; reason: string }> = [];
    const q = new RequestQueue(
      { connectWSEndpoint: 'ws://localhost:3002/' },
      {
        maxRequests: 10,
        maxDepth: 3,
        rateWindowMs: 10_000,
        maxPerWindow: 1,
        baseDelayMs: 5000,
        robotsEnabled: false,
        timeoutMs: 30000,
      },
      {
        onSkip: (item, reason) => skips.push({ url: item.url, reason }),
      },
    );
    q.enqueue('https://a.com/1', { depth: 1 });
    q.enqueue('https://a.com/2', { depth: 1 });
    // Before any timers elapse, cancel the queue
    q.stop('canceled');
    await vi.runAllTimersAsync();
    expect(skips.some((s) => s.reason === 'canceled')).toBe(true);
  });

  it('should throw when enqueueing after stop', () => {
    const q = new RequestQueue(
      { connectWSEndpoint: 'ws://localhost:3002/' },
      {
        maxRequests: 10,
        maxDepth: 3,
        rateWindowMs: 10_000,
        maxPerWindow: 5,
        baseDelayMs: 0,
        robotsEnabled: false,
        timeoutMs: 30000,
      },
    );
    q.stop();
    expect(() => q.enqueue('https://a.com/1', { depth: 1 })).toThrow('queue_stopped');
  });

  it('should respect maxRequests limit', async () => {
    const skips: Array<{ url: string; reason: string }> = [];
    const q = new RequestQueue(
      { connectWSEndpoint: 'ws://localhost:3002/' },
      {
        maxRequests: 2,
        maxDepth: 3,
        rateWindowMs: 10_000,
        maxPerWindow: 10,
        baseDelayMs: 0,
        robotsEnabled: false,
        timeoutMs: 30000,
      },
      {
        onSkip: (item, reason) => skips.push({ url: item.url, reason }),
      },
    );
    q.enqueue('https://a.com/1', { depth: 1 });
    q.enqueue('https://a.com/2', { depth: 1 });
    q.enqueue('https://a.com/3', { depth: 1 });
    await vi.runAllTimersAsync();
    expect(skips.some((s) => s.reason === 'max_requests_reached')).toBe(true);
  });

  it('should respect robots.txt when enabled', async () => {
    const { isAllowedByRobots } = await import('~/robots/robotsClient');
    vi.mocked(isAllowedByRobots).mockResolvedValueOnce(false);

    const skips: Array<{ url: string; reason: string }> = [];
    const q = new RequestQueue(
      { connectWSEndpoint: 'ws://localhost:3002/' },
      {
        maxRequests: 10,
        maxDepth: 3,
        rateWindowMs: 10_000,
        maxPerWindow: 5,
        baseDelayMs: 0,
        robotsEnabled: true,
        timeoutMs: 30000,
      },
      {
        onSkip: (item, reason) => skips.push({ url: item.url, reason }),
      },
    );
    q.enqueue('https://a.com/blocked', { depth: 1 });
    await vi.runAllTimersAsync();
    expect(skips.some((s) => s.reason === 'robots_disallow')).toBe(true);
  });

  it('should handle robots.txt errors gracefully', async () => {
    const { isAllowedByRobots } = await import('~/robots/robotsClient');
    vi.mocked(isAllowedByRobots).mockRejectedValueOnce(new Error('Network error'));

    const successes: string[] = [];
    const q = new RequestQueue(
      { connectWSEndpoint: 'ws://localhost:3002/' },
      {
        maxRequests: 10,
        maxDepth: 3,
        rateWindowMs: 10_000,
        maxPerWindow: 5,
        baseDelayMs: 0,
        robotsEnabled: true,
        timeoutMs: 30000,
      },
      {
        onSuccess: (item) => {
          successes.push(item.url);
        },
      },
    );
    q.enqueue('https://a.com/test', { depth: 1 });
    await vi.runAllTimersAsync();
    // Should continue on robots.txt error
    expect(successes).toContain('https://a.com/test');
  });

  it('should retry failed requests', async () => {
    const { fetchRenderedHTML } = await import('~/scraper/scraper');
    let attempts = 0;
    vi.mocked(fetchRenderedHTML).mockImplementation(async () => {
      attempts++;
      if (attempts < 2) {
        throw new Error('Temporary failure');
      }
      return {
        url: 'https://a.com/1',
        status: 200,
        contentType: 'text/html',
        html: '<html></html>',
      };
    });

    const successes: string[] = [];
    const q = new RequestQueue(
      { connectWSEndpoint: 'ws://localhost:3002/' },
      {
        maxRequests: 10,
        maxDepth: 3,
        rateWindowMs: 10_000,
        maxPerWindow: 5,
        baseDelayMs: 0,
        robotsEnabled: false,
        timeoutMs: 30000,
      },
      {
        onSuccess: (item) => {
          successes.push(item.url);
        },
      },
    );
    q.enqueue('https://a.com/1', { depth: 1, maxRetries: 2 });
    await vi.runAllTimersAsync();
    expect(attempts).toBe(2);
    expect(successes).toContain('https://a.com/1');
  });

  it('should call onError after max retries exhausted', async () => {
    const { fetchRenderedHTML } = await import('~/scraper/scraper');
    vi.mocked(fetchRenderedHTML).mockRejectedValue(new Error('Permanent failure'));

    const errors: Array<{ url: string; error: unknown }> = [];
    const q = new RequestQueue(
      { connectWSEndpoint: 'ws://localhost:3002/' },
      {
        maxRequests: 10,
        maxDepth: 3,
        rateWindowMs: 10_000,
        maxPerWindow: 5,
        baseDelayMs: 0,
        robotsEnabled: false,
        timeoutMs: 30000,
      },
      {
        onError: (item, error) => errors.push({ url: item.url, error }),
      },
    );
    q.enqueue('https://a.com/fail', { depth: 1, maxRetries: 1 });
    await vi.runAllTimersAsync();
    expect(errors.length).toBeGreaterThan(0);
    expect(errors[0]?.url).toBe('https://a.com/fail');
  });

  it('should call onDrain when queue is empty', async () => {
    let drained = false;
    const q = new RequestQueue(
      { connectWSEndpoint: 'ws://localhost:3002/' },
      {
        maxRequests: 10,
        maxDepth: 3,
        rateWindowMs: 10_000,
        maxPerWindow: 5,
        baseDelayMs: 0,
        robotsEnabled: false,
        timeoutMs: 30000,
      },
      {
        onDrain: () => {
          drained = true;
        },
      },
    );
    q.enqueue('https://a.com/1', { depth: 1 });
    await vi.runAllTimersAsync();
    expect(drained).toBe(true);
  });

  it('should handle aborted requests with onSkip', async () => {
    const { fetchRenderedHTML } = await import('~/scraper/scraper');
    vi.mocked(fetchRenderedHTML).mockRejectedValue(new DOMException('Aborted', 'AbortError'));

    const skips: Array<{ url: string; reason: string }> = [];
    const q = new RequestQueue(
      { connectWSEndpoint: 'ws://localhost:3002/' },
      {
        maxRequests: 10,
        maxDepth: 3,
        rateWindowMs: 10_000,
        maxPerWindow: 5,
        baseDelayMs: 0,
        robotsEnabled: false,
        timeoutMs: 30000,
      },
      {
        onSkip: (item, reason) => skips.push({ url: item.url, reason }),
      },
    );
    q.enqueue('https://a.com/abort', { depth: 1 });
    await vi.runAllTimersAsync();
    expect(skips.some((s) => s.reason === 'aborted')).toBe(true);
  });

  it('should apply baseDelayMs with jitter', async () => {
    const starts: number[] = [];
    const q = new RequestQueue(
      { connectWSEndpoint: 'ws://localhost:3002/' },
      {
        maxRequests: 10,
        maxDepth: 3,
        rateWindowMs: 10_000,
        maxPerWindow: 5,
        baseDelayMs: 1000,
        robotsEnabled: false,
        timeoutMs: 30000,
      },
      {
        onStart: () => {
          starts.push(Date.now());
        },
      },
    );
    q.enqueue('https://a.com/1', { depth: 1 });
    q.enqueue('https://a.com/2', { depth: 1 });
    await vi.runAllTimersAsync();
    expect(starts.length).toBe(2);
    // Second request should start after delay + jitter
    if (starts[0] !== undefined && starts[1] !== undefined) {
      expect(starts[1] - starts[0]).toBeGreaterThanOrEqual(1000);
    }
  });

  it('should return queue stats', async () => {
    // Use a slow handler to keep items in pending state
    const q = new RequestQueue(
      { connectWSEndpoint: 'ws://localhost:3002/' },
      {
        maxRequests: 10,
        maxDepth: 3,
        rateWindowMs: 10_000,
        maxPerWindow: 5,
        baseDelayMs: 10_000, // Long delay to keep items pending
        robotsEnabled: false,
        timeoutMs: 30000,
      },
    );
    await q.enqueue('https://a.com/1', { depth: 1 });
    await q.enqueue('https://a.com/2', { depth: 1 });

    // Check stats immediately before processing completes
    const stats = q.getStats();
    expect(stats.pending).toBeGreaterThan(0);
    expect(stats.limit).toBe(10);
    expect(stats.completed).toBe(0);
  });
});
