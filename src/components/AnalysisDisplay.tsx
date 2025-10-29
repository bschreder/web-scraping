import type { AnalyzeResult } from '~/llm/ollamaClient';

export type AnalysisDisplayProps = {
  analysis: AnalyzeResult;
};

/**
 * Display component for LLM analysis results.
 *
 * @param props - Analysis result data
 * @returns Rendered analysis display
 */
export function AnalysisDisplay({ analysis }: AnalysisDisplayProps) {
  return (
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
  );
}
