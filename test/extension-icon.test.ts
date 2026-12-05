import { describe, expect, it } from 'vitest';
import { extensionIconUrl } from '@/lib/extension-icon';
import { directoryAssetAvifUrl, isDirectoryAssetUrl } from '@/lib/image-url';
describe('extension icons', () => {
  it('prefers the published CDN icon over the package preview', () => {
    const url =
      'https://extensions-assets.fossbilling.net/extensions/019a0000-0000-7000-8000-000000000001/icons/11111111-1111-4111-8111-111111111111.png';
    expect(
      extensionIconUrl({
        icon_url: url,
        releases: [
          {
            tag: '1.0.0',
            date: '2026-11-05',
            requires: { fossbilling: '^0.8' },
            download_url: 'https://example.test/zip',
            artifact_id: '11111111-1111-4111-8111-111111111111',
          },
        ],
      }),
    ).toBe(url);
  });
  it('uses the permission-aware package icon endpoint for the latest release', () => {
    const id = '11111111-1111-4111-8111-111111111111';
    expect(
      extensionIconUrl({
        releases: [
          {
            tag: '1.0.0',
            date: '2026-11-05',
            download_url: 'https://example.test/package',
            requires: { fossbilling: '^0.8' },
            artifact_id: id,
          },
        ],
      }),
    ).toBe(`/package/${id}/icon`);
  });
  it('resolves relative package icon paths without needing releases', () => {
    const id = '11111111-1111-4111-8111-111111111111';
    expect(extensionIconUrl({ icon_url: `/package/${id}/icon` })).toBe(
      `/package/${id}/icon`,
    );
  });
  it('ignores legacy external icon URLs', () => {
    for (const icon_url of [
      'https://example.test/icon.png',
      'https://raw.githubusercontent.com/example/icon.svg',
    ])
      expect(extensionIconUrl({ icon_url })).toBeUndefined();
  });
  it('does not interpret old paths or unsafe URLs as public images', () => {
    for (const icon_url of [
      'icon.svg',
      '../icon.svg',
      'javascript:alert(1)',
      'https://user:secret@example.test/icon.svg',
      '/package/not-a-uuid/icon',
      '/package/11111111-1111-4111-8111-111111111111/download',
    ])
      expect(extensionIconUrl({ icon_url })).toBeUndefined();
    expect(extensionIconUrl({})).toBeUndefined();
  });
});

it('accepts exact directory asset URLs and derives their AVIF variant', () => {
  const url =
    'https://extensions-assets.fossbilling.net/extensions/019a0000-0000-7000-8000-000000000001/icons/11111111-1111-4111-8111-111111111111.png';
  expect(directoryAssetAvifUrl(url)).toBe(url.replace('.png', '.avif'));
  for (const invalid of [
    url + '?query=1',
    url + '#hash',
    url.replace('11111111-1111-4111-8111-111111111111', 'invalid'),
    url.replace('/icons/', '/downloads/'),
  ])
    expect(isDirectoryAssetUrl(invalid)).toBe(false);
});
