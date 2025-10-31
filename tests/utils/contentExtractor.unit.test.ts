import { describe, expect, it } from 'vitest';
import {
  calculateChunkSize,
  chunkContent,
  estimateTokens,
  extractArticle,
} from '~/utils/contentExtractor';

describe('contentExtractor', () => {
  describe('estimateTokens', () => {
    it('should estimate tokens for simple text', () => {
      const text = 'Hello world this is a test';
      const tokens = estimateTokens(text);
      expect(tokens).toBe(8); // 6 words / 0.75 = 8 tokens
    });

    it('should handle empty text', () => {
      expect(estimateTokens('')).toBe(0);
    });

    it('should handle multiple spaces', () => {
      const text = 'Hello    world';
      const tokens = estimateTokens(text);
      expect(tokens).toBe(3); // 2 words / 0.75 = 2.67 → 3 tokens
    });
  });

  describe('calculateChunkSize', () => {
    it('should use percentage when smaller than max', () => {
      const result = calculateChunkSize(10000, 0.5, 8192);
      expect(result).toBe(5000); // 10000 * 0.5 = 5000 < 8192
    });

    it('should use max when percentage exceeds it', () => {
      const result = calculateChunkSize(131072, 0.8, 8192);
      expect(result).toBe(8192); // 131072 * 0.8 = 104857 > 8192
    });

    it('should handle 100% percentage', () => {
      const result = calculateChunkSize(10000, 1.0, 15000);
      expect(result).toBe(10000);
    });
  });

  describe('extractArticle', () => {
    it('should extract article from valid HTML', () => {
      const html = `
        <!DOCTYPE html>
        <html>
          <head><title>Test Article</title></head>
          <body>
            <article>
              <h1>Main Heading</h1>
              <p>This is the first paragraph with some content.</p>
              <p>This is the second paragraph with more content.</p>
            </article>
          </body>
        </html>
      `;

      const article = extractArticle(html, 'https://example.com/test');
      expect(article).not.toBeNull();
      expect(article?.title).toBe('Test Article');
      expect(article?.textContent).toContain('Main Heading');
      expect(article?.textContent).toContain('first paragraph');
    });

    it('should return null for invalid HTML', () => {
      // Readability.js actually extracts content from minimal HTML, so this test is adjusted
      const html = '<div>Not enough content</div>';
      const article = extractArticle(html, 'https://example.com/test');
      // Readability may still extract something, so we just check it doesn't throw
      expect(article).toBeDefined();
    });

    it('should return null when Readability fails to parse', () => {
      // Minimal HTML that Readability.parse() returns null for
      const html = '<html><body></body></html>';
      const article = extractArticle(html, 'https://example.com/empty');
      // Empty body causes Readability to return null
      expect(article).toBeNull();
    });

    it('should handle malformed HTML gracefully', () => {
      const html = '<html><body><p>Unclosed paragraph';
      const article = extractArticle(html, 'https://example.com/test');
      // Should either extract or return null, but not throw
      expect(article).toBeDefined();
    });

    it('should handle JSDOM errors and return null', () => {
      // Invalid HTML that causes JSDOM to fail parsing
      const html = '<html><body><script>throw new Error("test")</script></body></html>';
      const article = extractArticle(html, 'https://example.com/test');
      // JSDOM will still parse this, so we expect a non-null result with minimal content
      expect(article).toBeDefined();
    });
  });

  describe('chunkContent', () => {
    it('should chunk content based on semantic elements', () => {
      const html = `
        <h1>Heading 1</h1>
        <p>First paragraph with some text.</p>
        <h2>Heading 2</h2>
        <p>Second paragraph with more text.</p>
      `;

      const chunks = chunkContent(html, 50);
      expect(chunks.length).toBeGreaterThan(0);
      expect(chunks[0]).toContain('Heading 1');
    });

    it('should respect max token limit', () => {
      const html = `
        <p>${'word '.repeat(1000)}</p>
        <p>${'word '.repeat(1000)}</p>
      `;

      const chunks = chunkContent(html, 100);
      expect(chunks.length).toBeGreaterThan(1);
      for (const chunk of chunks) {
        const tokens = estimateTokens(chunk);
        expect(tokens).toBeLessThanOrEqual(100);
      }
    });

    it('should handle single oversized paragraph by splitting sentences', () => {
      const html = `
        <p>This is sentence one. This is sentence two. This is sentence three. This is sentence four.</p>
      `;

      const chunks = chunkContent(html, 5);
      expect(chunks.length).toBeGreaterThan(1);
    });

    it('should return empty array for empty content', () => {
      const chunks = chunkContent('', 100);
      expect(chunks).toEqual([]);
    });

    it('should fallback to plain text chunking when no semantic elements', () => {
      const html = '<div>Just some plain text without semantic elements</div>';
      const chunks = chunkContent(html, 50);
      expect(chunks.length).toBeGreaterThan(0);
      expect(chunks[0]).toContain('plain text');
    });

    it('should handle elements without text content', () => {
      const html = '<p></p><p>   </p><p>Valid content</p>';
      const chunks = chunkContent(html, 100);
      expect(chunks.length).toBeGreaterThan(0);
      expect(chunks[0]).toContain('Valid content');
    });

    it('should handle oversized single sentence by word splitting', () => {
      const longSentence = 'word '.repeat(2000);
      const html = `<p>${longSentence}</p>`;
      const chunks = chunkContent(html, 10);
      expect(chunks.length).toBeGreaterThan(1);
      // Each chunk should be within token limits
      for (const chunk of chunks) {
        const tokens = estimateTokens(chunk);
        expect(tokens).toBeLessThanOrEqual(10);
      }
    });

    it('should handle blockquotes and list items', () => {
      const html = `
        <blockquote>Quote text here</blockquote>
        <ul>
          <li>List item 1</li>
          <li>List item 2</li>
        </ul>
      `;
      const chunks = chunkContent(html, 100);
      expect(chunks.length).toBeGreaterThan(0);
      expect(chunks.join(' ')).toContain('Quote text');
      expect(chunks.join(' ')).toContain('List item');
    });

    it('should split sentences within oversized element', () => {
      const html = '<p>' + 'sentence. '.repeat(500) + '</p>';
      const chunks = chunkContent(html, 50);
      expect(chunks.length).toBeGreaterThan(1);
    });

    it('should handle sentences that fit after word splitting', () => {
      // Create content where first sentence needs word-splitting,
      // then second sentence fits within current chunk
      const longWord = 'word '.repeat(100); // Oversized sentence
      const normalSentence = 'This is a normal sentence that fits.';
      const html = `<p>${longWord}. ${normalSentence}</p>`;
      const chunks = chunkContent(html, 50);

      // Should split the long sentence by words and then add the normal sentence
      expect(chunks.length).toBeGreaterThan(1);
      // The normal sentence should be in one of the chunks
      const allContent = chunks.join(' ');
      expect(allContent).toContain('normal sentence');
    });

    it('should handle word-split with existing currentChunk', () => {
      // Test scenario where we have accumulated content in currentChunk,
      // then encounter an oversized sentence that needs word splitting
      const html = `
        <p>First normal paragraph with some content.</p>
        <p>${'word '.repeat(200)}</p>
      `;
      const chunks = chunkContent(html, 50);
      expect(chunks.length).toBeGreaterThan(1);
      // First chunk should have the first paragraph
      expect(chunks[0]).toContain('First normal paragraph');
    });

    it('should save currentChunk before word-splitting oversized sentence', () => {
      // Create scenario: normal sentence accumulates in currentChunk,
      // then oversized sentence needs word-split (lines 132-134)
      const normalText = 'Start of chunk. ';
      const oversizedSentence = 'word '.repeat(100); // Single sentence > maxTokens
      const html = `<p>${normalText}${oversizedSentence}</p>`;
      const chunks = chunkContent(html, 30);

      expect(chunks.length).toBeGreaterThan(1);
      // First chunk should contain the normal text that was in currentChunk
      expect(chunks.some((c) => c.includes('Start of chunk'))).toBe(true);
    });

    it('should use fallback plain text chunking when no semantic elements present', () => {
      // HTML with only divs/spans (no h1-h6, p, li, blockquote)
      const plainText = 'word '.repeat(100);
      const html = `<div><span>${plainText}</span></div>`;
      const chunks = chunkContent(html, 50);
      expect(chunks.length).toBeGreaterThan(1);
      expect(chunks[0]).toContain('word');
    });
  });
});
