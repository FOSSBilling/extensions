import { describe, expect, it, vi } from 'vitest';
import { GET } from '@/pages/api/extensions';
import { listExtensions } from '@/lib/api/client';
import type {
  ExtensionListItem,
  ExtensionListResponse,
} from '@/lib/api/client';

vi.mock('@/lib/api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api/client')>()),
  listExtensions: vi.fn(),
}));

// Shape guard for the JSON directory response: every card carries only the
// fields the response contract defines, plus the resolved icon URL.
type DirectoryCardItem = Pick<
  ExtensionListItem,
  'id' | 'name' | 'description' | 'version' | 'icon_url'
> & { optimized_icon_url?: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isDirectoryJsonItem(value: unknown): value is DirectoryCardItem {
  if (!isRecord(value)) return false;

  return (
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    typeof value.description === 'string' &&
    typeof value.version === 'string' &&
    (value.icon_url === undefined || typeof value.icon_url === 'string') &&
    (value.optimized_icon_url === undefined ||
      typeof value.optimized_icon_url === 'string')
  );
}

function isDirectoryJsonPage(value: unknown): value is {
  result: DirectoryCardItem[];
  pagination: ExtensionListResponse['pagination'];
} {
  if (!isRecord(value) || !isRecord(value.pagination)) {
    return false;
  }

  return (
    Array.isArray(value.result) &&
    value.result.every(isDirectoryJsonItem) &&
    ((typeof value.pagination.next_cursor === 'string' &&
      value.pagination.next_cursor.length > 0) ||
      value.pagination.next_cursor === null) &&
    typeof value.pagination.has_more === 'boolean'
  );
}

const CDN_ICON =
  'https://extensions-assets.fossbilling.net/extensions/019a0000-0000-7000-8000-000000000001/icons/11111111-1111-4111-8111-111111111111.png';

async function getPage(result: unknown[]) {
  vi.mocked(listExtensions).mockResolvedValue({
    result,
    pagination: { next_cursor: null, has_more: false },
  } as Awaited<ReturnType<typeof listExtensions>>);
  const response = await GET({
    url: new URL('https://extensions.example/api/extensions'),
    locals: { env: { sessionSecret: 'directory-test-secret' } },
  } as Parameters<typeof GET>[0]);
  const body = await response.json();
  if (!isDirectoryJsonPage(body)) throw new Error('Invalid directory response');
  expect(response.status).toBe(200);
  return body;
}

describe('directory icon resolution', () => {
  it('passes prepared CDN icons through unresolved', async () => {
    const body = await getPage([
      {
        id: 'ext',
        name: 'Extension',
        description: 'Description',
        version: '1.0',
        icon_url: CDN_ICON,
      },
    ]);
    expect(body.result[0].optimized_icon_url).toBe(CDN_ICON);
  });

  it('resolves the package icon endpoint from the latest release', async () => {
    // Two releases with the newest listed second: the semver-latest
    // artifact must win, proving selection rather than array order.
    const older = '11111111-1111-4111-8111-111111111111';
    const newest = '22222222-2222-4222-8222-222222222222';
    const body = await getPage([
      {
        id: 'ext',
        name: 'Extension',
        description: 'Description',
        version: '2.0',
        releases: [
          {
            tag: '1.0.0',
            date: '2026-01-01',
            download_url: 'https://example.test/download.zip',
            requires: { fossbilling: '>=0.6' },
            artifact_id: older,
          },
          {
            tag: '2.0.0',
            date: '2026-02-01',
            download_url: 'https://example.test/download.zip',
            requires: { fossbilling: '>=0.6' },
            artifact_id: newest,
          },
        ],
      },
    ]);
    expect(body.result[0].optimized_icon_url).toBe(`/package/${newest}/icon`);
  });

  it('leaves legacy external and missing icons unresolved', async () => {
    const body = await getPage([
      {
        id: 'legacy-ext',
        name: 'Legacy',
        description: 'Description',
        version: '1.0',
        icon_url: 'https://example.test/icon.png',
      },
      {
        id: 'bare-ext',
        name: 'Bare',
        description: 'Description',
        version: '1.0',
      },
    ]);
    expect(body.result[0].optimized_icon_url).toBeUndefined();
    expect(body.result[1].optimized_icon_url).toBeUndefined();
  });
});
