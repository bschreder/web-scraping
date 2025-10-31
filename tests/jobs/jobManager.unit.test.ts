import { beforeEach, describe, expect, it, vi } from 'vitest';
import { JobManager, cancelJob, createJob, getJob } from '~/jobs/jobManager';

interface MockQueue {
  callbacks: {
    onStart: (item: { url: string; depth: number; controller: AbortController }) => void;
    onSuccess: (
      item: { url: string; depth: number; controller: AbortController },
      scrape: { url: string; status: number; html?: string; contentType?: string },
    ) => void;
    onError: (
      item: { url: string; depth: number; controller: AbortController },
      err: Error,
    ) => void;
    onDrain: () => void;
  };
  items: Array<{ url: string; depth: number; controller: AbortController }>;
  stats: { completed: number; limit: number; pending: number };
  enqueue: (url: string, opts: { depth: number; maxRetries: number }) => void;
  stop: (reason: string) => void;
  getStats: () => { completed: number; limit: number; pending: number };
  getPendingUrls: () => string[];
}

vi.mock('~/queue/requestQueue', () => ({
  RequestQueue: vi.fn(function (
    this: MockQueue,
    _deps: unknown,
    _cfg: unknown,
    callbacks: MockQueue['callbacks'],
  ) {
    this.callbacks = callbacks;
    this.items = [];
    this.stats = { completed: 0, limit: 10, pending: 0 };
    this.enqueue = vi.fn((url: string, opts: { depth: number; maxRetries: number }) => {
      this.items.push({ url, ...opts, controller: new AbortController() });
      this.stats.pending++;
    });
    this.stop = vi.fn();
    this.getStats = vi.fn(() => this.stats);
    this.getPendingUrls = vi.fn(() => this.items.map((item) => item.url));
    return this;
  }),
}));

vi.mock('~/llm/ollamaClient', () => ({
  analyzeWithChunking: vi.fn(async () => ({
    status: 'ok',
    answer: 'Test answer',
  })),
}));

