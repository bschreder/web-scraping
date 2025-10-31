import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page, userEvent } from 'vitest/browser';
import { JobConfigurationPanel } from '~/components/JobConfigurationPanel';

describe('JobConfigurationPanel (browser)', () => {
  it('renders all job configuration inputs', async () => {
    const setMaxDepth = vi.fn();
    const setMaxRequests = vi.fn();
    const setMaxRetries = vi.fn();
    const setTimeoutMs = vi.fn();

    await render(
      <JobConfigurationPanel
        maxDepth={3}
        setMaxDepth={setMaxDepth}
        maxRequests={20}
        setMaxRequests={setMaxRequests}
        maxRetries={3}
        setMaxRetries={setMaxRetries}
        timeoutMs={30000}
        setTimeoutMs={setTimeoutMs}
      />,
    );

    const maxDepthLabel = page.getByText('Max Depth');
    await expect.element(maxDepthLabel).toBeInTheDocument();

    const maxRequestsLabel = page.getByText('Max Requests');
    await expect.element(maxRequestsLabel).toBeInTheDocument();

    const maxRetriesLabel = page.getByText('Max Retries');
    await expect.element(maxRetriesLabel).toBeInTheDocument();

    const timeoutLabel = page.getByText('Timeout (ms)');
    await expect.element(timeoutLabel).toBeInTheDocument();
  });

  it('allows changing max depth', async () => {
    const setMaxDepth = vi.fn();
    const setMaxRequests = vi.fn();
    const setMaxRetries = vi.fn();
    const setTimeoutMs = vi.fn();

    await render(
      <JobConfigurationPanel
        maxDepth={3}
        setMaxDepth={setMaxDepth}
        maxRequests={20}
        setMaxRequests={setMaxRequests}
        maxRetries={3}
        setMaxRetries={setMaxRetries}
        timeoutMs={30000}
        setTimeoutMs={setTimeoutMs}
      />,
    );

    const maxDepthInput = page.getByLabelText('Max Depth');
    await userEvent.fill(maxDepthInput, '5');

    // Verify that setMaxDepth was called with the new value
    await vi.waitFor(
      () => {
        expect(setMaxDepth).toHaveBeenCalledWith(5);
      },
      { timeout: 1000 },
    );
  });

  it('displays current values correctly', async () => {
    const setMaxDepth = vi.fn();
    const setMaxRequests = vi.fn();
    const setMaxRetries = vi.fn();
    const setTimeoutMs = vi.fn();

    await render(
      <JobConfigurationPanel
        maxDepth={7}
        setMaxDepth={setMaxDepth}
        maxRequests={50}
        setMaxRequests={setMaxRequests}
        maxRetries={5}
        setMaxRetries={setMaxRetries}
        timeoutMs={60000}
        setTimeoutMs={setTimeoutMs}
      />,
    );

    const maxDepthInput = page.getByLabelText('Max Depth');
    const maxDepthElement = await maxDepthInput.element();
    expect((maxDepthElement as HTMLInputElement).value).toBe('7');

    const maxRequestsInput = page.getByLabelText('Max Requests');
    const maxRequestsElement = await maxRequestsInput.element();
    expect((maxRequestsElement as HTMLInputElement).value).toBe('50');

    const maxRetriesInput = page.getByLabelText('Max Retries');
    const maxRetriesElement = await maxRetriesInput.element();
    expect((maxRetriesElement as HTMLInputElement).value).toBe('5');

    const timeoutInput = page.getByLabelText('Timeout (ms)');
    const timeoutElement = await timeoutInput.element();
    expect((timeoutElement as HTMLInputElement).value).toBe('60000');
  });
});
