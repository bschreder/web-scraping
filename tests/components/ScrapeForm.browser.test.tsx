import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { ScrapeForm } from '~/components/ScrapeForm';
import type { FormEvent } from 'react';

async function setup() {
  const props = {
    url: '',
    setUrl: vi.fn(),
    question: '',
    setQuestion: vi.fn(),
    waitForSelector: '',
    setWaitForSelector: vi.fn(),
    systemPrompt: '',
    setSystemPrompt: vi.fn(),
    loading: false,
    analyzing: false,
    hasResult: false,
    onSubmit: vi.fn((e: FormEvent) => e.preventDefault()),
    onAnalyze: vi.fn(),
    onReset: vi.fn(),
  };
  await render(<ScrapeForm {...props} />);
  return { props };
}

describe('ScrapeForm (browser)', () => {
  it('renders inputs with accessible labels and submits', async () => {
    const { props } = await setup();

    const urlInput = document.getElementById('scrape-url') as HTMLInputElement;
    const questionInput = document.getElementById('scrape-question') as HTMLInputElement;

    urlInput.value = 'https://example.com';
    urlInput.dispatchEvent(new Event('input', { bubbles: true }));
    questionInput.value = 'What is this about?';
    questionInput.dispatchEvent(new Event('input', { bubbles: true }));

    const submitBtn = document.getElementById('scrape-submit-btn') as HTMLButtonElement;
    submitBtn.click();

    expect(props.onSubmit).toHaveBeenCalled();
  });

  it('disables analyze button when no result or question', async () => {
    const props = {
      url: 'https://example.com',
      setUrl: vi.fn(),
      question: '',
      setQuestion: vi.fn(),
      waitForSelector: '',
      setWaitForSelector: vi.fn(),
      systemPrompt: '',
      setSystemPrompt: vi.fn(),
      loading: false,
      analyzing: false,
      hasResult: false,
      onSubmit: vi.fn((e: FormEvent) => e.preventDefault()),
      onAnalyze: vi.fn(),
      onReset: vi.fn(),
    };

    await render(<ScrapeForm {...props} />);
    const analyzeBtn = document.getElementById('scrape-analyze-btn') as HTMLButtonElement;
    expect(analyzeBtn.disabled).toBe(true);
  });

  it('resets when Reset is clicked', async () => {
    const { props } = await setup();
    const resetBtn = document.getElementById('scrape-reset-btn') as HTMLButtonElement;
    resetBtn.click();
    expect(props.onReset).toHaveBeenCalled();
  });
});
