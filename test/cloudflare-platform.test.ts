import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getApplicationEnv } from '@/platform/cloudflare';

const workerEnv = vi.hoisted(() => ({
  ENVIRONMENT: 'production',
  EXTENSIONS_API_TRANSPORT: '',
  EXTENSIONS_API_BASE_URL: undefined as string | undefined,
  EXTENSIONS_API: undefined as { fetch: typeof fetch } | undefined,
}));

vi.mock('cloudflare:workers', () => ({ env: workerEnv }));

beforeEach(() => {
  workerEnv.ENVIRONMENT = 'production';
  workerEnv.EXTENSIONS_API_TRANSPORT = 'http';
  workerEnv.EXTENSIONS_API_BASE_URL = 'https://staging-api.example.test';
  workerEnv.EXTENSIONS_API = undefined;
});

afterEach(() => vi.unstubAllGlobals());

describe('Cloudflare API transport', () => {
  it('bypasses the directory data cache in Previews', () => {
    expect(getApplicationEnv().cacheDirectoryReads).toBe(true);
    workerEnv.ENVIRONMENT = 'preview';
    expect(getApplicationEnv().cacheDirectoryReads).toBe(false);
  });

  it('calls native fetch with its global receiver', async () => {
    const request = new Request(
      'https://staging-api.example.test/extensions/v2',
    );
    const response = new Response('{}');
    vi.stubGlobal('fetch', function (this: unknown, input: RequestInfo | URL) {
      expect(this).toBe(globalThis);
      expect(input).toBe(request);
      return Promise.resolve(response);
    });

    const env = getApplicationEnv();
    await expect(env.extensionsApi.fetch(request)).resolves.toBe(response);
  });

  it('defaults the local API origin if .dev.vars omits it', () => {
    workerEnv.EXTENSIONS_API_BASE_URL = undefined;
    expect(getApplicationEnv().extensionsApi.baseUrl).toBe(
      'https://api.fossbilling.net',
    );
  });

  it('calls the Worker service binding with its receiver', async () => {
    const response = new Response('{}');
    const api = {
      fetch: vi.fn(function (this: unknown) {
        expect(this).toBe(api);
        return Promise.resolve(response);
      }),
    };
    workerEnv.EXTENSIONS_API_TRANSPORT = 'binding';
    workerEnv.EXTENSIONS_API = api;

    const request = new Request('https://api.fossbilling.net/extensions/v2');
    await expect(
      getApplicationEnv().extensionsApi.fetch(request),
    ).resolves.toBe(response);
    expect(api.fetch).toHaveBeenCalledWith(request, undefined);
  });

  it('reports a missing required Worker service binding', () => {
    workerEnv.EXTENSIONS_API_TRANSPORT = 'binding';
    expect(getApplicationEnv).toThrow(
      'EXTENSIONS_API worker binding is required',
    );
  });
});
