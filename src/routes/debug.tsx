import { createFileRoute } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { ChunkConfigDisplay } from '~/components/ChunkConfigDisplay';
import { HealthCheckDisplay, type Health } from '~/components/HealthCheckDisplay';

const DEFAULT_CHUNK_PERCENTAGE = 0.8;
const DEFAULT_MAX_CHUNK_SIZE = 8192;

type PublicConfig = {
  chunkSizePercentage: number;
  maxChunkSize: number;
  configuredContextLength: number;
  model: string;
};

/**
 * Debug route for health checks and chunk config display.
 * @remarks Used for manual testing and diagnostics.
 */
export const Route = createFileRoute('/debug')({
  component: DebugPage,
});

/**
 * Debug page component for manual health checks and config display.
 * @returns JSX.Element
 */
function DebugPage() {
  const [scraper, setScraper] = useState<Health | null>(null);
  const [llm, setLlm] = useState<Health | null>(null);
  const [busy, setBusy] = useState<null | 'scraper' | 'llm'>(null);
  const [config, setConfig] = useState<PublicConfig | null>(null);
  const [chunkPercentage, setChunkPercentage] = useState<number>(DEFAULT_CHUNK_PERCENTAGE);

  useEffect(() => {
    fetch('/api/config')
      .then((res) => res.json())
      .then((data) => {
        setConfig(data);
        setChunkPercentage(data.chunkSizePercentage);
      })
      .catch(() => {});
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
      <ChunkConfigDisplay
        chunkPercentage={chunkPercentage}
        setChunkPercentage={setChunkPercentage}
        maxChunkSize={config?.maxChunkSize ?? DEFAULT_MAX_CHUNK_SIZE}
        configuredContextLength={config?.configuredContextLength}
        actualContextLength={llm?.models?.[0]?.details?.context_length}
      />
      <HealthCheckDisplay
        title="Browser Scraper"
        health={scraper}
        busy={busy === 'scraper'}
        onCheck={testScraper}
        buttonLabel="Check Scraper"
        buttonColor="blue"
      />
      <HealthCheckDisplay
        title="LLM (Ollama)"
        health={llm}
        busy={busy === 'llm'}
        onCheck={testLlm}
        buttonLabel="Check LLM"
        buttonColor="emerald"
        defaultModel={config?.model}
      />
    </main>
  );
}
