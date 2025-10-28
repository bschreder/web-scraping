import { createFileRoute } from '@tanstack/react-router';
import { useEffect, useState } from 'react';

// Client-safe fallback defaults (used only if /api/config fails to load)
const DEFAULT_CHUNK_PERCENTAGE = 0.8; // 80%
const DEFAULT_MAX_CHUNK_SIZE = 8192; // tokens

type PublicConfig = {
  chunkSizePercentage: number;
  maxChunkSize: number;
  configuredContextLength: number;
  model: string;
};

/**
 * Calculate the effective chunk size based on context window and configuration.
 *
 * @param contextLength - The LLM's context window size in tokens
 * @param percentage - Chunk percentage (0-1)
 * @param maxChunk - Maximum chunk size cap in tokens
 * @returns The calculated chunk size in tokens
 */
function calculateEffectiveChunkSize(
  contextLength: number,
  percentage: number,
  maxChunk: number,
): number {
  const calculated = Math.floor(contextLength * percentage);
  return Math.min(calculated, maxChunk);
}

export const Route = createFileRoute('/debug')({
  component: DebugPage,
});

type ModelDetails = {
  model: string;
  modified_at?: string;
  details?: {
    context_length?: number;
    [key: string]: unknown;
  };
};

type Health = {
  ok: boolean;
  version?: string;
  models?: Array<ModelDetails>;
  error?: string;
  code?: string;
  detail?: string;
};

