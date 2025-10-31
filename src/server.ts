import http, { type IncomingMessage, type ServerResponse } from 'node:http';
import handler from '@tanstack/react-start/server-entry';
import { logger } from '~/utils/logger';

const port = Number(process.env.PORT ?? 3001);

const server = http.createServer((req: IncomingMessage, res: ServerResponse) => {
  if (!req.url) return;
  if (req.method === 'GET' && req.url === '/health') {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ ok: true }));
    return;
  }

  res.writeHead(404, { 'content-type': 'application/json' });
  res.end(JSON.stringify({ error: 'not_found' }));
});

/**
 * Starts the HTTP server and logs the port.
 * @returns Promise that resolves when server is listening
 */
export function listen() {
  return new Promise<void>((resolve) => {
    server.listen(port, () => {
      logger.info({ port }, 'server listening');
      resolve();
    });
  });
}

try {
  // ESM main check
  const argv1 = process.argv[1];
  if (argv1) {
    const isMain = new URL(import.meta.url).pathname === new URL(argv1, 'file://').pathname;
    if (isMain) {
      void listen();
    }
  }
} catch {
  // ignore ESM main check errors
}

// Default server entry for TanStack Start
// This allows the Vite dev server middleware to call default.fetch(request)
// and is also used for production SSR handling when applicable.
/**
 * Default server entry for TanStack Start SSR/SPA handling.
 * @param request - Incoming Request object
 * @returns Promise resolving to Response
 */
export default {
  async fetch(request: Request): Promise<Response> {
    return handler.fetch(request);
  },
};
