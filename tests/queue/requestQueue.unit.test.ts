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
      },
      {
        onSuccess: (item) => hits.push(item.url),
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
});
