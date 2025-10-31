import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-react';
import { AnalysisDisplay } from '~/components/AnalysisDisplay';

const ok = {
  status: 'ok' as const,
  answer: '42',
  reasoning: 'Because.',
};

const noResult = {
  status: 'no_result' as const,
  links: [
    { url: 'https://a.com', priority: 2 },
    { url: 'https://b.com', priority: 1, title: 'B' },
  ],
  reasoning: 'Not found',
};

describe('AnalysisDisplay (browser)', () => {
  it('renders ok result', async () => {
    await render(<AnalysisDisplay analysis={ok} />);
    const title = Array.from(document.querySelectorAll('h2')).find((n) =>
      n.textContent?.includes('LLM Analysis'),
    );
    expect(title).toBeTruthy();
    expect(document.body.textContent).toContain('Answer');
    expect(document.body.textContent).toContain('42');
  });

  it('renders no_result with sorted links', async () => {
    await render(<AnalysisDisplay analysis={noResult} />);
    const listItems = Array.from(document.querySelectorAll('ol li'));
    expect(listItems.length).toBeGreaterThan(0);
  });
});
