import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page, userEvent } from 'vitest/browser';
import { JobRunner } from '~/components/JobRunner';

describe('JobRunner (browser)', () => {
  beforeEach(() => {
    window.fetch = vi.fn();
    window.EventSource = vi.fn(() => ({
      close: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
      onmessage: null,
      onerror: null,
      onopen: null,
      readyState: 0,
      url: '',
      withCredentials: false,
      CONNECTING: 0,
      OPEN: 1,
      CLOSED: 2,
    })) as unknown as typeof EventSource;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders start and cancel buttons', async () => {
    await render(
      <JobRunner
        url=""
        question=""
        maxDepth={3}
        maxRequests={20}
        maxRetries={3}
        timeoutMs={30000}
      />,
    );

    const startBtn = page.getByRole('button', { name: 'Start Job' });
    await expect.element(startBtn).toBeInTheDocument();

    const cancelBtn = page.getByRole('button', { name: 'Cancel Job' });
    await expect.element(cancelBtn).toBeInTheDocument();
  });

  it('allows changing max depth and max requests', async () => {
    // This test is no longer relevant since configuration moved to JobConfigurationPanel
    // JobRunner now receives these as props
    const { rerender } = await render(
      <JobRunner
        url=""
        question=""
        maxDepth={3}
        maxRequests={20}
        maxRetries={3}
        timeoutMs={30000}
      />,
    );

    // Verify component can be re-rendered with different props
    await rerender(
      <JobRunner
        url=""
        question=""
        maxDepth={5}
        maxRequests={50}
        maxRetries={5}
        timeoutMs={60000}
      />,
    );

    // Component should still render without errors
    const startBtn = page.getByRole('button', { name: 'Start Job' });
    await expect.element(startBtn).toBeInTheDocument();
  });

  it('calls start job API when start button is clicked', async () => {
    const mockJobStart = {
      jobId: 'job-123',
      progress: {
        jobId: 'job-123',
        status: 'running',
        url: 'https://example.com',
        question: 'What is this?',
        processedCount: 0,
        queueLength: 1,
        result: null,
      },
    };

    vi.mocked(fetch).mockResolvedValueOnce({
      ok: true,
      json: async () => mockJobStart,
    } as Response);

    await render(
      <JobRunner
        url="https://example.com"
        question="What is this?"
        maxDepth={3}
        maxRequests={20}
        maxRetries={3}
        timeoutMs={30000}
      />,
    );

    const startBtn = page.getByRole('button', { name: 'Start Job' });
    await userEvent.click(startBtn);

    // Wait for fetch to be called
    await vi.waitFor(
      () => {
        expect(fetch).toHaveBeenCalledWith(
          '/api/jobs/start',
          expect.objectContaining({
            method: 'POST',
            headers: { 'content-type': 'application/json' },
          }),
        );
      },
      { timeout: 2000 },
    );

    // Verify EventSource was created
    expect(EventSource).toHaveBeenCalledWith('/api/jobs/stream/job-123');
  });

  it('calls onError when job start fails', async () => {
    const onError = vi.fn();

    vi.mocked(fetch).mockResolvedValueOnce({
      ok: false,
      json: async () => ({ error: 'invalid_url' }),
    } as Response);

    await render(
      <JobRunner
        url="invalid-url"
        question="Test?"
        maxDepth={3}
        maxRequests={20}
        maxRetries={3}
        timeoutMs={30000}
        onError={onError}
      />,
    );

    const startBtn = page.getByRole('button', { name: 'Start Job' });
    await userEvent.click(startBtn);

    await vi.waitFor(
      () => {
        expect(onError).toHaveBeenCalledWith('invalid_url');
      },
      { timeout: 2000 },
    );
  });

  it('disables buttons appropriately based on state', async () => {
    await render(
      <JobRunner
        url="https://example.com"
        question="test"
        maxDepth={3}
        maxRequests={20}
        maxRetries={3}
        timeoutMs={30000}
      />,
    );

    const startBtn = page.getByRole('button', { name: 'Start Job' });
    const startElement = await startBtn.element();

    // Start button should be enabled when URL and question are provided
    expect((startElement as HTMLButtonElement).disabled).toBe(false);

    const cancelBtn = page.getByRole('button', { name: 'Cancel Job' });
    const cancelElement = await cancelBtn.element();

    // Cancel button should be disabled initially (no job running)
    expect((cancelElement as HTMLButtonElement).disabled).toBe(true);
  });
});
