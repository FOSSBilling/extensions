import { describe, expect, it } from 'vitest';
import {
  isDeveloperAssetUrl,
  isTrustedAvatarUrl,
  normalizeTrustedAvatarUrl,
  resolveDeveloperAvatarUrl,
  resolveIdPPictureUrl,
} from '@/lib/trusted-avatar';

const GITHUB = 'https://avatars.githubusercontent.com/u/9754650';
const CDN =
  'https://extensions-assets.fossbilling.net/developers/019a0000-0000-7000-8000-000000000001/avatars/9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08.png';

describe('trusted avatars', () => {
  it('normalizes GitHub avatars to s=128, preserving v', () => {
    expect(normalizeTrustedAvatarUrl(`${GITHUB}?v=4`)).toBe(
      `${GITHUB}?s=128&v=4`,
    );
    expect(normalizeTrustedAvatarUrl(`${GITHUB}?s=200&v=4`)).toBe(
      `${GITHUB}?s=128&v=4`,
    );
    expect(normalizeTrustedAvatarUrl(GITHUB)).toBe(`${GITHUB}?s=128`);
    expect(normalizeTrustedAvatarUrl(`${GITHUB}/`)).toBe(`${GITHUB}?s=128`);
  });

  it('drops unknown query params on trusted hosts', () => {
    expect(normalizeTrustedAvatarUrl(`${GITHUB}?v=4&evil=1`)).toBe(
      `${GITHUB}?s=128&v=4`,
    );
  });

  it('rejects non-identity paths on the trusted host', () => {
    expect(
      normalizeTrustedAvatarUrl(
        'https://avatars.githubusercontent.com/other/path',
      ),
    ).toBeUndefined();
    expect(
      isTrustedAvatarUrl('https://avatars.githubusercontent.com/other/path'),
    ).toBe(false);
  });

  it('treats user-controlled GitHub content as untrusted', () => {
    // raw.githubusercontent.com serves arbitrary repo bytes — freeze it.
    const raw =
      'https://raw.githubusercontent.com/paymos-dev/fossbilling-paymos/main/Paymos.png';
    expect(isTrustedAvatarUrl(raw)).toBe(false);
    expect(normalizeTrustedAvatarUrl(raw)).toBeUndefined();
  });

  it('rejects non-https, credentialed, and blank sources', () => {
    expect(
      normalizeTrustedAvatarUrl('http://avatars.githubusercontent.com/u/1'),
    ).toBeUndefined();
    expect(
      normalizeTrustedAvatarUrl(
        'https://user:secret@avatars.githubusercontent.com/u/1',
      ),
    ).toBeUndefined();
    expect(normalizeTrustedAvatarUrl('  ')).toBeUndefined();
    expect(normalizeTrustedAvatarUrl(undefined)).toBeUndefined();
  });

  it('bounds the GitHub v token so stored URLs stay within limits', () => {
    expect(normalizeTrustedAvatarUrl(`${GITHUB}?v=4`)).toBe(
      `${GITHUB}?s=128&v=4`,
    );
    expect(normalizeTrustedAvatarUrl(`${GITHUB}?v=${'a'.repeat(64)}`)).toBe(
      `${GITHUB}?s=128`,
    );
    expect(normalizeTrustedAvatarUrl(`${GITHUB}?v=../../x`)).toBe(
      `${GITHUB}?s=128`,
    );
  });
});

describe('developer assets', () => {
  it('recognizes frozen CDN avatars, including sanitized SVGs', () => {
    expect(isDeveloperAssetUrl(CDN)).toBe(true);
    expect(isDeveloperAssetUrl(CDN.replace('.png', '.avif'))).toBe(true);
    expect(isDeveloperAssetUrl(CDN.replace('.png', '.svg'))).toBe(true);
  });

  it('rejects lookalikes', () => {
    expect(
      isDeveloperAssetUrl(
        'https://extensions-assets.fossbilling.net/extensions/019a0000-0000-7000-8000-000000000001/icons/11111111-1111-4111-8111-111111111111.png',
      ),
    ).toBe(false);
    expect(isDeveloperAssetUrl(`${CDN}?v=4`)).toBe(false);
    expect(
      isDeveloperAssetUrl('https://evil.com/developers/x/avatars/y.png'),
    ).toBe(false);
  });
});

describe('resolveDeveloperAvatarUrl', () => {
  it('normalizes trusted and passes CDN, blanking anything else', () => {
    expect(resolveDeveloperAvatarUrl(`${GITHUB}?v=4`)).toBe(
      `${GITHUB}?s=128&v=4`,
    );
    expect(resolveDeveloperAvatarUrl(CDN)).toBe(CDN);
    // Stale/foreign externals never render: the API freeze guarantees no
    // external avatar_url is stored.
    expect(
      resolveDeveloperAvatarUrl('https://talkieon.com/icon-512.png'),
    ).toBeUndefined();
  });

  it('returns undefined for empty, invalid, or non-https sources', () => {
    expect(resolveDeveloperAvatarUrl(null)).toBeUndefined();
    expect(resolveDeveloperAvatarUrl('  ')).toBeUndefined();
    expect(resolveDeveloperAvatarUrl('javascript:alert(1)')).toBeUndefined();
    expect(
      resolveDeveloperAvatarUrl('http://talkieon.com/icon-512.png'),
    ).toBeUndefined();
  });
});

describe('resolveIdPPictureUrl', () => {
  it('normalizes trusted, passes CDN, and passes IdP https pictures direct', () => {
    expect(resolveIdPPictureUrl(`${GITHUB}?v=4`)).toBe(`${GITHUB}?s=128&v=4`);
    expect(resolveIdPPictureUrl(CDN)).toBe(CDN);
    const custom = 'https://talkieon.com/icon-512.png';
    expect(resolveIdPPictureUrl(custom)).toBe(custom);
  });

  it('returns undefined for empty, invalid, or non-https sources', () => {
    expect(resolveIdPPictureUrl(null)).toBeUndefined();
    expect(resolveIdPPictureUrl('  ')).toBeUndefined();
    expect(resolveIdPPictureUrl('javascript:alert(1)')).toBeUndefined();
    expect(
      resolveIdPPictureUrl('http://talkieon.com/icon-512.png'),
    ).toBeUndefined();
  });
});
