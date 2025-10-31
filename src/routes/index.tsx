import { createFileRoute } from '@tanstack/react-router';
import { useState } from 'react';
import { AnalysisDisplay } from '~/components/AnalysisDisplay';
import { ConfigurationPanel } from '~/components/ConfigurationPanel';
import { JobConfigurationPanel } from '~/components/JobConfigurationPanel';
import { JobRunner } from '~/components/JobRunner';
import { ResultDisplay } from '~/components/ResultDisplay';
import { ScrapeForm } from '~/components/ScrapeForm';
import type { AnalyzeResult } from '~/llm/ollamaClient';
import type { ScrapeResult } from '~/scraper/scraper';

/**
 * Main home page component for scraping and analysis.
 * @returns JSX.Element
 */
export function Home() {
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
  const [maxDepth, setMaxDepth] = useState(3);
  const [maxRequests, setMaxRequests] = useState(20);
  const [maxRetries, setMaxRetries] = useState(3);
  const [jobTimeoutMs, setJobTimeoutMs] = useState(30000);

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
          linkDepth: 1,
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
    setAnalysis(null);
  }

  return (
    <main id="home-page" className="mx-auto max-w-7xl p-6">
      <header id="page-header" className="mb-6">
        <h1 className="text-3xl font-bold">Web Scraping App</h1>
        <p className="text-sm text-gray-500">
          Enter a URL and a question. We will fetch the page, return HTML + headers, and later
          prioritize links via LLM if the answer is not found.
        </p>
      </header>
      <div id="main-content" className="flex gap-6">
        <div id="content-area" className="flex-1 space-y-6">
          <ScrapeForm
            url={url}
            setUrl={setUrl}
            question={question}
            setQuestion={setQuestion}
            waitForSelector={waitForSelector}
            setWaitForSelector={setWaitForSelector}
            systemPrompt={systemPrompt}
            setSystemPrompt={setSystemPrompt}
            loading={loading}
            analyzing={analyzing}
            hasResult={!!result?.html}
            onSubmit={onSubmit}
            onAnalyze={onAnalyze}
            onReset={onReset}
          />
          {error && (
            <div
              id="error-message"
              className="rounded border border-red-300 bg-red-50 p-3 text-red-700"
              role="alert"
              aria-live="polite"
            >
              {error}
            </div>
          )}
          {analysis && (
            <div id="analysis-results">
              <AnalysisDisplay analysis={analysis} />
            </div>
          )}
          {result && (
            <div id="scrape-results">
              <ResultDisplay result={result} />
            </div>
          )}
          <div id="job-runner-section">
            <JobRunner
              url={url}
              question={question}
              systemPrompt={systemPrompt}
              maxDepth={maxDepth}
              maxRequests={maxRequests}
              maxRetries={maxRetries}
              timeoutMs={jobTimeoutMs}
              onError={setError}
            />
          </div>
        </div>
        <aside id="configuration-sidebar" className="w-80 shrink-0">
          <div className="sticky top-6 space-y-4">
            <ConfigurationPanel
              timeoutMs={timeoutMs}
              setTimeoutMs={setTimeoutMs}
              retries={retries}
              setRetries={setRetries}
              backoffMs={backoffMs}
              setBackoffMs={setBackoffMs}
            />
            <JobConfigurationPanel
              maxDepth={maxDepth}
              setMaxDepth={setMaxDepth}
              maxRequests={maxRequests}
              setMaxRequests={setMaxRequests}
              maxRetries={maxRetries}
              setMaxRetries={setMaxRetries}
              timeoutMs={jobTimeoutMs}
              setTimeoutMs={setJobTimeoutMs}
            />
          </div>
        </aside>
      </div>
    </main>
  );
}

/**
 * Home route for the main scraping UI.
 * @remarks Entry point for user input and results display.
 */
export const Route = createFileRoute('/')({ component: Home });

// Test-only export alias to enable component testing in Vitest Browser Mode without wiring the full router
// Consumers should use the route, not this named export.
export { Home as HomePage };
