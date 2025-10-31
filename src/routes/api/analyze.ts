import { createFileRoute } from '@tanstack/react-router';
import { json } from '@tanstack/react-start';
import { z } from 'zod';
import { analyzeWithChunking } from '~/llm/ollamaClient';
import { normalizeError } from '~/utils/errors';

/**
 * Zod schema for validating analyze requests.
 */
const BodySchema = z.object({
  html: z.string().min(1),
  question: z.string().min(1),
  url: z.url().optional(),
  linkDepth: z.number().int().min(0).optional(),
  systemPrompt: z.string().optional(),
  timeoutMs: z.number().int().positive().max(300_000).optional(),
  model: z.string().optional(),
  chunks: z.array(z.string()).optional(),
});

/**
 * API route for analyzing HTML content with LLM.
 * @remarks Accepts POST requests with HTML and question.
 */
export const Route = createFileRoute('/api/analyze')({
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
        try {
          const result = await analyzeWithChunking(parsed.data);
          return json(result, { status: 200 });
        } catch (err) {
          const ne = normalizeError(err);
          return json({ error: ne.error, code: ne.code, detail: ne.detail }, { status: ne.status });
        }
      },
    },
  },
});
