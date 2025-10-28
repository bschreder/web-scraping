import { createFileRoute } from '@tanstack/react-router';
import { json } from '@tanstack/react-start';
import { cancelJob, getJob } from '~/jobs/jobManager';
import { normalizeError } from '~/utils/errors';
import { logger } from '~/utils/logger';

export const Route = createFileRoute('/api/jobs/cancel/$id')({
  server: {
    handlers: {
      POST: async ({ params }) => {
        try {
          const { id } = params as { id: string };
          const job = getJob(id);
          if (!job) return json({ error: 'not_found', code: 'NOT_FOUND' }, { status: 404 });
          cancelJob(id);
          logger.info({ jobId: id }, 'job canceled');
          return json({ ok: true }, { status: 200 });
        } catch (err) {
          const ne = normalizeError(err);
          logger.error({ err }, 'job cancel failed');
          return json({ error: ne.error, code: ne.code, detail: ne.detail }, { status: ne.status });
        }
      },
    },
  },
});
