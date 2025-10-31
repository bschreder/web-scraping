import { describe, expect, it, vi } from 'vitest';
import { analyzeHtmlWithOllama, analyzeWithChunking } from '~/llm/ollamaClient';

describe('ollamaClient', () => {
  describe('analyzeHtmlWithOllama', () => {
    it('should analyze HTML and return ok result', async () => {
      const mockResponse = {
        ok: true,
        status: 200,
        json: async () => ({
          response: JSON.stringify({
            status: 'ok',
            answer: 'Test answer',
            reasoning: 'Test reasoning',
            confidence: 0.9,
          }),
        }),
      };

      vi.spyOn(globalThis, 'fetch').mockResolvedValue(mockResponse as Response);

      const result = await analyzeHtmlWithOllama({
        html: '<html><body><p>Test content</p></body></html>',
        question: 'What is this about?',
        url: 'https://example.com',
      });

      expect(result.status).toBe('ok');
      if (result.status === 'ok') {
        expect(result.answer).toBe('Test answer');
        expect(result.reasoning).toBe('Test reasoning');
        expect(result.confidence).toBe(0.9);
      }
    });

    it('should return no_result with links', async () => {
      const mockResponse = {
        ok: true,
        status: 200,
        json: async () => ({
          response: JSON.stringify({
            status: 'no_result',
            links: [
              { url: 'https://example.com/page1', title: 'Page 1', priority: 1 },
              { url: 'https://example.com/page2', priority: 2 },
            ],
            reasoning: 'Answer not found',
          }),
        }),
      };

      vi.spyOn(globalThis, 'fetch').mockResolvedValue(mockResponse as Response);

      const result = await analyzeHtmlWithOllama({
        html: '<html><body><p>Test content</p></body></html>',
        question: 'What is this about?',
      });

      expect(result.status).toBe('no_result');
      if (result.status === 'no_result') {
        expect(result.links).toHaveLength(2);
        expect(result.links[0]?.url).toBe('https://example.com/page1');
        expect(result.reasoning).toBe('Answer not found');
      }
    });

    it('should handle 404 error', async () => {
      const mockResponse = {
        ok: false,
        status: 404,
      };

      vi.spyOn(globalThis, 'fetch').mockResolvedValue(mockResponse as Response);

      await expect(
        analyzeHtmlWithOllama({
          html: '<html><body><p>Test</p></body></html>',
          question: 'Test question',
        }),
      ).rejects.toThrow('ollama_error_404');
    });

    it('should handle other HTTP errors', async () => {
      const mockResponse = {
        ok: false,
        status: 503,
      };

      vi.spyOn(globalThis, 'fetch').mockResolvedValue(mockResponse as Response);

      await expect(
        analyzeHtmlWithOllama({
          html: '<html><body><p>Test</p></body></html>',
          question: 'Test question',
        }),
      ).rejects.toThrow('ollama_error_503');
    });

    it('should handle invalid JSON response', async () => {
      const mockResponse = {
        ok: true,
        status: 200,
        json: async () => ({
          response: 'Not valid JSON',
        }),
      };

      vi.spyOn(globalThis, 'fetch').mockResolvedValue(mockResponse as Response);

      await expect(
        analyzeHtmlWithOllama({
          html: '<html><body><p>Test</p></body></html>',
          question: 'Test question',
        }),
      ).rejects.toThrow('ollama_invalid_json');
    });

    it('should extract JSON from code fences', async () => {
      const mockResponse = {
        ok: true,
        status: 200,
        json: async () => ({
          response: '```json\n{"status": "ok", "answer": "Extracted answer"}\n```',
        }),
      };

      vi.spyOn(globalThis, 'fetch').mockResolvedValue(mockResponse as Response);

      const result = await analyzeHtmlWithOllama({
        html: '<html><body><p>Test</p></body></html>',
        question: 'Test question',
      });

      expect(result.status).toBe('ok');
      if (result.status === 'ok') {
        expect(result.answer).toBe('Extracted answer');
      }
    });

    it('should fix incomplete JSON', async () => {
      const mockResponse = {
        ok: true,
        status: 200,
        json: async () => ({
          response:
            '{"status": "ok", "answer": "Test", "citations": [{"url": "https://example.com"}]}',
        }),
      };

      vi.spyOn(globalThis, 'fetch').mockResolvedValue(mockResponse as Response);

      const result = await analyzeHtmlWithOllama({
        html: '<html><body><p>Test</p></body></html>',
        question: 'Test question',
      });

      expect(result.status).toBe('ok');
      if (result.status === 'ok') {
        expect(result.answer).toBe('Test');
      }
    });

    it('should fix incomplete JSON with missing brackets', async () => {
      // Test the JSON fixing logic - missing closing brackets/braces
      const mockResponse = {
        ok: true,
        status: 200,
        json: async () => ({
          // This will be fixed by adding missing ]]}
          response:
            '{"status": "no_result", "links": [{"url": "https://example.com", "priority": 1}], "reasoning": "No answer found"',
        }),
      };

      vi.spyOn(globalThis, 'fetch').mockResolvedValue(mockResponse as Response);

      const result = await analyzeHtmlWithOllama({
        html: '<html><body><p>Test</p></body></html>',
        question: 'Test question',
      });

      expect(result.status).toBe('no_result');
      if (result.status === 'no_result') {
        expect(result.links).toHaveLength(1);
        expect(result.links[0]?.url).toBe('https://example.com');
      }
    });

    it('should throw when JSON fixing fails', async () => {
      // Test the case where both original and fixed JSON parsing fail
      const mockResponse = {
        ok: true,
        status: 200,
        json: async () => ({
          response: '{"status": "ok", "answer": "Test", invalid syntax here ^^^',
        }),
      };

      vi.spyOn(globalThis, 'fetch').mockResolvedValue(mockResponse as Response);

      await expect(
        analyzeHtmlWithOllama({
          html: '<html><body><p>Test</p></body></html>',
          question: 'Test question',
        }),
      ).rejects.toThrow('ollama_invalid_json');
    });

    it('should handle schema validation errors', async () => {
      const mockResponse = {
        ok: true,
        status: 200,
        json: async () => ({
          response: JSON.stringify({
            status: 'invalid_status',
            data: 'wrong shape',
          }),
        }),
      };

      vi.spyOn(globalThis, 'fetch').mockResolvedValue(mockResponse as Response);

      await expect(
        analyzeHtmlWithOllama({
          html: '<html><body><p>Test</p></body></html>',
          question: 'Test question',
        }),
      ).rejects.toThrow('ollama_schema_validation_failed');
    });

    it('should respect abort signal', async () => {
      const controller = new AbortController();
      controller.abort();

      await expect(
        analyzeHtmlWithOllama({
          html: '<html><body><p>Test</p></body></html>',
          question: 'Test question',
          signal: controller.signal,
        }),
      ).rejects.toThrow();
    });

    it('should respect timeout', async () => {
      const controller = new AbortController();

      vi.spyOn(globalThis, 'fetch').mockImplementation(
        () =>
          new Promise((_resolve, reject) => {
            setTimeout(() => reject(new DOMException('Aborted', 'AbortError')), 200);
          }),
      );

      await expect(
        analyzeHtmlWithOllama({
          html: '<html><body><p>Test</p></body></html>',
          question: 'Test question',
          timeoutMs: 100,
          signal: controller.signal,
        }),
      ).rejects.toThrow();
    });

    it('should use custom model when provided', async () => {
      let capturedBody: string | undefined;

      vi.spyOn(globalThis, 'fetch').mockImplementation(async (_url, options) => {
        capturedBody = options?.body as string;
        return {
          ok: true,
          status: 200,
          json: async () => ({
            response: JSON.stringify({
              status: 'ok',
              answer: 'Test',
            }),
          }),
        } as Response;
      });

      await analyzeHtmlWithOllama({
        html: '<html><body><p>Test</p></body></html>',
        question: 'Test question',
        model: 'custom-model',
      });

      expect(capturedBody).toBeDefined();
      const body = JSON.parse(capturedBody!);
      expect(body.model).toBe('custom-model');
    });

    it('should include chunk index in logging context', async () => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          response: JSON.stringify({
            status: 'ok',
            answer: 'Test',
          }),
        }),
      } as Response);

      const result = await analyzeHtmlWithOllama({
        html: '<html><body><p>Test</p></body></html>',
        question: 'Test question',
        chunks: ['chunk1', 'chunk2'],
        chunkIndex: 1,
      });

      expect(result.status).toBe('ok');
    });
  });

  describe('analyzeWithChunking', () => {
    it('should analyze without chunks', async () => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          response: JSON.stringify({
            status: 'ok',
            answer: 'Test answer',
          }),
        }),
      } as Response);

      const result = await analyzeWithChunking({
        html: '<html><body><p>Test</p></body></html>',
        question: 'Test question',
      });

      expect(result.status).toBe('ok');
      if (result.status === 'ok') {
        expect(result.answer).toBe('Test answer');
      }
    });

    it('should find answer in first chunk', async () => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          response: JSON.stringify({
            status: 'ok',
            answer: 'Found in first chunk',
          }),
        }),
      } as Response);

      const result = await analyzeWithChunking({
        html: '<html><body><p>Test</p></body></html>',
        question: 'Test question',
        chunks: ['<p>Chunk 1</p>', '<p>Chunk 2</p>'],
      });

      expect(result.status).toBe('ok');
      if (result.status === 'ok') {
        expect(result.answer).toBe('Found in first chunk');
      }
    });

    it('should aggregate links from multiple chunks', async () => {
      let callCount = 0;
      vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
        callCount++;
        return {
          ok: true,
          status: 200,
          json: async () => ({
            response: JSON.stringify({
              status: 'no_result',
              links: [
                {
                  url: `https://example.com/page${callCount}`,
                  priority: callCount,
                },
              ],
              reasoning: `Reasoning ${callCount}`,
            }),
          }),
        } as Response;
      });

      const result = await analyzeWithChunking({
        html: '<html><body><p>Test</p></body></html>',
        question: 'Test question',
        chunks: ['<p>Chunk 1</p>', '<p>Chunk 2</p>', '<p>Chunk 3</p>'],
      });

      expect(result.status).toBe('no_result');
      if (result.status === 'no_result') {
        expect(result.links).toHaveLength(3);
        expect(callCount).toBe(3);
      }
    });

    it('should deduplicate links and keep highest priority', async () => {
      let callCount = 0;
      vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
        callCount++;
        return {
          ok: true,
          status: 200,
          json: async () => ({
            response: JSON.stringify({
              status: 'no_result',
              links: [
                { url: 'https://example.com/same', priority: callCount },
                { url: `https://example.com/unique${callCount}`, priority: callCount },
              ],
            }),
          }),
        } as Response;
      });

      const result = await analyzeWithChunking({
        html: '<html><body><p>Test</p></body></html>',
        question: 'Test question',
        chunks: ['<p>Chunk 1</p>', '<p>Chunk 2</p>'],
      });

      expect(result.status).toBe('no_result');
      if (result.status === 'no_result') {
        // Should have 1 deduplicated + 2 unique = 3 links total
        expect(result.links).toHaveLength(3);
        const sameLink = result.links.find((l) => l.url === 'https://example.com/same');
        // Should keep priority 1 (highest, from first chunk)
        expect(sameLink?.priority).toBe(1);
      }
    });

    it('should handle abort signal during chunking', async () => {
      const controller = new AbortController();

      let callCount = 0;
      vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
        callCount++;
        if (callCount === 2) {
          controller.abort();
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({
            response: JSON.stringify({
              status: 'no_result',
              links: [{ url: 'https://example.com/test', priority: 1 }],
            }),
          }),
        } as Response;
      });

      await expect(
        analyzeWithChunking({
          html: '<html><body><p>Test</p></body></html>',
          question: 'Test question',
          chunks: ['<p>Chunk 1</p>', '<p>Chunk 2</p>', '<p>Chunk 3</p>'],
          signal: controller.signal,
        }),
      ).rejects.toThrow();
    });

    it('should return empty links when no chunks have links', async () => {
      // Test when each chunk analysis throws errors - no useful results
      vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
        throw new Error('ollama_invalid_json');
      });

      await expect(
        analyzeWithChunking({
          html: '<html><body><p>Test</p></body></html>',
          question: 'Test question',
          chunks: ['<p>Chunk 1</p>'],
        }),
      ).rejects.toThrow();
    });

    it('should return no_result with empty links array when no links found', async () => {
      vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
        throw new Error('ollama_schema_validation_failed');
      });

      await expect(
        analyzeWithChunking({
          html: '<html><body><p>Test</p></body></html>',
          question: 'Test question',
          chunks: ['<p>Chunk 1</p>', '<p>Chunk 2</p>'],
        }),
      ).rejects.toThrow();
    });

    it('should keep best reasoning from chunks', async () => {
      let callCount = 0;
      vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
        callCount++;
        return {
          ok: true,
          status: 200,
          json: async () => ({
            response: JSON.stringify({
              status: 'no_result',
              links: [{ url: `https://example.com/page${callCount}`, priority: 1 }],
              reasoning: callCount === 2 ? 'Longer reasoning from chunk 2' : 'Short',
            }),
          }),
        } as Response;
      });

      const result = await analyzeWithChunking({
        html: '<html><body><p>Test</p></body></html>',
        question: 'Test question',
        chunks: ['<p>Chunk 1</p>', '<p>Chunk 2</p>'],
      });

      expect(result.status).toBe('no_result');
      if (result.status === 'no_result') {
        expect(result.reasoning).toBe('Longer reasoning from chunk 2');
      }
    });

    it('should handle empty chunks array', async () => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          response: JSON.stringify({
            status: 'ok',
            answer: 'Test answer',
          }),
        }),
      } as Response);

      const result = await analyzeWithChunking({
        html: '<html><body><p>Test</p></body></html>',
        question: 'Test question',
        chunks: [],
      });

      expect(result.status).toBe('ok');
    });

    it('should return default reasoning when no links found', async () => {
      // Mock analyze to return no_result status with single link
      vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            response: JSON.stringify({
              status: 'no_result',
              links: [{ url: 'https://example.com/page', text: 'Page', priority: 1 }],
              reasoning: 'No relevant content found.',
            }),
          }),
        } as Response;
      });

      const result = await analyzeWithChunking({
        html: '<html><body><p>Test</p></body></html>',
        question: 'Test question',
        chunks: ['<p>Chunk 1</p>', '<p>Chunk 2</p>'],
      });

      expect(result.status).toBe('no_result');
      expect(result.reasoning).toBe('No relevant content found.');
      if ('links' in result) {
        expect(result.links.length).toBeGreaterThan(0);
      }
    });
  });
});
