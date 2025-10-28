import { beforeEach, describe, expect, it, vi } from 'vitest';
import { _resetRobotsCache, getRobotsRules, isAllowedByRobots } from '~/robots/robotsClient';

describe('robotsClient', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    _resetRobotsCache();
  });

  it('allows when robots.txt missing', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({ ok: false } as unknown as Response);
    const allowed = await isAllowedByRobots('https://example.com/foo');
    expect(allowed).toBe(true);
  });

  it('disallows matching prefixes for user-agent *', async () => {
    const txt = `User-agent: *\nDisallow: /private\n`;
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      text: () => Promise.resolve(txt),
    } as unknown as Response);
    const rules = await getRobotsRules('https://example.com');
    expect(rules.disallow).toContain('/private');
    expect(await isAllowedByRobots('https://example.com/private/page')).toBe(false);
    expect(await isAllowedByRobots('https://example.com/public')).toBe(true);
  });
});
