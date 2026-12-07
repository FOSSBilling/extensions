// @ts-check
import { defineConfig } from 'astro/config';
import { EXTENSIONS_CACHE_TAG } from './src/lib/cache-tags';
import tailwindcss from '@tailwindcss/vite';
import cloudflare from '@astrojs/cloudflare';
import { cacheCloudflare } from '@astrojs/cloudflare/cache';

const isPreview = process.env.CLOUDFLARE_PREVIEW_BUILD === 'true';

// https://astro.build/config
export default defineConfig({
  output: 'server',
  // Canonical and Open Graph URLs are built from this origin at render time.
  site: 'https://extensions.fossbilling.org',
  // Preview deployments lack the Workers Cache purge API. Serve their
  // directory pages fresh, including after writes from the staging API.
  ...(!isPreview && {
    cache: { provider: cacheCloudflare() },
    routeRules: {
      '/': { maxAge: 120, swr: 60, tags: [EXTENSIONS_CACHE_TAG] },
      '/404': { maxAge: 60 },
      // Developer pages render a session-dependent claim form and stay uncached.
    },
  }),
  // Prefetch is disabled entirely: Cloudflare's edge refuses
  // Sec-Purpose: prefetch requests to Worker routes with an empty 503
  // (cf-speculation-refused), so prefetching can never speed up navigation
  // here — it only spams the console. Links carry data-astro-prefetch="false"
  // explicitly so the intent survives any future re-enabling.
  prefetch: false,
  // Astro's built-in asset image service stays passthrough: pages render
  // ordinary <img> elements (extension icons, avatars) with direct CDN or
  // provider URLs, and no Astro-optimized image pipeline is used.
  adapter: cloudflare({ imageService: 'passthrough' }),
  vite: {
    plugins: [tailwindcss()],
    optimizeDeps: {
      exclude: ['basecoat-css/basecoat', 'basecoat-css/tabs'],
    },
  },
  session: false,
});
