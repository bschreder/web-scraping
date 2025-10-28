import { createFileRoute } from '@tanstack/react-router';
import { useEffect, useRef, useState } from 'react';
import type { JobProgress } from '~/jobs/jobManager';
import type { AnalyzeResult } from '~/llm/ollamaClient';
import type { ScrapeResult } from '~/scraper/scraper';

export const Route = createFileRoute('/')({ component: Home });

function Home() {
  const [url, setUrl] = useState('');
  const [question, setQuestion] = useState('');
  const [systemPrompt, setSystemPrompt] = useState('');
  const [timeoutMs, setTimeoutMs] = useState(30000);
  const [retries, setRetries] = useState(3);
  const [backoffMs, setBackoffMs] = useState(500);
  const [waitForSelector, setWaitForSelector] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ScrapeResult | null>(null);
  const [analysis, setAnalysis] = useState<AnalyzeResult | null>(null);
  const [analyzing, setAnalyzing] = useState(false);

  // Job config/state
  const [maxDepth, setMaxDepth] = useState(3);
  const [maxRequests, setMaxRequests] = useState(20);
  const [jobId, setJobId] = useState<string | null>(null);
  const [jobProgress, setJobProgress] = useState<JobProgress | null>(null);
  const [jobRunning, setJobRunning] = useState(false);
  const esRef = useRef<EventSource | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch('/api/scrape', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          url,
          timeoutMs,
          retries,
          backoffMs,
          waitForSelector: waitForSelector || undefined,
          // Ensure content extraction + chunking to avoid oversize prompts
          extractContent: true,
          enableChunking: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        const code = data?.code ? ` [${data.code}]` : '';
        throw new Error((data?.error ?? 'request_failed') + code);
      }
      setResult(data);
      setAnalysis(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'unknown_error');
    } finally {
      setLoading(false);
    }
  }

  async function onAnalyze() {
    if (!result?.html) return;
    setAnalyzing(true);
    setError(null);
    setAnalysis(null);
    try {
      const res = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          html: result.html,
          question,
          url: result.url,
          systemPrompt: systemPrompt || undefined,
          linkDepth: 1, // initial depth when analyzing the first page
          // Pass chunks when available so the server analyzes sequentially
          chunks: result.chunks,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        const code = data?.code ? ` [${data.code}]` : '';
        throw new Error((data?.error ?? 'analyze_failed') + code);
      }
      setAnalysis(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'unknown_error');
    } finally {
      setAnalyzing(false);
    }
  }

  function onReset() {
    setUrl('');
    setQuestion('');
    setSystemPrompt('');
    setTimeoutMs(30000);
    setRetries(3);
    setBackoffMs(500);
    setWaitForSelector('');
    setError(null);
    setResult(null);
    // job
    setMaxDepth(3);
    setMaxRequests(20);
    cleanupStream();
    setJobId(null);
    setJobProgress(null);
    setJobRunning(false);
  }

  function cleanupStream() {
    if (esRef.current) {
      esRef.current.close();
      esRef.current = null;
    }
  }

  async function onStartJob() {
    setError(null);
    setJobProgress(null);
    setJobRunning(true);
    try {
      const res = await fetch('/api/jobs/start', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          url,
          question,
          systemPrompt: systemPrompt || undefined,
          maxDepth,
          maxRequests,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error ?? 'job_start_failed');
      setJobId(data.jobId);
      setJobProgress(data.progress);
      // subscribe to SSE
      const es = new EventSource(`/api/jobs/stream/${data.jobId}`);
      es.onmessage = (evt) => {
        try {
          const p: JobProgress = JSON.parse(evt.data);
          setJobProgress(p);
          if (p.status === 'completed' || p.status === 'canceled' || p.status === 'error') {
            setJobRunning(false);
            cleanupStream();
          }
        } catch {
          // ignore malformed SSE payloads
        }
      };
      es.onerror = () => {
        // network drop: fall back to stop streaming; user can refresh progress manually if needed
        cleanupStream();
      };
      esRef.current = es;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'unknown_error');
      setJobRunning(false);
    }
  }

  async function onCancelJob() {
    if (!jobId) return;
    try {
      const res = await fetch(`/api/jobs/cancel/${jobId}`, { method: 'POST' });
      if (!res.ok) throw new Error('cancel_failed');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'unknown_error');
    } finally {
      cleanupStream();
      setJobRunning(false);
    }
  }

  useEffect(() => {
    return () => cleanupStream();
  }, []);

  return (
    <main className="mx-auto max-w-4xl p-6 space-y-6">
      <header>
        <h1 className="text-3xl font-bold">Web Scraping App</h1>
        <p className="text-sm text-gray-500">
          Enter a URL and a question. We’ll fetch the page, return HTML + headers, and later
          prioritize links via LLM if the answer isn’t found.
        </p>
      </header>

      <form onSubmit={onSubmit} className="space-y-4">
        <div>
          <label className="block text-sm font-medium">System Prompt (optional)</label>
          <textarea
            className="mt-1 w-full rounded border p-2"
            rows={2}
            value={systemPrompt}
            onChange={(e) => setSystemPrompt(e.target.value)}
            placeholder="You are a helpful scraping assistant..."
          />
        </div>
        <div>
          <label className="block text-sm font-medium">URL</label>
          <input
            className="mt-1 w-full rounded border p-2"
            required
            type="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://example.com"
          />
        </div>
        <div>
          <label className="block text-sm font-medium">Question</label>
          <input
            className="mt-1 w-full rounded border p-2"
            required
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="What is the ...?"
          />
        </div>

        <fieldset className="grid grid-cols-3 gap-4">
          <div>
            <label className="block text-sm font-medium">Timeout (ms)</label>
            <input
              className="mt-1 w-full rounded border p-2"
              type="number"
              min={1000}
              max={120000}
              value={timeoutMs}
              onChange={(e) => setTimeoutMs(Number(e.target.value))}
            />
          </div>
          <div>
            <label className="block text-sm font-medium">Retries</label>
            <input
              className="mt-1 w-full rounded border p-2"
              type="number"
              min={0}
              max={5}
              value={retries}
              onChange={(e) => setRetries(Number(e.target.value))}
            />
          </div>
          <div>
            <label className="block text-sm font-medium">Backoff (ms)</label>
            <input
              className="mt-1 w-full rounded border p-2"
              type="number"
              min={100}
              max={10000}
              value={backoffMs}
              onChange={(e) => setBackoffMs(Number(e.target.value))}
            />
          </div>
        </fieldset>

        <div>
          <label className="block text-sm font-medium">Wait for Selector (optional)</label>
          <input
            className="mt-1 w-full rounded border p-2"
            type="text"
            value={waitForSelector}
            onChange={(e) => setWaitForSelector(e.target.value)}
            placeholder="article, [data-content], .main-content"
          />
          <p className="mt-1 text-xs text-gray-500">
            CSS selector to wait for before capturing HTML. Useful for JS-heavy sites.
          </p>
        </div>

        <div className="flex gap-3">
          <button
            type="submit"
            disabled={loading}
            className="rounded bg-blue-600 px-4 py-2 text-white disabled:opacity-50"
          >
            {loading ? 'Scraping…' : 'Submit'}
          </button>
          <button
            type="button"
            disabled={analyzing || !result?.html || !question}
            onClick={onAnalyze}
            className="rounded bg-emerald-600 px-4 py-2 text-white disabled:opacity-50"
          >
            {analyzing ? 'Analyzing…' : 'Analyze with LLM'}
          </button>
          <button type="button" onClick={onReset} className="rounded border px-4 py-2">
            Reset
          </button>
        </div>
      </form>

      {error && (
        <div className="rounded border border-red-300 bg-red-50 p-3 text-red-700">{error}</div>
      )}

      {result && (
        <section className="space-y-2">
          <h2 className="text-xl font-semibold">Result</h2>
          <pre className="overflow-auto rounded border bg-gray-50 p-3 text-xs">
            {JSON.stringify(result, null, 2)}
          </pre>
        </section>
      )}

      {analysis && (
        <section className="space-y-2">
          <h2 className="text-xl font-semibold">LLM Analysis</h2>
          {analysis.status === 'ok' ? (
            <div className="rounded border bg-green-50 p-3">
              <div className="font-medium">Answer</div>
              <div className="mt-1">{analysis.answer}</div>
              {analysis.reasoning && (
                <div className="mt-2 text-sm text-gray-600">Reasoning: {analysis.reasoning}</div>
              )}
            </div>
          ) : (
            <div className="rounded border bg-yellow-50 p-3">
              <div className="font-medium">No direct answer. Prioritized links:</div>
              <ol className="mt-2 list-decimal pl-5">
                {analysis.links
                  ?.sort((a, b) => a.priority - b.priority)
                  .map((l) => (
                    <li key={l.url} className="truncate">
                      <a
                        className="text-blue-700 underline"
                        href={l.url}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {l.title ?? l.url}
                      </a>
                      <span className="ml-2 text-xs text-gray-500">(priority {l.priority})</span>
                    </li>
                  ))}
              </ol>
              {analysis.reasoning && (
                <div className="mt-2 text-sm text-gray-600">Reasoning: {analysis.reasoning}</div>
              )}
            </div>
          )}
        </section>
      )}

      {/* Multi-step job runner */}
      <section className="space-y-4">
        <h2 className="text-xl font-semibold">Multi-step job</h2>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium">Max Depth</label>
            <input
              className="mt-1 w-full rounded border p-2"
              type="number"
              min={1}
              max={10}
              value={maxDepth}
              onChange={(e) => setMaxDepth(Number(e.target.value))}
            />
          </div>
          <div>
            <label className="block text-sm font-medium">Max Requests</label>
            <input
              className="mt-1 w-full rounded border p-2"
              type="number"
              min={1}
              max={100}
              value={maxRequests}
              onChange={(e) => setMaxRequests(Number(e.target.value))}
            />
          </div>
        </div>
        <div className="flex gap-3">
          <button
            type="button"
            disabled={!url || !question || jobRunning}
            onClick={onStartJob}
            className="rounded bg-indigo-600 px-4 py-2 text-white disabled:opacity-50"
          >
            {jobRunning ? 'Running…' : 'Start Job'}
          </button>
          <button
            type="button"
            disabled={!jobId || !jobRunning}
            onClick={onCancelJob}
            className="rounded bg-rose-600 px-4 py-2 text-white disabled:opacity-50"
          >
            Cancel Job
          </button>
        </div>

        {jobProgress && (
          <div className="rounded border bg-gray-50 p-3">
            <div className="flex flex-wrap gap-4 text-sm">
              <div>
                <span className="font-medium">Status:</span> {jobProgress.status}
              </div>
              <div>
                <span className="font-medium">Processed:</span> {jobProgress.processed}/
                {jobProgress.totalLimit}
              </div>
              <div>
                <span className="font-medium">Pending:</span> {jobProgress.pending}
              </div>
            </div>
            {jobProgress.currentUrl && (
              <div className="mt-2 text-sm">
                <span className="font-medium">Current:</span> {jobProgress.currentUrl}
              </div>
            )}
            {jobProgress.answer && (
              <div className="mt-3 rounded border bg-green-50 p-2">
                <div className="font-medium">Answer</div>
                <div className="mt-1">{jobProgress.answer}</div>
              </div>
            )}
            {jobProgress.lastError && !jobProgress.answer && (
              <div className="mt-3 rounded border border-red-300 bg-red-50 p-2 text-red-700">
                {jobProgress.lastError}
              </div>
            )}
            {jobProgress.links?.length ? (
              <div className="mt-3">
                <div className="font-medium">Latest suggested links</div>
                <ol className="mt-2 list-decimal pl-5">
                  {jobProgress.links
                    .slice(0, 10)
                    .sort((a, b) => a.priority - b.priority)
                    .map((l) => (
                      <li key={l.url} className="truncate">
                        <a
                          className="text-blue-700 underline"
                          href={l.url}
                          target="_blank"
                          rel="noreferrer"
                        >
                          {l.title ?? l.url}
                        </a>
                        <span className="ml-2 text-xs text-gray-500">(priority {l.priority})</span>
                      </li>
                    ))}
                </ol>
              </div>
            ) : null}
          </div>
        )}
      </section>
    </main>
  );
}
