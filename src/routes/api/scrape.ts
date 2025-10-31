import { createFileRoute } from '@tanstack/react-router';
import { json } from '@tanstack/react-start';
import { z } from 'zod';
import { env } from '~/config/env';
import { fetchRenderedHTML } from '~/scraper/scraper';
import { normalizeError } from '~/utils/errors';

/**
 * Zod schema for validating scrape requests.
 */
const BodySchema = z.object({
  url: z.url(),
  timeoutMs: z.number().int().positive().max(120_000).optional(),
  retries: z.number().int().min(0).max(5).optional(),
  backoffMs: z.number().int().min(100).max(10_000).optional(),
  userAgent: z.string().min(1).max(2048).optional(),
  extractContent: z.boolean().optional(),
  enableChunking: z.boolean().optional(),
  waitAfterNetworkIdleMs: z.number().int().min(0).max(30_000).optional(),
  waitForSelector: z.string().min(1).max(500).optional(),
});

/**
 * API route for scraping a web page and returning HTML + metadata.
 * @remarks Accepts POST requests with scrape configuration.
 */
export const Route = createFileRoute('/api/scrape')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const body = await request.json().catch(() => null);
        const parsed = BodySchema.safeParse(body);
        if (!parsed.success) {
          return json(
            { error: 'Invalid request body', code: 'INVALID_BODY', issues: parsed.error.issues },
            { status: 400 },
          );
        }
        const data = parsed.data;

        const ws = env.PLAYWRIGHT_WS;
        try {
          const result = await fetchRenderedHTML(
            { connectWSEndpoint: ws, userAgent: data.userAgent },
            data,
          );
          return json(result, { status: 200 });
        } catch (err) {
          const ne = normalizeError(err);
          return json({ error: ne.error, code: ne.code, detail: ne.detail }, { status: ne.status });
        }
      },
    },
  },
});
