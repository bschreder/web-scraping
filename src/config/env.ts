import { z } from 'zod';

const EnvSchema = z.object({
  NODE_ENV: z.string().optional(),
  OLLAMA_BASE_URL: z.string().url().default('http://localhost:11434'),
  OLLAMA_MODEL: z.string().default('llama3.1'),
  OLLAMA_CONTEXT_LENGTH: z.coerce.number().int().positive().default(131072),
  CHUNK_SIZE_PERCENTAGE: z.coerce.number().min(0.1).max(1.0).default(0.8),
  MAX_CHUNK_SIZE: z.coerce.number().int().positive().default(8192),
  PLAYWRIGHT_WS: z.string().url(),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
});

const parsed = EnvSchema.safeParse(process.env);
if (!parsed.success) {
  // Aggregate issues for helpful error reporting
  const msg = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
  throw new Error(`Env validation failed: ${msg}`);
}

export const env = parsed.data;
