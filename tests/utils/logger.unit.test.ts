import { describe, expect, it } from 'vitest';
import { logger } from '~/utils/logger';

describe('logger', () => {
  it('should be defined', () => {
    expect(logger).toBeDefined();
  });

  it('should have standard log methods', () => {
    expect(logger.info).toBeDefined();
    expect(logger.error).toBeDefined();
    expect(logger.warn).toBeDefined();
    expect(logger.debug).toBeDefined();
    expect(logger.trace).toBeDefined();
    expect(logger.fatal).toBeDefined();
  });

  it('should log without throwing', () => {
    expect(() => logger.info('test message')).not.toThrow();
    expect(() => logger.debug({ key: 'value' }, 'test with object')).not.toThrow();
  });

  it('should handle structured logging', () => {
    expect(() => logger.info({ url: 'https://example.com', status: 200 }, 'request')).not.toThrow();
  });

  it('should handle log levels', () => {
    // Test different log levels don't throw
    expect(() => logger.trace('trace message')).not.toThrow();
    expect(() => logger.debug('debug message')).not.toThrow();
    expect(() => logger.info('info message')).not.toThrow();
    expect(() => logger.warn('warn message')).not.toThrow();
    expect(() => logger.error('error message')).not.toThrow();
  });

  it('should handle error objects', () => {
    const error = new Error('Test error');
    expect(() => logger.error({ err: error }, 'error occurred')).not.toThrow();
  });
});
