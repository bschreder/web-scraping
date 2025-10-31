import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-react';
import { HomePage } from '~/routes/index';

describe('Home route (browser)', () => {
  beforeEach(() => {
    window.fetch = vi.fn();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders app header and form', async () => {
    await render(<HomePage />);
    const header = Array.from(document.querySelectorAll('h1')).find((n) =>
      n.textContent?.includes('Web Scraping App'),
    );
    expect(header).toBeTruthy();

    const form = document.getElementById('scrape-form');
    expect(form).toBeTruthy();

    // Buttons present
    expect(document.getElementById('scrape-submit-btn')).toBeTruthy();
    expect(document.getElementById('scrape-analyze-btn')).toBeTruthy();
  });

  it('submits scrape request successfully', async () => {
    const mockResult = {
      url: 'https://example.com',
      status: 200,
      contentType: 'text/html',
      headers: { 'content-type': 'text/html' },
      html: '<html><body>Test</body></html>',
    };

    vi.mocked(fetch).mockResolvedValueOnce({
      ok: true,
      json: async () => mockResult,
    } as Response);

    await render(<HomePage />);

    const urlInput = page.getByLabelText('URL');
    await userEvent.fill(urlInput, 'https://example.com');

    const questionInput = page.getByLabelText('Question');
    await userEvent.fill(questionInput, 'What is this?');

    const submitBtn = document.getElementById('scrape-submit-btn') as HTMLButtonElement;
    await userEvent.click(submitBtn);

    await vi.waitFor(() => {
      expect(fetch).toHaveBeenCalledWith(
        '/api/scrape',
        expect.objectContaining({
          method: 'POST',
          headers: { 'content-type': 'application/json' },
        }),
      );
    });
  });

  it('calls API with error on failed scrape', async () => {
    vi.mocked(fetch).mockResolvedValueOnce({
      ok: false,
      json: async () => ({ error: 'network_error', code: 'ERR_NETWORK' }),
    } as Response);

    await render(<HomePage />);

    const urlInput = page.getByLabelText('URL');
    await userEvent.fill(urlInput, 'https://example.com');

    const questionInput = page.getByLabelText('Question');
    await userEvent.fill(questionInput, 'What is this?');

    const submitBtn = document.getElementById('scrape-submit-btn') as HTMLButtonElement;
    await userEvent.click(submitBtn);

    await vi.waitFor(() => {
      expect(fetch).toHaveBeenCalledWith('/api/scrape', expect.any(Object));
    });
  });

  it('resets form when reset button is clicked', async () => {
    await render(<HomePage />);

    const urlInput = page.getByLabelText('URL');
    await userEvent.fill(urlInput, 'https://example.com');

    const element = await urlInput.element();
    expect((element as HTMLInputElement).value).toBe('https://example.com');

    const resetBtn = document.getElementById('scrape-reset-btn') as HTMLButtonElement;
    await userEvent.click(resetBtn);

    const resetElement = await urlInput.element();
    expect((resetElement as HTMLInputElement).value).toBe('');
  });

  it('calls analyze API when result exists', async () => {
    const mockScrapeResult = {
      url: 'https://example.com',
      status: 200,
      contentType: 'text/html',
      headers: { 'content-type': 'text/html' },
      html: '<html><body>Test content</body></html>',
    };

    const mockAnalysisResult = {
      status: 'ok' as const,
      answer: 'This is the answer',
      confidence: 0.95,
      sources: [],
    };

    vi.mocked(fetch)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => mockScrapeResult,
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => mockAnalysisResult,
      } as Response);

    await render(<HomePage />);

    // First scrape
    const urlInput = page.getByLabelText('URL');
    await userEvent.fill(urlInput, 'https://example.com');

    const questionInput = page.getByLabelText('Question');
    await userEvent.fill(questionInput, 'What is this about?');

    const submitBtn = document.getElementById('scrape-submit-btn') as HTMLButtonElement;
    await userEvent.click(submitBtn);

    // Wait a bit for state to update
    await new Promise((resolve) => setTimeout(resolve, 100));

    // Then analyze
    const analyzeBtn = document.getElementById('scrape-analyze-btn') as HTMLButtonElement;
    await userEvent.click(analyzeBtn);

    await vi.waitFor(
      () => {
        expect(fetch).toHaveBeenCalledTimes(2);
        expect(fetch).toHaveBeenLastCalledWith(
          '/api/analyze',
          expect.objectContaining({
            method: 'POST',
          }),
        );
      },
      { timeout: 2000 },
    );
  });
});
