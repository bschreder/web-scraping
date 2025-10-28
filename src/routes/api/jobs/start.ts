import { createFileRoute } from '@tanstack/react-router';
import { json } from '@tanstack/react-start';
import { z } from 'zod';
import { env } from '~/config/env';
import { createJob } from '~/jobs/jobManager';
import { normalizeError } from '~/utils/errors';
import { logger } from '~/utils/logger';

const BodySchema = z.object({
  url: z.string().url(),
  question: z.string().min(1),
  systemPrompt: z.string().optional(),
  maxDepth: z.number().int().min(1).max(10).default(3),
  maxRequests: z.number().int().min(1).max(100).default(20),
});

export const Route = createFileRoute('/api/jobs/start')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const body = await request.json().catch(() => null);
          const parsed = BodySchema.safeParse(body);
          if (!parsed.success) {
            return json(
              { error: 'invalid_body', code: 'INVALID_BODY', detail: parsed.error.issues },
              { status: 400 },
            );
          }
          const deps = { connectWSEndpoint: env.PLAYWRIGHT_WS };
          const job = createJob(deps, {
            url: parsed.data.url,
            question: parsed.data.question,
            systemPrompt: parsed.data.systemPrompt,
            maxDepth: parsed.data.maxDepth,
            maxRequests: parsed.data.maxRequests,
          });
          logger.info({ jobId: job.id, url: parsed.data.url }, 'job started');
          return json({ jobId: job.id, progress: job.toProgress() }, { status: 201 });
        } catch (err) {
          const ne = normalizeError(err);
          logger.error({ err }, 'job start failed');
          return json({ error: ne.error, code: ne.code, detail: ne.detail }, { status: ne.status });
        }
      },
    },
  },
});
