/**
 * Shared error normalization for API responses.
 * Produces a consistent JSON shape and maps known errors to HTTP status codes.
 */
export type NormalizedError = {
  error: string;
  code: string;
  detail?: string;
  status: number;
};

/**
 * Normalize unknown errors into a consistent structure.
 */
export function normalizeError(err: unknown, fallbackStatus = 500): NormalizedError {
  const message =
    err instanceof Error ? err.message : typeof err === 'string' ? err : 'unknown_error';
  // Map known scraper/LLM/network errors
  if (message === 'ollama_error_404') {
    return {
      error: 'LLM Model Not Found',
      code: 'LLM_MODEL_NOT_FOUND',
      status: 404,
      detail: message,
    };
  }
  if (message === 'rate_limited_429') {
    return { error: 'Too Many Requests', code: 'RATE_LIMITED', status: 429, detail: message };
  }
  if (message === 'navigation_failed') {
    return { error: 'Navigation Failed', code: 'NAVIGATION_FAILED', status: 502, detail: message };
  }
  if (message === 'scrape_failed') {
    return { error: 'Scrape Failed', code: 'SCRAPE_FAILED', status: 502, detail: message };
  }
  if (message.startsWith('ollama_error_')) {
    const statusText = Number(message.split('_').pop()) || 503;
    return { error: 'LLM Unavailable', code: 'LLM_ERROR', status: statusText, detail: message };
  }
  if (message === 'ollama_invalid_json') {
    return { error: 'LLM Invalid JSON', code: 'LLM_INVALID_JSON', status: 502, detail: message };
  }
  if (message === 'ollama_schema_validation_failed') {
    return {
      error: 'LLM Schema Validation Failed',
      code: 'LLM_SCHEMA_ERROR',
      status: 502,
      detail: message,
    };
  }
  return {
    error: 'Internal Error',
    code: 'INTERNAL_ERROR',
    status: fallbackStatus,
    detail: String(message),
  };
}