function DebugPage() {
  const [scraper, setScraper] = useState<Health | null>(null);
  const [llm, setLlm] = useState<Health | null>(null);
  const [busy, setBusy] = useState<null | 'scraper' | 'llm'>(null);
  const [config, setConfig] = useState<PublicConfig | null>(null);
  const [chunkPercentage, setChunkPercentage] = useState<number>(DEFAULT_CHUNK_PERCENTAGE);

  // Fetch server config (single source of truth from .env)
  useEffect(() => {
    fetch('/api/config')
      .then((res) => res.json())
      .then((data) => {
        setConfig(data);
        setChunkPercentage(data.chunkSizePercentage);
      })
      .catch(() => {
        // Silently fall back to defaults if config endpoint fails
      });
  }, []);

  const testScraper = async () => {
    setBusy('scraper');
    try {
      const res = await fetch('/api/debug/scraper');
      const data = (await res.json()) as Health;
      setScraper(data);
    } catch (e) {
      setScraper({ ok: false, error: e instanceof Error ? e.message : 'unknown_error' });
    } finally {
      setBusy(null);
    }
  };

  const testLlm = async () => {
    setBusy('llm');
    try {
      const res = await fetch('/api/debug/llm?models=1');
      const data = (await res.json()) as Health;
      setLlm(data);
    } catch (e) {
      setLlm({ ok: false, error: e instanceof Error ? e.message : 'unknown_error' });
    } finally {
      setBusy(null);
    }
  };

  return (
    <main className="mx-auto max-w-3xl p-6 space-y-6">
      <h1 className="text-2xl font-bold">Debug</h1>

      {/* Chunk Configuration Section */}
      <section className="space-y-3 rounded-lg border border-gray-200 bg-white p-4">
        <h2 className="text-lg font-semibold">Content Chunking Configuration</h2>
        <div className="grid grid-cols-2 gap-4 text-sm">
          <div>
            <span className="font-medium">Chunk Size Percentage:</span>
            <span className="ml-2 font-mono">{(chunkPercentage * 100).toFixed(0)}%</span>
          </div>
          <div>
            <span className="font-medium">Max Chunk Size:</span>
            <span className="ml-2 font-mono">
              {(config?.maxChunkSize ?? DEFAULT_MAX_CHUNK_SIZE).toLocaleString()} tokens
            </span>
          </div>
          {config?.configuredContextLength && (
            <div>
              <span className="font-medium">Configured Context Length:</span>
              <span className="ml-2 font-mono">
                {config.configuredContextLength.toLocaleString()} tokens
              </span>
            </div>
          )}
          {llm?.models?.[0]?.details?.context_length && (
            <>
              <div>
                <span className="font-medium">Actual Model Context:</span>
                <span className="ml-2 font-mono">
                  {llm.models[0].details.context_length.toLocaleString()} tokens
                </span>
              </div>
              <div className="col-span-2">
                <span className="font-medium">Effective Chunk Size:</span>
                <span className="ml-2 font-mono text-emerald-600">
                  {calculateEffectiveChunkSize(
                    llm.models[0].details.context_length,
                    chunkPercentage,
                    config?.maxChunkSize ?? DEFAULT_MAX_CHUNK_SIZE,
                  ).toLocaleString()}{' '}
                  tokens
                </span>
                <span className="ml-2 text-xs text-gray-500">
                  (min of{' '}
                  {Math.floor(
                    llm.models[0].details.context_length * chunkPercentage,
                  ).toLocaleString()}{' '}
                  and {(config?.maxChunkSize ?? DEFAULT_MAX_CHUNK_SIZE).toLocaleString()})
                </span>
              </div>
            </>
          )}
        </div>
        <div className="pt-2">
          <label htmlFor="chunk-percentage" className="block text-sm font-medium">
            Adjust Chunk Percentage (Config Only - Not Applied)
          </label>
          <input
            id="chunk-percentage"
            type="range"
            min="10"
            max="100"
            step="5"
            value={chunkPercentage * 100}
            onChange={(e) => setChunkPercentage(Number(e.target.value) / 100)}
            className="mt-1 w-full"
          />
          <p className="mt-1 text-xs text-gray-500">
            This slider shows how changing CHUNK_SIZE_PERCENTAGE affects chunk size.
          </p>
        </div>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Browser Scraper</h2>
        <button
          type="button"
          onClick={testScraper}
          disabled={busy === 'scraper'}
          className="rounded bg-blue-600 px-4 py-2 text-white disabled:opacity-50"
        >
          {busy === 'scraper' ? 'Checking…' : 'Check Scraper'}
        </button>
        {scraper && (
          <pre className="mt-2 overflow-auto rounded border bg-gray-50 p-3 text-sm">
            {JSON.stringify(scraper, null, 2)}
          </pre>
        )}
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">LLM (Ollama)</h2>
        <button
          type="button"
          onClick={testLlm}
          disabled={busy === 'llm'}
          className="rounded bg-emerald-600 px-4 py-2 text-white disabled:opacity-50"
        >
          {busy === 'llm' ? 'Checking…' : 'Check LLM'}
        </button>
        {llm && (
          <div className="mt-2 space-y-2">
            {llm.ok ? (
              <div className="rounded border border-emerald-200 bg-emerald-50 p-3">
                <div className="font-semibold text-emerald-800">✓ LLM Connected</div>
                {llm.version && (
                  <div className="mt-1 text-sm text-emerald-700">Version: {llm.version}</div>
                )}
                {llm.models && llm.models.length > 0 && (
                  <div className="mt-2 space-y-2 text-sm">
                    <div className="font-medium text-emerald-800">Models</div>
                    <ul className="divide-y divide-emerald-200 rounded border border-emerald-200 bg-white/40">
                      {llm.models.map((m, idx) => {
                        const isDefault = config?.model && m.model === config.model;
                        const ctx = m.details?.context_length;
                        return (
                          <li key={m.model + (m.modified_at ?? String(idx))} className="p-2">
                            <div className="font-medium text-emerald-900">
                              {isDefault && (
                                <span title="Default model" className="mr-1">
                                  *
                                </span>
                              )}
                              {m.model}
                              {typeof ctx === 'number' && (
                                <span className="ml-2 font-normal text-emerald-700">
                                  ({ctx.toLocaleString()} tokens)
                                </span>
                              )}
                            </div>
                            {m.modified_at && (
                              <div className="text-xs text-emerald-600">
                                Modified: {new Date(m.modified_at).toLocaleString()}
                              </div>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded border border-red-200 bg-red-50 p-3">
                <div className="font-semibold text-red-800">✗ LLM Error</div>
                {llm.error && <div className="mt-1 text-sm text-red-700">{llm.error}</div>}
                {llm.code && <div className="mt-1 text-xs text-red-600">Code: {llm.code}</div>}
                {llm.detail && <div className="mt-1 text-xs text-red-600">{llm.detail}</div>}
              </div>
            )}
            <details className="mt-2">
              <summary className="cursor-pointer text-sm text-gray-600 hover:text-gray-800">
                Show raw JSON
              </summary>
              <pre className="mt-2 overflow-auto rounded border bg-gray-50 p-3 text-xs">
                {JSON.stringify(llm, null, 2)}
              </pre>
            </details>
          </div>
        )}
      </section>
    </main>
  );
}
