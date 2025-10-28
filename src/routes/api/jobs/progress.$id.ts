import { createFileRoute } from '@tanstack/react-router';
import { json } from '@tanstack/react-start';
import { getJob } from '~/jobs/jobManager';
import { normalizeError } from '~/utils/errors';
import { logger } from '~/utils/logger';

export const Route = createFileRoute('/api/jobs/progress/$id')({
  server: {
    handlers: {
      GET: async ({ params }) => {
        try {
          const { id } = params as { id: string };
          const job = getJob(id);
          if (!job) return json({ error: 'not_found', code: 'NOT_FOUND' }, { status: 404 });
          logger.debug({ jobId: id }, 'job progress');
          return json(job.toProgress(), { status: 200 });
        } catch (err) {
          const ne = normalizeError(err);
          logger.error({ err }, 'job progress failed');
          return json({ error: ne.error, code: ne.code, detail: ne.detail }, { status: ne.status });
        }
      },
    },
  },
});
