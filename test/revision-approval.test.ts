import type { APIContext } from 'astro';
import { expect, it, vi } from 'vitest';
import { POST } from '@/pages/account/admin/revisions/[id]/[revisionId]/approve';
import { makeEnv } from './helpers/env';
import { fakeCookies } from './helpers/fake-cookies';

const markEdgeCachePurged = vi.hoisted(() => vi.fn());
vi.mock('@/lib/auth-guard', () => ({
  requireModerator: async () => ({ sub: 'moderator' }),
}));
vi.mock('@/lib/cache', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/cache')>()),
  markEdgeCachePurged,
}));

it('marks local data stale after approval and leaves the CDN purge to the API', async () => {
  const apiFetch = vi.fn(async () =>
    Response.json({
      result: { id: 'rev', status: 'approved', notified: true },
    }),
  );
  const invalidate = vi.fn(async () => {});
  const url = new URL(
    'https://extensions.example.test/account/admin/revisions/ext/rev/approve',
  );
  const context = {
    url,
    params: { id: 'ext', revisionId: 'rev' },
    request: new Request(url, { method: 'POST', body: new FormData() }),
    cookies: fakeCookies().cookies,
    redirect: () => new Response(null, { status: 302 }),
    locals: {
      env: makeEnv({
        extensionsApi: {
          baseUrl: 'https://api.example.test',
          fetch: apiFetch,
        },
      }),
    },
    cache: { enabled: true, invalidate },
  } as unknown as APIContext;

  await POST(context);

  expect(apiFetch).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({
      method: 'POST',
      url: 'https://api.example.test/extensions/v2/extensions/ext/revisions/rev/approve',
    }),
  );
  expect(markEdgeCachePurged).toHaveBeenCalledOnce();
  expect(invalidate).not.toHaveBeenCalled();
});
