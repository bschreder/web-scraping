import { beforeEach, describe, expect, it, vi } from 'vitest';

describe('env', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    vi.resetModules();
    process.env = { ...originalEnv };
  });

  it('should load with valid environment variables', async () => {
    process.env.PLAYWRIGHT_WS = 'ws://localhost:3002/';
    process.env.OLLAMA_BASE_URL = 'http://localhost:11434';
    process.env.OLLAMA_MODEL = 'llama3.1';
    process.env.LOG_LEVEL = 'info';

    const { env } = await import('~/config/env');

    expect(env.PLAYWRIGHT_WS).toBe('ws://localhost:3002/');
    expect(env.OLLAMA_BASE_URL).toBe('http://localhost:11434');
    expect(env.OLLAMA_MODEL).toBe('llama3.1');
    expect(env.LOG_LEVEL).toBe('info');
  });

  it('should use default values when optional vars missing', async () => {
    process.env.PLAYWRIGHT_WS = 'ws://localhost:3002/';
    delete process.env.LOG_LEVEL; // Remove the test environment override
    delete process.env.OLLAMA_CONTEXT_LENGTH;
    delete process.env.CHUNK_SIZE_PERCENTAGE;
    delete process.env.MAX_CHUNK_SIZE;

    const { env } = await import('~/config/env');

    expect(env.OLLAMA_BASE_URL).toBe('http://localhost:11434');
    expect(env.OLLAMA_MODEL).toBe('llama3.1');
    expect(env.OLLAMA_CONTEXT_LENGTH).toBe(131072);
    expect(env.CHUNK_SIZE_PERCENTAGE).toBe(0.8);
    expect(env.MAX_CHUNK_SIZE).toBe(8192);
    expect(env.LOG_LEVEL).toBe('info');
  });

  it('should coerce numeric environment variables', async () => {
    process.env.PLAYWRIGHT_WS = 'ws://localhost:3002/';
    process.env.OLLAMA_CONTEXT_LENGTH = '65536';
    process.env.CHUNK_SIZE_PERCENTAGE = '0.5';
    process.env.MAX_CHUNK_SIZE = '4096';

    const { env } = await import('~/config/env');

    expect(env.OLLAMA_CONTEXT_LENGTH).toBe(65536);
    expect(env.CHUNK_SIZE_PERCENTAGE).toBe(0.5);
    expect(env.MAX_CHUNK_SIZE).toBe(4096);
  });

  it('should throw on missing required PLAYWRIGHT_WS', async () => {
    delete process.env.PLAYWRIGHT_WS;

    await expect(import('~/config/env')).rejects.toThrow('Env validation failed');
  });

  it('should throw on invalid URL format', async () => {
    process.env.PLAYWRIGHT_WS = 'not-a-url';

    await expect(import('~/config/env')).rejects.toThrow('Env validation failed');
  });

  it('should throw on invalid log level', async () => {
    process.env.PLAYWRIGHT_WS = 'ws://localhost:3002/';
    process.env.LOG_LEVEL = 'invalid';

    await expect(import('~/config/env')).rejects.toThrow('Env validation failed');
  });

  it('should accept valid log levels', async () => {
    const levels = ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'];

    for (const level of levels) {
      vi.resetModules();
      process.env = { ...originalEnv };
      process.env.PLAYWRIGHT_WS = 'ws://localhost:3002/';
      process.env.LOG_LEVEL = level;

      const { env } = await import('~/config/env');
      expect(env.LOG_LEVEL).toBe(level);
    }
  });

  it('should throw on chunk percentage out of range', async () => {
    process.env.PLAYWRIGHT_WS = 'ws://localhost:3002/';
    process.env.CHUNK_SIZE_PERCENTAGE = '1.5';

    await expect(import('~/config/env')).rejects.toThrow('Env validation failed');
  });

  it('should throw on negative max chunk size', async () => {
    process.env.PLAYWRIGHT_WS = 'ws://localhost:3002/';
    process.env.MAX_CHUNK_SIZE = '-100';

    await expect(import('~/config/env')).rejects.toThrow('Env validation failed');
  });
});
