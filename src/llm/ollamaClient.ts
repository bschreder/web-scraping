import { z } from 'zod';
import { env } from '~/config/env';
import { estimateTokens } from '~/utils/contentExtractor';
import { logger } from '~/utils/logger';

const LinkSchema = z.object({
  url: z.string().url(),
  title: z.string().optional(),
  priority: z.number().int().min(1), // 1 = highest
});

const OkResultSchema = z.object({
  status: z.literal('ok'),
  answer: z.string(),
  reasoning: z.string().optional(),
  confidence: z.number().min(0).max(1).optional(),
  citations: z.array(z.object({ url: z.string().url(), text: z.string().optional() })).optional(),
});

const NoResultSchema = z.object({
  status: z.literal('no_result'),
  links: z.array(LinkSchema).min(1),
  reasoning: z.string().optional(),
});

export const AnalyzeResultSchema = z.discriminatedUnion('status', [OkResultSchema, NoResultSchema]);
export type AnalyzeResult = z.infer<typeof AnalyzeResultSchema>;

export type AnalyzeInput = {
  html: string;
  question: string;
  url?: string;
  linkDepth?: number;
  systemPrompt?: string;
  timeoutMs?: number;
  model?: string;
  signal?: AbortSignal;
  chunks?: string[];
  chunkIndex?: number;
};

function buildSystemPrompt(extra?: string) {
  const base = `You analyze raw HTML to help answer a user's question.
Output contract:
- If the answer IS present on the page: return exactly this JSON shape:
  { "status": "ok", "answer": string, "reasoning"?: string, "confidence"?: number, "citations"?: Array<{"url": string, "text"?: string}> }
- If the answer is NOT present: return exactly this JSON shape:
  { "status": "no_result", "links": Array<{"url": string, "title"?: string, "priority": number}>, "reasoning"?: string }

Link rules for no_result:
- Exclude links from header, footer, nav; ads/sponsored/tracking; privacy/terms/settings/sitemap
- Exclude non-HTML targets (pdf, image, video) and schemes: mailto:, tel:, javascript:
- Exclude hash-only anchors, empty or duplicate links
- Return absolute HTTP(S) URLs only; de-duplicate
- priority is an integer where 1 = highest relevance to the question

General requirements:
- Answer concisely when status = ok; include citations when helpful
- STRICT JSON only, no code fences or commentary. The root object must match the schema exactly.`;
  return extra ? `${base}\n\nAdditional instructions:\n${extra}` : base;
}

function buildPrompt(input: AnalyzeInput) {
  const parts = [
    `Question: ${input.question}`,
    input.url ? `URL: ${input.url}` : undefined,
    input.linkDepth !== undefined ? `Link depth: ${input.linkDepth}` : undefined,
    input.chunks && input.chunkIndex !== undefined
      ? `Content chunk: ${input.chunkIndex + 1} of ${input.chunks.length}`
      : undefined,
    '',
    'HTML:',
    input.html,
  ].filter(Boolean);
  return parts.join('\n');
}

/**
 * Calculate safe num_predict value based on context window and input size.
 *
 * @param contextWindow - LLM context window size in tokens
 * @param inputTokens - Estimated input tokens (prompt + HTML)
 * @returns Safe maximum output tokens
 *
 * @remarks
 * Reserves tokens for: system prompt (300), user prompt overhead (100), safety margin (500)
 * Caps output at 4096 tokens (more than enough for structured JSON responses)
 */
function calculateNumPredict(contextWindow: number, inputTokens: number): number {
  const SYSTEM_PROMPT_TOKENS = 300;
  const USER_PROMPT_OVERHEAD = 100;
  const SAFETY_MARGIN = 500;
  const MAX_OUTPUT_TOKENS = 8192; // Cap at reasonable max for JSON responses with citations

  const availableTokens =
    contextWindow - inputTokens - SYSTEM_PROMPT_TOKENS - USER_PROMPT_OVERHEAD - SAFETY_MARGIN;

  return Math.min(Math.max(availableTokens, 1024), MAX_OUTPUT_TOKENS);
}