describe('jobManager', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('JobManager', () => {
    it('should create a job with unique ID', () => {
      const job1 = new JobManager(
        { connectWSEndpoint: 'ws://test' },
        {
          url: 'https://example.com',
          question: 'Test question',
          maxDepth: 2,
          maxRequests: 10,
          maxRetries: 3,
          timeoutMs: 30000,
        },
      );

      const job2 = new JobManager(
        { connectWSEndpoint: 'ws://test' },
        {
          url: 'https://example.com',
          question: 'Test question',
          maxDepth: 2,
          maxRequests: 10,
          maxRetries: 3,
          timeoutMs: 30000,
        },
      );

      expect(job1.id).toBeDefined();
      expect(job2.id).toBeDefined();
      expect(job1.id).not.toBe(job2.id);
    });

    it('should start with pending status', () => {
      const job = new JobManager(
        { connectWSEndpoint: 'ws://test' },
        {
          url: 'https://example.com',
          question: 'Test question',
          maxDepth: 2,
          maxRequests: 10,
          maxRetries: 3,
          timeoutMs: 30000,
        },
      );

      expect(job.status).toBe('pending');
    });

    it('should enqueue initial URL when started', () => {
      const job = new JobManager(
        { connectWSEndpoint: 'ws://test' },
        {
          url: 'https://example.com',
          question: 'Test question',
          maxDepth: 2,
          maxRequests: 10,
          maxRetries: 3,
          timeoutMs: 30000,
        },
      );

      job.start();

      expect(job['queue'].enqueue).toHaveBeenCalledWith('https://example.com', {
        depth: 1,
        maxRetries: 3,
      });
    });

    it('should update status to running on queue start', () => {
      const job = new JobManager(
        { connectWSEndpoint: 'ws://test' },
        {
          url: 'https://example.com',
          question: 'Test question',
          maxDepth: 2,
          maxRequests: 10,
          maxRetries: 3,
          timeoutMs: 30000,
        },
      );

      const item = {
        url: 'https://example.com',
        depth: 1,
        controller: new AbortController(),
      };

      (job['queue'] as unknown as MockQueue).callbacks.onStart(item);

      expect(job.status).toBe('running');
    });

    it('should complete when answer is found', async () => {
      const { analyzeWithChunking } = await import('~/llm/ollamaClient');
      vi.mocked(analyzeWithChunking).mockResolvedValue({
        status: 'ok',
        answer: 'Found answer',
      });

      const job = new JobManager(
        { connectWSEndpoint: 'ws://test' },
        {
          url: 'https://example.com',
          question: 'Test question',
          maxDepth: 2,
          maxRequests: 10,
          maxRetries: 3,
          timeoutMs: 30000,
        },
      );

      const item = {
        url: 'https://example.com',
        depth: 1,
        controller: new AbortController(),
      };

      const scrape = {
        url: 'https://example.com',
        status: 200,
        html: '<html><body>Test</body></html>',
      };

      await (job['queue'] as unknown as MockQueue).callbacks.onSuccess(item, scrape);

      expect(job.status).toBe('completed');
      const progress = job.toProgress();
      expect(progress.answer).toBe('Found answer');
    });

    it('should enqueue follow-up links when no answer found', async () => {
      const { analyzeWithChunking } = await import('~/llm/ollamaClient');
      vi.mocked(analyzeWithChunking).mockResolvedValue({
        status: 'no_result',
        links: [
          { url: 'https://example.com/page1', priority: 1 },
          { url: 'https://example.com/page2', priority: 2 },
        ],
      });

      const job = new JobManager(
        { connectWSEndpoint: 'ws://test' },
        {
          url: 'https://example.com',
          question: 'Test question',
          maxDepth: 2,
          maxRequests: 10,
          maxRetries: 3,
          timeoutMs: 30000,
        },
      );

      const item = {
        url: 'https://example.com',
        depth: 1,
        controller: new AbortController(),
      };

      const scrape = {
        url: 'https://example.com',
        status: 200,
        html: '<html><body>Test</body></html>',
      };

      await (job['queue'] as unknown as MockQueue).callbacks.onSuccess(item, scrape);

      expect(job['queue'].enqueue).toHaveBeenCalledWith('https://example.com/page1', {
        depth: 2,
        maxRetries: 3,
      });
      expect(job['queue'].enqueue).toHaveBeenCalledWith('https://example.com/page2', {
        depth: 2,
        maxRetries: 3,
      });
    });

    it('should not enqueue links beyond max depth', async () => {
      const { analyzeWithChunking } = await import('~/llm/ollamaClient');
      vi.mocked(analyzeWithChunking).mockResolvedValue({
        status: 'no_result',
        links: [{ url: 'https://example.com/page1', priority: 1 }],
      });

      const job = new JobManager(
        { connectWSEndpoint: 'ws://test' },
        {
          url: 'https://example.com',
          question: 'Test question',
          maxDepth: 1,
          maxRequests: 10,
          maxRetries: 3,
          timeoutMs: 30000,
        },
      );

      const item = {
        url: 'https://example.com',
        depth: 1,
        controller: new AbortController(),
      };

      const scrape = {
        url: 'https://example.com',
        status: 200,
        html: '<html><body>Test</body></html>',
      };

      const enqueueCalls = vi.mocked(job['queue'].enqueue).mock.calls.length;
      await (job['queue'] as unknown as MockQueue).callbacks.onSuccess(item, scrape);

      // Should not enqueue new links (only initial call from setup)
      expect(vi.mocked(job['queue'].enqueue).mock.calls.length).toBe(enqueueCalls);
    });

    it('should skip non-HTML responses', async () => {
      const { analyzeWithChunking } = await import('~/llm/ollamaClient');

      const job = new JobManager(
        { connectWSEndpoint: 'ws://test' },
        {
          url: 'https://example.com',
          question: 'Test question',
          maxDepth: 2,
          maxRequests: 10,
          maxRetries: 3,
          timeoutMs: 30000,
        },
      );

      const item = {
        url: 'https://example.com/file.pdf',
        depth: 1,
        controller: new AbortController(),
      };

      const scrape = {
        url: 'https://example.com/file.pdf',
        status: 200,
        contentType: 'application/pdf',
      };

      await (job['queue'] as unknown as MockQueue).callbacks.onSuccess(item, scrape);

      expect(analyzeWithChunking).not.toHaveBeenCalled();
    });

    it('should handle errors', () => {
      const job = new JobManager(
        { connectWSEndpoint: 'ws://test' },
        {
          url: 'https://example.com',
          question: 'Test question',
          maxDepth: 2,
          maxRequests: 10,
          maxRetries: 3,
          timeoutMs: 30000,
        },
      );

      const item = {
        url: 'https://example.com',
        depth: 1,
        controller: new AbortController(),
      };

      (job['queue'] as unknown as MockQueue).callbacks.onError(item, new Error('Test error'));

      const progress = job.toProgress();
      expect(progress.lastError).toBe('Test error');
    });

    it('should complete with error when drained without answer', () => {
      const job = new JobManager(
        { connectWSEndpoint: 'ws://test' },
        {
          url: 'https://example.com',
          question: 'Test question',
          maxDepth: 2,
          maxRequests: 10,
          maxRetries: 3,
          timeoutMs: 30000,
        },
      );

      (job['queue'] as unknown as MockQueue).callbacks.onDrain();

      expect(job.status).toBe('error');
      const progress = job.toProgress();
      expect(progress.lastError).toBe('answer_not_found');
    });

    it('should not change status on drain if already completed', () => {
      const job = new JobManager(
        { connectWSEndpoint: 'ws://test' },
        {
          url: 'https://example.com',
          question: 'Test question',
          maxDepth: 2,
          maxRequests: 10,
          maxRetries: 3,
          timeoutMs: 30000,
        },
      );

      job.status = 'completed';
      (job['queue'] as unknown as MockQueue).callbacks.onDrain();

      expect(job.status).toBe('completed');
    });

    it('should complete with status completed when answer exists on drain', () => {
      const job = new JobManager(
        { connectWSEndpoint: 'ws://test' },
        {
          url: 'https://example.com',
          question: 'Test question',
          maxDepth: 2,
          maxRequests: 10,
          maxRetries: 3,
          timeoutMs: 30000,
        },
      );

      job['answer'] = 'Found answer';
      (job['queue'] as unknown as MockQueue).callbacks.onDrain();

      expect(job.status).toBe('completed');
    });

    it('should handle error as string', () => {
      const job = new JobManager(
        { connectWSEndpoint: 'ws://test' },
        {
          url: 'https://example.com',
          question: 'Test question',
          maxDepth: 2,
          maxRequests: 10,
          maxRetries: 3,
          timeoutMs: 30000,
        },
      );

      const item = {
        url: 'https://example.com',
        depth: 1,
        controller: new AbortController(),
      };

      (job['queue'] as unknown as MockQueue).callbacks.onError(
        item,
        'string error' as unknown as Error,
      );

      const progress = job.toProgress();
      expect(progress.lastError).toBe('string error');
    });

    it('should handle lastError already set on drain', () => {
      const job = new JobManager(
        { connectWSEndpoint: 'ws://test' },
        {
          url: 'https://example.com',
          question: 'Test question',
          maxDepth: 2,
          maxRequests: 10,
          maxRetries: 3,
          timeoutMs: 30000,
        },
      );

      job['lastError'] = 'Existing error';
      (job['queue'] as unknown as MockQueue).callbacks.onDrain();

      expect(job.status).toBe('error');
      const progress = job.toProgress();
      expect(progress.lastError).toBe('Existing error');
    });

    it('should sort links by priority before enqueueing', async () => {
      const { analyzeWithChunking } = await import('~/llm/ollamaClient');
      vi.mocked(analyzeWithChunking).mockResolvedValue({
        status: 'no_result',
        links: [
          { url: 'https://example.com/low', priority: 3 },
          { url: 'https://example.com/high', priority: 1 },
          { url: 'https://example.com/medium', priority: 2 },
        ],
      });

      const job = new JobManager(
        { connectWSEndpoint: 'ws://test' },
        {
          url: 'https://example.com',
          question: 'Test question',
          maxDepth: 2,
          maxRequests: 10,
          maxRetries: 3,
          timeoutMs: 30000,
        },
      );

      const item = {
        url: 'https://example.com',
        depth: 1,
        controller: new AbortController(),
      };

      const scrape = {
        url: 'https://example.com',
        status: 200,
        html: '<html><body>Test</body></html>',
      };

      await (job['queue'] as unknown as MockQueue).callbacks.onSuccess(item, scrape);

      const enqueueCalls = vi.mocked(job['queue'].enqueue).mock.calls;
      // Should enqueue in priority order (1, 2, 3)
      expect(enqueueCalls[enqueueCalls.length - 3]?.[0]).toBe('https://example.com/high');
      expect(enqueueCalls[enqueueCalls.length - 2]?.[0]).toBe('https://example.com/medium');
      expect(enqueueCalls[enqueueCalls.length - 1]?.[0]).toBe('https://example.com/low');
    });

    it('should handle empty links array', async () => {
      const { analyzeWithChunking } = await import('~/llm/ollamaClient');
      vi.mocked(analyzeWithChunking).mockResolvedValue({
        status: 'no_result',
        links: [],
      });

      const job = new JobManager(
        { connectWSEndpoint: 'ws://test' },
        {
          url: 'https://example.com',
          question: 'Test question',
          maxDepth: 2,
          maxRequests: 10,
          maxRetries: 3,
          timeoutMs: 30000,
        },
      );

      const item = {
        url: 'https://example.com',
        depth: 1,
        controller: new AbortController(),
      };

      const scrape = {
        url: 'https://example.com',
        status: 200,
        html: '<html><body>Test</body></html>',
      };

      const initialCalls = vi.mocked(job['queue'].enqueue).mock.calls.length;
      await (job['queue'] as unknown as MockQueue).callbacks.onSuccess(item, scrape);

      // Should not enqueue any new links
      expect(vi.mocked(job['queue'].enqueue).mock.calls.length).toBe(initialCalls);
    });

    it('should cancel job', () => {
      const job = new JobManager(
        { connectWSEndpoint: 'ws://test' },
        {
          url: 'https://example.com',
          question: 'Test question',
          maxDepth: 2,
          maxRequests: 10,
          maxRetries: 3,
          timeoutMs: 30000,
        },
      );

      job.cancel();

      expect(job.status).toBe('canceled');
      expect(job['queue'].stop).toHaveBeenCalledWith('canceled');
    });

    it('should notify subscribers on status change', () => {
      const job = new JobManager(
        { connectWSEndpoint: 'ws://test' },
        {
          url: 'https://example.com',
          question: 'Test question',
          maxDepth: 2,
          maxRequests: 10,
          maxRetries: 3,
          timeoutMs: 30000,
        },
      );

      const subscriber = vi.fn();
      job.subscribe(subscriber);

      const item = {
        url: 'https://example.com',
        depth: 1,
        controller: new AbortController(),
      };

      (job['queue'] as unknown as MockQueue).callbacks.onStart(item);

      expect(subscriber).toHaveBeenCalled();
      const progress = subscriber.mock.calls[0]?.[0];
      expect(progress.status).toBe('running');
    });

    it('should unsubscribe', () => {
      const job = new JobManager(
        { connectWSEndpoint: 'ws://test' },
        {
          url: 'https://example.com',
          question: 'Test question',
          maxDepth: 2,
          maxRequests: 10,
          maxRetries: 3,
          timeoutMs: 30000,
        },
      );

      const subscriber = vi.fn();
      const unsubscribe = job.subscribe(subscriber);
      unsubscribe();

      const item = {
        url: 'https://example.com',
        depth: 1,
        controller: new AbortController(),
      };

      (job['queue'] as unknown as MockQueue).callbacks.onStart(item);

      expect(subscriber).not.toHaveBeenCalled();
    });

    it('should handle subscriber errors gracefully', () => {
      const job = new JobManager(
        { connectWSEndpoint: 'ws://test' },
        {
          url: 'https://example.com',
          question: 'Test question',
          maxDepth: 2,
          maxRequests: 10,
          maxRetries: 3,
          timeoutMs: 30000,
        },
      );

      const errorSubscriber = vi.fn(() => {
        throw new Error('Subscriber error');
      });
      job.subscribe(errorSubscriber);

      const item = {
        url: 'https://example.com',
        depth: 1,
        controller: new AbortController(),
      };

      expect(() => (job['queue'] as unknown as MockQueue).callbacks.onStart(item)).not.toThrow();
    });

    it('should return progress snapshot', () => {
      const job = new JobManager(
        { connectWSEndpoint: 'ws://test' },
        {
          url: 'https://example.com',
          question: 'Test question',
          maxDepth: 2,
          maxRequests: 10,
          maxRetries: 3,
          timeoutMs: 30000,
        },
      );

      const progress = job.toProgress();

      expect(progress).toMatchObject({
        id: expect.any(String),
        status: 'pending',
        processed: 0,
        totalLimit: 10,
        pending: 0,
      });
    });
  });

  describe('createJob', () => {
    it('should create and start job', () => {
      const job = createJob(
        { connectWSEndpoint: 'ws://test' },
        {
          url: 'https://example.com',
          question: 'Test question',
          maxDepth: 2,
          maxRequests: 10,
          maxRetries: 3,
          timeoutMs: 30000,
        },
      );

      expect(job).toBeInstanceOf(JobManager);
      expect(job['queue'].enqueue).toHaveBeenCalled();
    });

    it('should store job in registry', () => {
      const job = createJob(
        { connectWSEndpoint: 'ws://test' },
        {
          url: 'https://example.com',
          question: 'Test question',
          maxDepth: 2,
          maxRequests: 10,
          maxRetries: 3,
          timeoutMs: 30000,
        },
      );

      const retrieved = getJob(job.id);
      expect(retrieved).toBe(job);
    });
  });

  describe('getJob', () => {
    it('should return job by ID', () => {
      const job = createJob(
        { connectWSEndpoint: 'ws://test' },
        {
          url: 'https://example.com',
          question: 'Test question',
          maxDepth: 2,
          maxRequests: 10,
          maxRetries: 3,
          timeoutMs: 30000,
        },
      );

      const retrieved = getJob(job.id);
      expect(retrieved?.id).toBe(job.id);
    });

    it('should return undefined for unknown ID', () => {
      const retrieved = getJob('nonexistent-id');
      expect(retrieved).toBeUndefined();
    });
  });

  describe('cancelJob', () => {
    it('should cancel job by ID', () => {
      const job = createJob(
        { connectWSEndpoint: 'ws://test' },
        {
          url: 'https://example.com',
          question: 'Test question',
          maxDepth: 2,
          maxRequests: 10,
          maxRetries: 3,
          timeoutMs: 30000,
        },
      );

      cancelJob(job.id);

      expect(job.status).toBe('canceled');
    });

    it('should do nothing for unknown ID', () => {
      expect(() => cancelJob('nonexistent-id')).not.toThrow();
    });
  });
});
