import type { APIRoute } from 'astro';
import { apiErrorResponse, listExtensions } from '@/lib/api/client';
import { parseDirectoryFilters } from '@/lib/directory-filters';
import { extensionIconUrl } from '@/lib/extension-icon';

export const GET: APIRoute = async ({ url, locals }) => {
  const env = locals.env;
  const parsed = parseDirectoryFilters(url.searchParams);
  if (parsed.error !== null) {
    return Response.json(
      {
        error: {
          code: 'INVALID_EXTENSION_TYPE',
          message: parsed.error,
        },
      },
      { status: 422 },
    );
  }

  try {
    // Short browser TTL so repeated Load-more/filter requests reuse the same
    // cursor page; the edge cache for the underlying read lives in the
    // client-layer directory wrapper.
    const page = await listExtensions(env, parsed.filters);
    const result = page.result.map((item) => ({
      ...item,
      optimized_icon_url: extensionIconUrl(item),
    }));
    return Response.json(
      { ...page, result },
      {
        headers: {
          'cache-control': env.cacheDirectoryReads
            ? 'public, max-age=30'
            : 'no-store',
        },
      },
    );
  } catch (error) {
    return apiErrorResponse(error, 'The extensions API request failed.');
  }
};