/**
 * Analyze raw HTML with an Ollama LLM. Returns either an answer (status=ok)
 * or prioritized links to follow (status=no_result). Respects AbortSignal.
 */
export async function analyzeHtmlWithOllama(input: AnalyzeInput): Promise<AnalyzeResult> {
  const controller = new AbortController();
  const onExternalAbort = () => controller.abort();
  if (input.signal) {
    if (input.signal.aborted) controller.abort();
    else input.signal.addEventListener('abort', onExternalAbort, { once: true });
  }
  const timeout = setTimeout(() => controller.abort(), input.timeoutMs ?? 240_000);
  try {
    const baseUrl = process.env.OLLAMA_BASE_URL ?? 'http://localhost:11434';
    const model = input.model ?? process.env.OLLAMA_MODEL ?? 'llama3.1';

    // Calculate safe num_predict based on input size and context window
    const inputTokens = estimateTokens(input.html);
    const numPredict = calculateNumPredict(env.OLLAMA_CONTEXT_LENGTH, inputTokens);

    logger.debug(
      {
        url: input.url,
        chunkIndex: input.chunkIndex,
        inputTokens,
        numPredict,
        contextWindow: env.OLLAMA_CONTEXT_LENGTH,
      },
      'LLM request parameters',
    );

    const body = {
      model,
      prompt: buildPrompt(input),
      stream: false,
      options: {
        temperature: 0.2,
        num_predict: numPredict,
      },
      // In newer Ollama versions, `format: "json"` encourages JSON output
      format: 'json',
      system: buildSystemPrompt(input.systemPrompt),
    };
    const res = await fetch(`${baseUrl}/api/generate`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!res.ok) {
      if (res.status === 404) {
        // Provide a more actionable error when the model isn't found
        throw new Error('ollama_error_404');
      }
      throw new Error(`ollama_error_${res.status}`);
    }
    const data = (await res.json()) as { response?: string };
    const text = data.response?.trim() ?? '';

    // Log raw response for debugging truncation issues
    logger.debug(
      {
        url: input.url,
        chunkIndex: input.chunkIndex,
        responseLength: text.length,
        responsePreview: text.substring(0, 200),
      },
      'LLM raw response',
    );

    // Try parse JSON directly
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch (parseErr) {
      // If model wrapped JSON in code fences or added prose, extract JSON substring
      const match = text.match(/\{[\s\S]*\}/);
      if (!match) {
        logger.error(
          {
            url: input.url,
            chunkIndex: input.chunkIndex,
            responseLength: text.length,
            response: text,
            parseError: parseErr instanceof Error ? parseErr.message : String(parseErr),
          },
          'Failed to parse LLM response as JSON',
        );
        throw new Error('ollama_invalid_json');
      }
      try {
        parsed = JSON.parse(match[0]);
      } catch (matchErr) {
        // Try to fix incomplete JSON by closing open arrays/objects
        let fixedJson = match[0];
        const openBraces = (fixedJson.match(/\{/g) || []).length;
        const closeBraces = (fixedJson.match(/\}/g) || []).length;
        const openBrackets = (fixedJson.match(/\[/g) || []).length;
        const closeBrackets = (fixedJson.match(/\]/g) || []).length;

        // Add missing closing brackets/braces
        for (let i = 0; i < openBrackets - closeBrackets; i++) {
          fixedJson += ']';
        }
        for (let i = 0; i < openBraces - closeBraces; i++) {
          fixedJson += '}';
        }

        try {
          parsed = JSON.parse(fixedJson);
          logger.warn(
            {
              url: input.url,
              chunkIndex: input.chunkIndex,
              original: match[0],
              fixed: fixedJson,
            },
            'Fixed incomplete JSON from LLM response',
          );
        } catch (fixErr) {
          logger.error(
            {
              url: input.url,
              chunkIndex: input.chunkIndex,
              extractedJson: match[0],
              fixedJson,
              matchError: matchErr instanceof Error ? matchErr.message : String(matchErr),
              fixError: fixErr instanceof Error ? fixErr.message : String(fixErr),
            },
            'Failed to parse extracted JSON from LLM response',
          );
          throw new Error('ollama_invalid_json');
        }
      }
    }
    const checked = AnalyzeResultSchema.safeParse(parsed);
    if (!checked.success) {
      logger.error(
        {
          url: input.url,
          chunkIndex: input.chunkIndex,
          validationErrors: checked.error.issues,
          parsed,
        },
        'LLM response failed schema validation',
      );
      throw new Error('ollama_schema_validation_failed');
    }
    return checked.data;
  } finally {
    clearTimeout(timeout);
    if (input.signal) input.signal.removeEventListener('abort', onExternalAbort);
  }
}

