import { describe, expect, it } from 'vitest';
import { normalizeError } from '~/utils/errors';

describe('errors', () => {
  describe('normalizeError', () => {
    it('should normalize Error instances', () => {
      const err = new Error('test error');
      const normalized = normalizeError(err);
      expect(normalized).toEqual({
        error: 'Internal Error',
        code: 'INTERNAL_ERROR',
        status: 500,
        detail: 'test error',
      });
    });

    it('should normalize string errors', () => {
      const normalized = normalizeError('string error');
      expect(normalized).toEqual({
        error: 'Internal Error',
        code: 'INTERNAL_ERROR',
        status: 500,
        detail: 'string error',
      });
    });

    it('should normalize unknown errors', () => {
      const normalized = normalizeError({ foo: 'bar' });
      expect(normalized).toEqual({
        error: 'Internal Error',
        code: 'INTERNAL_ERROR',
        status: 500,
        detail: 'unknown_error',
      });
    });

    it('should use custom fallback status', () => {
      const normalized = normalizeError('test', 400);
      expect(normalized.status).toBe(400);
    });

    it('should map ollama_error_404 to 404', () => {
      const normalized = normalizeError(new Error('ollama_error_404'));
      expect(normalized).toEqual({
        error: 'LLM Model Not Found',
        code: 'LLM_MODEL_NOT_FOUND',
        status: 404,
        detail: 'ollama_error_404',
      });
    });

    it('should map rate_limited_429 to 429', () => {
      const normalized = normalizeError(new Error('rate_limited_429'));
      expect(normalized).toEqual({
        error: 'Too Many Requests',
        code: 'RATE_LIMITED',
        status: 429,
        detail: 'rate_limited_429',
      });
    });

    it('should map navigation_failed to 502', () => {
      const normalized = normalizeError(new Error('navigation_failed'));
      expect(normalized).toEqual({
        error: 'Navigation Failed',
        code: 'NAVIGATION_FAILED',
        status: 502,
        detail: 'navigation_failed',
      });
    });

    it('should map scrape_failed to 502', () => {
      const normalized = normalizeError(new Error('scrape_failed'));
      expect(normalized).toEqual({
        error: 'Scrape Failed',
        code: 'SCRAPE_FAILED',
        status: 502,
        detail: 'scrape_failed',
      });
    });

    it('should map ollama_error_503 to 503', () => {
      const normalized = normalizeError(new Error('ollama_error_503'));
      expect(normalized).toEqual({
        error: 'LLM Unavailable',
        code: 'LLM_ERROR',
        status: 503,
        detail: 'ollama_error_503',
      });
    });

    it('should map ollama_error_500 to 500', () => {
      const normalized = normalizeError(new Error('ollama_error_500'));
      expect(normalized).toEqual({
        error: 'LLM Unavailable',
        code: 'LLM_ERROR',
        status: 500,
        detail: 'ollama_error_500',
      });
    });

    it('should map ollama_invalid_json to 502', () => {
      const normalized = normalizeError(new Error('ollama_invalid_json'));
      expect(normalized).toEqual({
        error: 'LLM Invalid JSON',
        code: 'LLM_INVALID_JSON',
        status: 502,
        detail: 'ollama_invalid_json',
      });
    });

    it('should map ollama_schema_validation_failed to 502', () => {
      const normalized = normalizeError(new Error('ollama_schema_validation_failed'));
      expect(normalized).toEqual({
        error: 'LLM Schema Validation Failed',
        code: 'LLM_SCHEMA_ERROR',
        status: 502,
        detail: 'ollama_schema_validation_failed',
      });
    });

    it('should handle ollama_error with invalid status', () => {
      const normalized = normalizeError(new Error('ollama_error_abc'));
      expect(normalized).toEqual({
        error: 'LLM Unavailable',
        code: 'LLM_ERROR',
        status: 503,
        detail: 'ollama_error_abc',
      });
    });
  });
});
