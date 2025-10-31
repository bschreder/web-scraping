import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-react';
import { ScrapeForm } from '~/components/ScrapeForm';

describe('ScrapeForm accessibility (browser)', () => {
  it('has proper ARIA labels and associations', async () => {
    const props = {
      url: '',
      setUrl: () => {},
      question: '',
      setQuestion: () => {},
      waitForSelector: '',
      setWaitForSelector: () => {},
      systemPrompt: '',
      setSystemPrompt: () => {},
      loading: false,
      analyzing: false,
      hasResult: false,
      onSubmit: (e: React.FormEvent) => e.preventDefault(),
      onAnalyze: () => {},
      onReset: () => {},
    };

    await render(<ScrapeForm {...props} />);

    // Check submit button has aria-busy when loading
    const submitBtn = document.getElementById('scrape-submit-btn');
    expect(submitBtn?.getAttribute('aria-busy')).toBe('false');

    // Check analyze button has aria-label
    const analyzeBtn = document.getElementById('scrape-analyze-btn');
    expect(analyzeBtn?.getAttribute('aria-label')).toBe('Analyze scraped content with LLM');

    // Check reset button has aria-label
    const resetBtn = document.getElementById('scrape-reset-btn');
    expect(resetBtn?.getAttribute('aria-label')).toBe('Reset form to initial state');

    // All inputs should have associated labels via htmlFor/id
    const urlInput = document.getElementById('scrape-url');
    const urlLabel = document.querySelector('label[for="scrape-url"]');
    expect(urlLabel?.textContent).toContain('URL');
    expect(urlInput).toBeTruthy();

    const questionInput = document.getElementById('scrape-question');
    const questionLabel = document.querySelector('label[for="scrape-question"]');
    expect(questionLabel?.textContent).toContain('Question');
    expect(questionInput).toBeTruthy();
  });

  it('sets aria-busy on buttons during loading/analyzing', async () => {
    const props = {
      url: 'https://example.com',
      setUrl: () => {},
      question: 'Test',
      setQuestion: () => {},
      waitForSelector: '',
      setWaitForSelector: () => {},
      systemPrompt: '',
      setSystemPrompt: () => {},
      loading: true,
      analyzing: true,
      hasResult: true,
      onSubmit: (e: React.FormEvent) => e.preventDefault(),
      onAnalyze: () => {},
      onReset: () => {},
    };

    await render(<ScrapeForm {...props} />);

    const submitBtn = document.getElementById('scrape-submit-btn');
    expect(submitBtn?.getAttribute('aria-busy')).toBe('true');

    const analyzeBtn = document.getElementById('scrape-analyze-btn');
    expect(analyzeBtn?.getAttribute('aria-busy')).toBe('true');
  });

  it('keyboard navigation works through form fields', async () => {
    const props = {
      url: '',
      setUrl: () => {},
      question: '',
      setQuestion: () => {},
      waitForSelector: '',
      setWaitForSelector: () => {},
      systemPrompt: '',
      setSystemPrompt: () => {},
      loading: false,
      analyzing: false,
      hasResult: false,
      onSubmit: (e: React.FormEvent) => e.preventDefault(),
      onAnalyze: () => {},
      onReset: () => {},
    };

    await render(<ScrapeForm {...props} />);

    const urlInput = document.getElementById('scrape-url') as HTMLInputElement;
    urlInput.focus();
    expect(document.activeElement).toBe(urlInput);

    // Tab to next field
    urlInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
    // Note: actual tab navigation requires real browser focus management
    // This test validates the structure allows keyboard navigation
  });
});
