import { describe, expect, it, vi } from 'vitest';
import { newPage, withBrowser } from '~/scraper/playwrightClient';
import type { Browser, Page } from 'playwright-core';

vi.mock('playwright-core', () => ({
  chromium: {
    connect: vi.fn(),
  },
}));

describe('playwrightClient', () => {
  describe('withBrowser', () => {
    it('should connect to browser and execute function', async () => {
      const mockBrowser = {
        close: vi.fn(),
      } as unknown as Browser;

      const { chromium } = await import('playwright-core');
      vi.mocked(chromium.connect).mockResolvedValue(mockBrowser);

      const result = await withBrowser({ connectWSEndpoint: 'ws://test' }, async (browser) => {
        expect(browser).toBe(mockBrowser);
        return 'test-result';
      });

      expect(result).toBe('test-result');
      expect(mockBrowser.close).toHaveBeenCalled();
    });

    it('should close browser even if function throws', async () => {
      const mockBrowser = {
        close: vi.fn(),
      } as unknown as Browser;

      const { chromium } = await import('playwright-core');
      vi.mocked(chromium.connect).mockResolvedValue(mockBrowser);

      await expect(
        withBrowser({ connectWSEndpoint: 'ws://test' }, async () => {
          throw new Error('test error');
        }),
      ).rejects.toThrow('test error');

      expect(mockBrowser.close).toHaveBeenCalled();
    });
  });

  describe('newPage', () => {
    it('should create new page with default user agent', async () => {
      const mockPage = {
        addInitScript: vi.fn(),
      } as unknown as Page;

      const mockContext = {
        newPage: vi.fn().mockResolvedValue(mockPage),
      };

      const mockBrowser = {
        newContext: vi.fn().mockResolvedValue(mockContext),
      } as unknown as Browser;

      const page = await newPage(mockBrowser);

      expect(mockBrowser.newContext).toHaveBeenCalledWith({
        userAgent: expect.stringContaining('Mozilla'),
        viewport: { width: 1920, height: 1080 },
        locale: 'en-US',
        timezoneId: 'America/New_York',
      });
      expect(page).toBe(mockPage);
      expect(mockPage.addInitScript).toHaveBeenCalled();
    });

    it('should create new page with custom user agent', async () => {
      const mockPage = {
        addInitScript: vi.fn(),
      } as unknown as Page;

      const mockContext = {
        newPage: vi.fn().mockResolvedValue(mockPage),
      };

      const mockBrowser = {
        newContext: vi.fn().mockResolvedValue(mockContext),
      } as unknown as Browser;

      const customUA = 'Custom User Agent';
      const page = await newPage(mockBrowser, customUA);

      expect(mockBrowser.newContext).toHaveBeenCalledWith({
        userAgent: customUA,
        viewport: { width: 1920, height: 1080 },
        locale: 'en-US',
        timezoneId: 'America/New_York',
      });
      expect(page).toBe(mockPage);
    });

    it('should inject anti-detection scripts', async () => {
      let capturedScript: (() => void) | undefined;
      const mockPage = {
        addInitScript: vi.fn((script: () => void) => {
          capturedScript = script;
        }),
      } as unknown as Page;

      const mockContext = {
        newPage: vi.fn().mockResolvedValue(mockPage),
      };

      const mockBrowser = {
        newContext: vi.fn().mockResolvedValue(mockContext),
      } as unknown as Browser;

      await newPage(mockBrowser);

      expect(mockPage.addInitScript).toHaveBeenCalledWith(expect.any(Function));
      // Verify the script contains key anti-detection features
      expect(capturedScript).toBeDefined();
      const scriptSource = capturedScript!.toString();
      expect(scriptSource).toContain('webdriver');
      expect(scriptSource).toContain('permissions');
      expect(scriptSource).toContain('chrome');
    });
  });
});
