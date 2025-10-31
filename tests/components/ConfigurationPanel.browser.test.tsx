import { describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-react';
import { ConfigurationPanel } from '~/components/ConfigurationPanel';

describe('ConfigurationPanel (browser)', () => {
  it('renders labels and responds to number input changes', async () => {
    const setTimeoutMs = vi.fn();
    const setRetries = vi.fn();
    const setBackoffMs = vi.fn();

    await render(
      <ConfigurationPanel
        timeoutMs={30000}
        setTimeoutMs={setTimeoutMs}
        retries={3}
        setRetries={setRetries}
        backoffMs={500}
        setBackoffMs={setBackoffMs}
      />,
    );

    // Verify "Timeout (ms)" label exists
    const timeoutLabel = page.getByText('Timeout (ms)');
    await expect.element(timeoutLabel).toBeInTheDocument();

    // Change the timeout input using proper label association
    const timeoutInput = page.getByLabelText('Timeout (ms)');
    await userEvent.fill(timeoutInput, '60000');
    expect(setTimeoutMs).toHaveBeenCalledWith(60000);
  });
});
