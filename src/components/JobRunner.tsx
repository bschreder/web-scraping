import { useEffect, useRef, useState } from 'react';
import type { JobProgress } from '~/jobs/jobManager';

export type JobRunnerProps = {
  url: string;
  question: string;
  systemPrompt?: string;
  maxDepth: number;
  maxRequests: number;
  maxRetries: number;
  timeoutMs: number;
  onError?: (error: string) => void;
};

/**
 * Multi-step job runner component with progress display.
 * Manages its own state including job execution, SSE connection, and progress tracking.
 *
 * @param props - Job configuration (url, question, systemPrompt, maxDepth, maxRequests, maxRetries, timeoutMs)
 * @returns Rendered job runner section
 */
export function JobRunner({
  url,
  question,
  systemPrompt,
  maxDepth,
  maxRequests,
  maxRetries,
  timeoutMs,
  onError,
}: JobRunnerProps) {
  const [jobId, setJobId] = useState<string | null>(null);
  const [jobProgress, setJobProgress] = useState<JobProgress | null>(null);
  const [jobRunning, setJobRunning] = useState(false);
  const esRef = useRef<EventSource | null>(null);

  function cleanupStream() {
    if (esRef.current) {
      esRef.current.close();
      esRef.current = null;
    }
  }

  async function onStartJob() {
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
          maxRetries,
          timeoutMs,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error ?? 'job_start_failed');
      setJobId(data.jobId);
      setJobProgress(data.progress);
      const es = new EventSource(`/api/jobs/stream/${data.jobId}`);
      es.onmessage = (evt) => {
        try {
          const p: JobProgress = JSON.parse(evt.data);
          setJobProgress(p);
          if (p.status === 'completed' || p.status === 'canceled' || p.status === 'error') {
            setJobRunning(false);
            cleanupStream();
          }
        } catch (err) {
          console.debug('Malformed SSE payload:', evt.data, err);
        }
      };
      es.onerror = () => {
        cleanupStream();
      };
      esRef.current = es;
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'unknown_error';
      if (onError) onError(errorMessage);
      setJobRunning(false);
    }
  }

  async function onCancelJob() {
    if (!jobId) return;
    try {
      const res = await fetch(`/api/jobs/cancel/${jobId}`, { method: 'POST' });
      if (!res.ok) throw new Error('cancel_failed');
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'unknown_error';
      if (onError) onError(errorMessage);
    } finally {
      cleanupStream();
      setJobRunning(false);
    }
  }

  useEffect(() => {
    return () => cleanupStream();
  }, []);
  return (
    <section className="space-y-4">
      <h2 className="text-xl font-semibold">Multi-step job</h2>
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
          {jobProgress.pendingUrls?.length ? (
            <div className="mt-3">
              <div className="font-medium">
                Pending queue ({jobProgress.pendingUrls.length} URLs)
              </div>
              <ul className="mt-2 max-h-40 overflow-y-auto rounded border bg-white p-2 text-sm">
                {jobProgress.pendingUrls.map((url, idx) => (
                  <li key={`${url}-${idx}`} className="truncate border-b py-1 last:border-b-0">
                    {url}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
}
