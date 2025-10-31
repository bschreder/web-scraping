import { chromium, type Browser, type Page } from 'playwright-core';

/**
 * Browser connection dependencies for Playwright.
 * @property connectWSEndpoint - WebSocket endpoint for browser connection
 * @property userAgent - Optional user agent string
 */
export type BrowserDeps = {
  connectWSEndpoint: string;
  userAgent?: string;
};

/**
 * Connects to a Playwright browser and runs a callback, ensuring cleanup.
 * @template T
 * @param deps - BrowserDeps connection info
 * @param fn - Callback to run with browser instance
 * @returns Promise resolving to callback result
 */
export async function withBrowser<T>(
  deps: BrowserDeps,
  fn: (browser: Browser) => Promise<T>,
): Promise<T> {
  const browser = await chromium.connect(deps.connectWSEndpoint);
  try {
    return await fn(browser);
  } finally {
    await browser.close();
  }
}

/**
 * Creates a new Playwright page with anti-detection scripts.
 * @param browser - Playwright browser instance
 * @param userAgent - Optional user agent string
 * @returns Promise resolving to new Page
 */
export async function newPage(browser: Browser, userAgent?: string): Promise<Page> {
  const context = await browser.newContext({
    userAgent:
      userAgent ||
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    viewport: { width: 1920, height: 1080 },
    locale: 'en-US',
    timezoneId: 'America/New_York',
  });

  const page = await context.newPage();

  // Anti-detection: override navigator properties
  await page.addInitScript(() => {
    // Override the navigator.webdriver property
    Object.defineProperty(navigator, 'webdriver', {
      get: () => undefined,
    });

    // Override permissions API
    const originalQuery = window.navigator.permissions.query;
    window.navigator.permissions.query = (parameters: PermissionDescriptor) =>
      parameters.name === 'notifications'
        ? Promise.resolve({ state: 'denied' } as PermissionStatus)
        : originalQuery(parameters);

    // Add chrome object
    (window as typeof window & { chrome?: unknown }).chrome = {
      runtime: {},
    };
  });

  return page;
}
