import type { ScrapeResult } from '~/scraper/scraper';

export type ResultDisplayProps = {
  result: ScrapeResult;
};

/**
 * Display component for scraping results.
 *
 * @param props - Scrape result data
 * @returns Rendered result display
 */
export function ResultDisplay({ result }: ResultDisplayProps) {
  return (
    <section className="space-y-2">
      <h2 className="text-xl font-semibold">Result</h2>
      <pre className="overflow-auto rounded border bg-gray-50 p-3 text-xs">
        {JSON.stringify(result, null, 2)}
      </pre>
    </section>
  );
}
