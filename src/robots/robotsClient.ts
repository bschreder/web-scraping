type CacheEntry = { fetchedAt: number; ttlMs: number; rules: RobotsRules };

export type RobotsRules = {
  allowAll: boolean;
  disallow: string[]; // path prefixes to disallow
};

const cache = new Map<string, CacheEntry>();

/** Testing helper: clear robots cache between tests */
export function _resetRobotsCache() {
  cache.clear();
}

/* Fetch the robots.txt file for a given origin */
async function fetchRobotsTxt(origin: string): Promise<string | null> {
  try {
    const url = `${origin}/robots.txt`;
    const res = await fetch(url, { redirect: 'follow' });
    if (!res.ok) return null;
    const text = await res.text();
    return text;
  } catch {
    return null;
  }
}

/** Parse the contents of a robots.txt file into rules. */
function parseRobots(text: string | null): RobotsRules {
  if (!text) return { allowAll: true, disallow: [] };
  const lines = text.split(/\r?\n/).map((l) => l.trim());
  const disallow: string[] = [];
  let applies = false;
  for (const line of lines) {
    if (!line || line.startsWith('#')) continue;
    const [keyRaw, valRaw] = line.split(':', 2);
    if (!keyRaw || valRaw == null) continue;
    const key = keyRaw.trim().toLowerCase();
    const val = valRaw.trim();
    if (key === 'user-agent') {
      // Basic handling: apply only for * agent
      applies = val === '*';
    } else if (applies && key === 'disallow') {
      if (val) disallow.push(val);
    }
  }
  return { allowAll: false, disallow };
}

/** Fetch and parse robots.txt rules for an origin with in-memory TTL cache. */
export async function getRobotsRules(origin: string, ttlMs = 10 * 60 * 1000): Promise<RobotsRules> {
  const cached = cache.get(origin);
  const now = Date.now();
  if (cached && now - cached.fetchedAt < cached.ttlMs) return cached.rules;
  const text = await fetchRobotsTxt(origin);
  const rules = parseRobots(text);
  cache.set(origin, { fetchedAt: now, ttlMs, rules });
  return rules;
}

/** Check whether the given URL is allowed by robots.txt for User-agent: * rules. */
export async function isAllowedByRobots(urlStr: string): Promise<boolean> {
  try {
    const url = new URL(urlStr);
    const origin = `${url.protocol}//${url.host}`;
    const rules = await getRobotsRules(origin);
    if (rules.allowAll) return true;
    const path = url.pathname;
    return !rules.disallow.some((prefix) => path.startsWith(prefix));
  } catch {
    return true;
  }
}
