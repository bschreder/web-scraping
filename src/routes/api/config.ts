import { createFileRoute } from '@tanstack/react-router';
import { json } from '@tanstack/react-start';
import { env } from '~/config/env';

/**
 * Public configuration endpoint.
 *
 * Returns a safe subset of server environment variables to the client.
 * This maintains `.env` as the single source of truth while avoiding
 * client-side import of server-only env module.
 *
 * @remarks
 * Only exposes non-secret values. Never expose PLAYWRIGHT_WS, API keys, etc.
 */
export const Route = createFileRoute('/api/config')({
  server: {
    handlers: {
      GET: async () => {
        // Whitelist only safe, non-secret values
        const payload = {
          chunkSizePercentage: env.CHUNK_SIZE_PERCENTAGE,
          maxChunkSize: env.MAX_CHUNK_SIZE,
          configuredContextLength: env.OLLAMA_CONTEXT_LENGTH,
          model: env.OLLAMA_MODEL,
        } as const;
        return json(payload, { status: 200 });
      },
    },
  },
});
