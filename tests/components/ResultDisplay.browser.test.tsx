import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-react';
import { ResultDisplay } from '~/components/ResultDisplay';
import type { ScrapeResult } from '~/scraper/scraper';

const result: ScrapeResult = {
  url: 'https://example.com',
  status: 200,
  contentType: 'text/html',
  headers: { 'content-type': 'text/html' },
  html: '<html></html>',
};

describe('ResultDisplay (browser)', () => {
  it('shows result section and JSON', async () => {
    await render(<ResultDisplay result={result} />);
    const title = Array.from(document.querySelectorAll('h2')).find((n) =>
      n.textContent?.includes('Result'),
    );
    expect(title).toBeTruthy();
    const pre = document.querySelector('pre');
    expect(pre?.textContent).toContain('https://example.com');
  });
});
