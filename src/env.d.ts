import type { ApplicationEnv } from '@/lib/runtime';

export {};

// Worker bindings are inferred from cloudflare.config.ts in .cloudflare/types.
declare global {
  namespace App {
    interface Locals {
      env: ApplicationEnv;
      timeZone: string | undefined;
      // Cloudflare execution context, provided by the adapter in deployed
      // builds only (absent in `astro dev`), used to background cache purges.
      cfContext?: { waitUntil: (promise: Promise<unknown>) => void };
    }
  }
}