/**
 * Analyze content with chunking support. Processes chunks sequentially until
 * an answer is found or all chunks are processed.
 *
 * @param input - Analysis input with optional chunks array
 * @returns Analysis result (answer or aggregated links)
 *
 * @remarks
 * If chunks are provided, processes them sequentially and:
 * - Returns immediately if any chunk contains the answer (status=ok)
 * - Aggregates and deduplicates links from all chunks if no answer found
 * - Merges link priorities (keeps highest priority for duplicates)
 */
export async function analyzeWithChunking(input: AnalyzeInput): Promise<AnalyzeResult> {
  // If no chunks provided, fall back to single analysis
  if (!input.chunks || input.chunks.length === 0) {
    logger.info({ url: input.url }, 'No chunks provided, using full HTML');
    return analyzeHtmlWithOllama(input);
  }

  logger.info(
    {
      url: input.url,
      chunkCount: input.chunks.length,
      chunkSizes: input.chunks.map((c) => c.length),
      question: input.question.substring(0, 100),
    },
    'Analyzing content with chunking',
  );

  const allLinks: Array<{ url: string; title?: string; priority: number }> = [];
  let bestReasoning: string | undefined;

  for (let i = 0; i < input.chunks.length; i++) {
    if (input.signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }

    logger.debug(
      {
        chunkIndex: i + 1,
        totalChunks: input.chunks.length,
        url: input.url,
      },
      'Processing chunk',
    );

    const result = await analyzeHtmlWithOllama({
      ...input,
      html: input.chunks[i] ?? '',
      chunkIndex: i,
    });

    // If we found an answer, return immediately
    if (result.status === 'ok') {
      logger.info(
        {
          chunkIndex: i + 1,
          totalChunks: input.chunks.length,
          url: input.url,
        },
        'Answer found in chunk',
      );
      return result;
    }

    // Accumulate links from this chunk
    if (result.status === 'no_result') {
      allLinks.push(...result.links);
      if (result.reasoning && (!bestReasoning || result.reasoning.length > bestReasoning.length)) {
        bestReasoning = result.reasoning;
      }
    }
  }

  // No answer found in any chunk - aggregate links
  if (allLinks.length === 0) {
    logger.warn({ url: input.url }, 'No links found in any chunk');
    return {
      status: 'no_result',
      links: [],
      reasoning: bestReasoning ?? 'No relevant links found in content',
    };
  }

  // Deduplicate links and merge priorities (keep highest)
  const linkMap = new Map<string, { url: string; title?: string; priority: number }>();
  for (const link of allLinks) {
    const existing = linkMap.get(link.url);
    if (!existing || link.priority < existing.priority) {
      // Lower priority number = higher priority
      linkMap.set(link.url, link);
    }
  }

  const dedupedLinks = Array.from(linkMap.values()).sort((a, b) => a.priority - b.priority);

  logger.info(
    {
      url: input.url,
      totalLinks: allLinks.length,
      uniqueLinks: dedupedLinks.length,
    },
    'Aggregated links from all chunks',
  );

  return {
    status: 'no_result',
    links: dedupedLinks,
    reasoning: bestReasoning,
  };
}
