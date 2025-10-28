import { createFileRoute } from '@tanstack/react-router';
import { json } from '@tanstack/react-start';
import { withBrowser } from '~/scraper/playwrightClient';
import { normalizeError } from '~/utils/errors';

/**
 * GET /api/debug/scraper
 * Attempts to connect to the remote Playwright browser via PLAYWRIGHT_WS and create a page.
 * Returns { ok: true, version } on success.
 */
export const Route = createFileRoute('/api/debug/scraper')({
  server: {
    handlers: {
      GET: async () => {
        const ws = process.env.PLAYWRIGHT_WS ?? 'ws://localhost:3002/';
        try {
          const result = await withBrowser({ connectWSEndpoint: ws }, async (browser) => {
            const version = browser.version();
            const ctx = await browser.newContext();
            const page = await ctx.newPage();
            await page.close();
            await ctx.close();
            return { version };
          });
          return json({ ok: true, ...result });
        } catch (err) {
          const ne = normalizeError(err);
          return json(
            { ok: false, error: ne.error, code: ne.code, detail: ne.detail },
            { status: ne.status },
          );
        }
      },
    },
  },
});
