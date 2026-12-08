import { bindings, defineConfig } from 'cf/config';

export default defineConfig(({ isPreview, mode }) => {
  const isLocal = mode === 'development' && !isPreview;

  return {
    worker: {
      name: 'extensions',
      compatibilityDate: '2026-12-08',
      compatibilityFlags: ['global_fetch_strictly_public'],
      workersDev: false,
      previewUrls: true,
      // Astro's cache provider uses the Workers Cache for CDN caching and tag purges.
      cache: { enabled: !isPreview },
      observability: {
        enabled: true,
        redactQueryString: true,
        logs: {
          enabled: true,
          headSamplingRate: 1,
          invocationLogs: true,
        },
        traces: {
          enabled: true,
          headSamplingRate: isPreview ? 1 : 0.05,
        },
        issues: { enabled: true },
      },
      domains: [
        'extensions.fossbilling.org',
        {
          hostname: 'extensions.fossbilling.foo',
          production: false,
          previews: true,
        },
      ],
      env: {
        ASSETS: bindings.assets(),
        ENVIRONMENT: bindings.text(isPreview ? 'preview' : 'production'),
        EXTENSIONS_API_BASE_URL: isLocal
          ? bindings.secret()
          : bindings.text(
              isPreview
                ? 'https://staging-api.fossbilling.workers.dev'
                : 'https://api.fossbilling.net',
            ),
        EXTENSIONS_API_TRANSPORT: bindings.text(
          isPreview || isLocal ? 'http' : 'binding',
        ),
        EXTENSIONS_API:
          isPreview || isLocal ? undefined : bindings.worker({ worker: 'api' }),
        // The Vite plugin fills declared secret bindings from .dev.vars locally.
        AUTH_CLIENT_ID: bindings.secret(),
        AUTH_CLIENT_SECRET: bindings.secret(),
        SESSION_SECRET: bindings.secret(),
        ASSERTION_SIGNING_SECRET: bindings.secret(),
        EXTENSIONS_REVALIDATE_SECRET: bindings.secret(),
      },
    },
  };
});
