import type { FormEvent } from 'react';
import { TextArea } from '~/components/forms/TextArea';
import { TextInput } from '~/components/forms/TextInput';

export type ScrapeFormProps = {
  url: string;
  setUrl: (value: string) => void;
  question: string;
  setQuestion: (value: string) => void;
  waitForSelector: string;
  setWaitForSelector: (value: string) => void;
  systemPrompt: string;
  setSystemPrompt: (value: string) => void;
  loading: boolean;
  analyzing: boolean;
  hasResult: boolean;
  onSubmit: (e: FormEvent) => void;
  onAnalyze: () => void;
  onReset: () => void;
};

/**
 * Main scraping form with URL, question, and configuration fields.
 * System prompt is positioned below wait for selector.
 * All form elements have proper IDs and ARIA attributes for accessibility.
 *
 * @param props - Form state and handlers
 * @returns Rendered scrape form
 */
export function ScrapeForm({
  url,
  setUrl,
  question,
  setQuestion,
  waitForSelector,
  setWaitForSelector,
  systemPrompt,
  setSystemPrompt,
  loading,
  analyzing,
  hasResult,
  onSubmit,
  onAnalyze,
  onReset,
}: ScrapeFormProps) {
  return (
    <form onSubmit={onSubmit} className="space-y-4" id="scrape-form">
      <TextInput
        id="scrape-url"
        label="URL"
        value={url}
        onChange={setUrl}
        type="url"
        required
        placeholder="https://example.com"
      />
      <TextInput
        id="scrape-question"
        label="Question"
        value={question}
        onChange={setQuestion}
        required
        placeholder="What is the ...?"
      />
      <TextInput
        id="scrape-wait-selector"
        label="Wait for Selector (optional)"
        value={waitForSelector}
        onChange={setWaitForSelector}
        placeholder="article, [data-content], .main-content"
        description="CSS selector to wait for before capturing HTML. Useful for JS-heavy sites."
      />
      <TextArea
        id="scrape-system-prompt"
        label="System Prompt (optional)"
        value={systemPrompt}
        onChange={setSystemPrompt}
        rows={2}
        placeholder="You are a helpful scraping assistant..."
      />

      <div id="scrape-actions" className="flex gap-3">
        <button
          id="scrape-submit-btn"
          type="submit"
          disabled={loading}
          className="rounded bg-blue-600 px-4 py-2 text-white disabled:opacity-50"
          aria-busy={loading}
        >
          {loading ? 'Scraping…' : 'Submit'}
        </button>
        <button
          id="scrape-analyze-btn"
          type="button"
          disabled={analyzing || !hasResult || !question}
          onClick={onAnalyze}
          className="rounded bg-emerald-600 px-4 py-2 text-white disabled:opacity-50"
          aria-busy={analyzing}
          aria-label="Analyze scraped content with LLM"
        >
          {analyzing ? 'Analyzing…' : 'Analyze with LLM'}
        </button>
        <button
          id="scrape-reset-btn"
          type="button"
          onClick={onReset}
          className="rounded border px-4 py-2"
          aria-label="Reset form to initial state"
        >
          Reset
        </button>
      </div>
    </form>
  );
}
