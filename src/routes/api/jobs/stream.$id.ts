import { createFileRoute } from '@tanstack/react-router';
import { getJob } from '~/jobs/jobManager';

/**
 * API route for streaming job progress via Server-Sent Events (SSE).
 * @remarks Accepts GET requests with job ID parameter.
 */
export const Route = createFileRoute('/api/jobs/stream/$id')({
  server: {
    handlers: {
      GET: async ({ params, request }) => {
        const { id } = params as { id: string };
        const job = getJob(id);
        if (!job) {
          return new Response('not_found', { status: 404 });
        }
        const te = new TextEncoder();
        let cleanup: (() => void) | null = null;
        const stream = new ReadableStream<Uint8Array>({
          start(controller) {
            const send = (data: unknown) => {
              controller.enqueue(te.encode(`data: ${JSON.stringify(data)}\n\n`));
            };
            // initial snapshot
            send(job.toProgress());
            const unsub = job.subscribe((p) => send(p));
            const unsubDone = job.subscribe((p) => {
              if (p.status === 'completed' || p.status === 'canceled' || p.status === 'error') {
                if (cleanup) cleanup();
                try {
                  controller.close();
                } catch {
                  // ignore close errors
                }
              }
            });
            cleanup = () => {
              unsub();
              unsubDone();
            };
            // handle client disconnect via request signal
            try {
              request.signal.addEventListener('abort', () => {
                if (cleanup) cleanup();
                try {
                  controller.close();
                } catch {
                  // ignore close errors
                }
              });
            } catch {
              // ignore abort listener errors
            }
          },
          cancel() {
            if (cleanup) cleanup();
          },
        });
        return new Response(stream, {
          status: 200,
          headers: {
            'Content-Type': 'text/event-stream',
            'Cache-Control': 'no-cache, no-transform',
            Connection: 'keep-alive',
          },
        });
      },
    },
  },
});
