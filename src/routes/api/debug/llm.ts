import { createFileRoute } from '@tanstack/react-router';
import { json } from '@tanstack/react-start';
import { normalizeError } from '~/utils/errors';

/**
 * GET /api/debug/llm
 * Performs a lightweight request to the Ollama server to check that it's reachable.
 */
export const Route = createFileRoute('/api/debug/llm')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const baseUrl = process.env.OLLAMA_BASE_URL ?? 'http://localhost:11434';
          const url = new URL(request.url);
          const includeModels = url.searchParams.get('models') === '1';
          const res = await fetch(`${baseUrl}/api/version`, { method: 'GET' });
          if (!res.ok) {
            throw new Error(`ollama_error_${res.status}`);
          }
          const data = (await res.json()) as { version?: string };
          let models: Array<{ model: string; modified_at?: string }> | undefined;
          if (includeModels) {
            const mRes = await fetch(`${baseUrl}/api/tags`, { method: 'GET' });
            if (mRes.ok) {
              const m = (await mRes.json()) as {
                models?: Array<{ model: string; modified_at?: string }>;
              };
              models = m.models;
            }
          }
          return json({ ok: true, version: data.version ?? 'unknown', models });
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
