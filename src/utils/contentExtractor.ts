import { Readability } from '@mozilla/readability';
import { JSDOM } from 'jsdom';
import { logger } from '~/utils/logger';

/**
 * Article extracted from HTML using Readability
 */
export type ExtractedArticle = {
  title: string | null;
  byline: string | null;
  content: string | null;
  textContent: string | null;
  length: number;
  excerpt: string | null;
  siteName: string | null;
};

/**
 * Extract readable article content from HTML using Mozilla's Readability.
 *
 * @param html - Raw HTML string
 * @param url - URL of the page (for relative link resolution)
 * @returns Extracted article or null if extraction fails
 *
 * @example
 * ```typescript
 * const article = extractArticle(html, 'https://example.com/page');
 * if (article) {
 *   console.log(article.title, article.textContent);
 * }
 * ```
 */
export function extractArticle(html: string, url: string): ExtractedArticle | null {
  try {
    const dom = new JSDOM(html, { url });
    const reader = new Readability(dom.window.document);
    const article = reader.parse();

    if (!article) {
      logger.warn({ url }, 'Readability failed to extract article');
      return null;
    }

    return {
      title: article.title ?? null,
      byline: article.byline ?? null,
      content: article.content ?? null,
      textContent: article.textContent ?? null,
      length: article.length ?? 0,
      excerpt: article.excerpt ?? null,
      siteName: article.siteName ?? null,
    };
  } catch (err) {
    logger.error({ err, url }, 'Failed to extract article with Readability');
    return null;
  }
}

/**
 * Estimate token count from text using 0.75 words per token ratio.
 *
 * @param text - Text to estimate tokens for
 * @returns Estimated token count
 *
 * @remarks
 * Uses a simple heuristic of 1 token ≈ 0.75 words for English text.
 * For more accurate counts, consider using a tokenizer library.
 */
export function estimateTokens(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  const words = trimmed.split(/\s+/).length;
  return Math.ceil(words / 0.75);
}

/**
 * Chunk content based on document structure (paragraphs, headings).
 *
 * @param content - HTML content from Readability
 * @param maxTokens - Maximum tokens per chunk
 * @returns Array of text chunks preserving semantic boundaries
 *
 * @example
 * ```typescript
 * const chunks = chunkContent(article.content, 4096);
 * for (const chunk of chunks) {
 *   await sendToLLM(chunk);
 * }
 * ```
 */
export function chunkContent(content: string, maxTokens: number): string[] {
  const dom = new JSDOM(content);
  const doc = dom.window.document;

  // Extract semantic blocks (headings, paragraphs, list items)
  const elements = doc.querySelectorAll('h1, h2, h3, h4, h5, h6, p, li, blockquote');

  const chunks: string[] = [];
  let currentChunk = '';
  let currentTokens = 0;

  for (const el of elements) {
    const text = el.textContent?.trim();
    if (!text) continue;

    const tokens = estimateTokens(text);

    // If adding this element exceeds max, save current chunk and start new one
    if (currentTokens + tokens > maxTokens && currentChunk) {
      chunks.push(currentChunk.trim());
      currentChunk = '';
      currentTokens = 0;
    }

    // If a single element exceeds max, split it by sentences
    if (tokens > maxTokens) {
      const sentences = text.split(/(?<=[.!?])\s+/);
      for (const sentence of sentences) {
        const sentenceTokens = estimateTokens(sentence);
        if (currentTokens + sentenceTokens > maxTokens && currentChunk) {
          chunks.push(currentChunk.trim());
          currentChunk = '';
          currentTokens = 0;
        }
        // If single sentence exceeds max, split by words
        if (sentenceTokens > maxTokens) {
          const words = sentence.split(/\s+/);
          const wordsPerChunk = Math.floor(maxTokens * 0.75);
          for (let i = 0; i < words.length; i += wordsPerChunk) {
            const wordChunk = words.slice(i, i + wordsPerChunk).join(' ');
            if (currentChunk) {
              chunks.push(currentChunk.trim());
              currentChunk = '';
              currentTokens = 0;
            }
            chunks.push(wordChunk);
          }
        } else {
          currentChunk += sentence + ' ';
          currentTokens += sentenceTokens;
        }
      }
    } else {
      currentChunk += text + '\n\n';
      currentTokens += tokens;
    }
  }

  // Add final chunk
  if (currentChunk.trim()) {
    chunks.push(currentChunk.trim());
  }

  // If no semantic elements found, fallback to simple text chunking
  if (chunks.length === 0 && content) {
    const plainText = doc.body.textContent?.trim() || '';
    if (plainText) {
      const words = plainText.split(/\s+/);
      const wordsPerChunk = Math.floor(maxTokens * 0.75);
      for (let i = 0; i < words.length; i += wordsPerChunk) {
        chunks.push(words.slice(i, i + wordsPerChunk).join(' '));
      }
    }
  }

  // Log chunk details with token estimates
  const chunkTokenEstimates = chunks.map((c) => estimateTokens(c));
  const totalEstimatedTokens = chunkTokenEstimates.reduce((sum, tokens) => sum + tokens, 0);
  const wasActuallySplit = chunks.length > 1;

  logger.debug(
    {
      chunkCount: chunks.length,
      maxTokensPerChunk: maxTokens,
      totalEstimatedTokens,
      chunkTokenEstimates,
      wasActuallySplit,
    },
    wasActuallySplit ? 'Content split into multiple chunks' : 'Content fits in single chunk',
  );

  return chunks;
}

/**
 * Calculate effective chunk size based on context window and configuration.
 *
 * @param contextLength - LLM context window size in tokens
 * @param percentage - Chunk size as percentage of context window (0.1-1.0)
 * @param maxChunkSize - Hard cap on chunk size
 * @returns Effective chunk size in tokens
 *
 * @example
 * ```typescript
 * const chunkSize = calculateChunkSize(131072, 0.8, 8192);
 * // Returns 8192 (min of 104857 and 8192)
 * ```
 */
export function calculateChunkSize(
  contextLength: number,
  percentage: number,
  maxChunkSize: number,
): number {
  const percentageSize = Math.floor(contextLength * percentage);
  return Math.min(percentageSize, maxChunkSize);
}
