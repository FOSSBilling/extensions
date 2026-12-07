// Trusted avatar sources: provider-controlled profile images that are safe
// to render directly. Host AND path must match — raw.githubusercontent.com
// serves arbitrary user repo bytes and is never trusted, even though it
// shares a suffix with trusted GitHub hosts.
//
// Mirror of the API's trust table — keep the host/path/normalize rules in
// sync with `services/api/src/services/extensions/v2/avatars/trust.ts`.
// Freeze-on-write lives API-side (`avatars/freeze.ts`, wired through
// `DeveloperProfilesDatabase.setAvatarUrl`); this file only decides what
// the directory will render.
//
// To add a provider (e.g. another login/avatar host), append one entry in
// BOTH repos: exact host, path rule for that provider's identity URLs, and
// how to force its server-side resize. Unknown query params are dropped at
// normalize time so only the entry's allowlisted params survive.
interface TrustedAvatarSource {
  host: string;
  pathPattern: RegExp;
  normalize: (url: URL) => string | undefined;
}

function normalizeGithubAvatar(url: URL): string | undefined {
  const userId = url.pathname.match(/^\/u\/(\d+)\/?$/)?.[1];
  if (!userId) return undefined;
  // `v` is GitHub's own short cache-buster (today a single digit). Bound it
  // so a hostile query can't inflate the stored URL past the 2,048-char
  // input limit; anything else drops `v` and keeps the stable identity URL.
  const version = url.searchParams.get('v');
  const safeVersion =
    version && /^[\w-]{1,16}$/.test(version)
      ? `?s=128&v=${encodeURIComponent(version)}`
      : '?s=128';
  return `https://avatars.githubusercontent.com/u/${userId}${safeVersion}`;
}

export const TRUSTED_AVATAR_SOURCES: TrustedAvatarSource[] = [
  {
    host: 'avatars.githubusercontent.com',
    pathPattern: /^\/u\/\d+\/?$/,
    normalize: normalizeGithubAvatar,
  },
];

const UUID_PATH =
  '[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}';
const DEVELOPER_AVATAR_PATH = new RegExp(
  `^/developers/${UUID_PATH}/avatars/[A-Za-z0-9_-]+\\.(png|avif|svg)$`,
);

// Self-hosted avatars frozen by the API into extensions-assets.
export function isDeveloperAssetUrl(source: string): boolean {
  try {
    const url = new URL(source);
    return (
      url.origin === 'https://extensions-assets.fossbilling.net' &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash &&
      DEVELOPER_AVATAR_PATH.test(url.pathname)
    );
  } catch {
    return false;
  }
}

function parseHttpsUrl(source: string): URL | undefined {
  // https-only by design (mixed-content hardening): the directory is
  // https-served, so http avatars would be blocked or warned by browsers.
  // Previously http rendered direct; now it falls back to the glyph and the
  // API freeze likewise only accepts https (clearing http to empty).
  try {
    const url = new URL(source.trim());
    if (url.protocol !== 'https:' || url.username || url.password || url.port) {
      return undefined;
    }
    return url;
  } catch {
    return undefined;
  }
}

// Normalized direct URL for a provider-controlled avatar, or undefined when
// the source is not a trusted avatar host.
export function normalizeTrustedAvatarUrl(
  source: string | null | undefined,
): string | undefined {
  if (!source) return undefined;
  const url = parseHttpsUrl(source);
  if (!url) return undefined;
  const host = url.hostname.toLowerCase();
  for (const entry of TRUSTED_AVATAR_SOURCES) {
    if (host !== entry.host) continue;
    if (!entry.pathPattern.test(url.pathname)) return undefined;
    return entry.normalize(url);
  }
  return undefined;
}

export function isTrustedAvatarUrl(source: string | null | undefined): boolean {
  return normalizeTrustedAvatarUrl(source) !== undefined;
}

// Strict resolver for stored developer avatars: trusted providers normalize,
// frozen CDN assets pass through, and anything else renders the glyph.
// External URLs are never rendered — the API freeze guarantees no external
// avatar_url is stored, so an unexpected value means stale/foreign data and
// must not leak a third-party request into the page.
export function resolveDeveloperAvatarUrl(
  source: string | null | undefined,
): string | undefined {
  if (!source) return undefined;
  const trimmed = source.trim();
  if (!trimmed) return undefined;
  return (
    normalizeTrustedAvatarUrl(trimmed) ??
    (isDeveloperAssetUrl(trimmed) ? trimmed : undefined)
  );
}

// Permissive resolver for the account header's IdP session `picture` ONLY.
// Session pictures are never frozen (nothing writes them to avatar_url), so
// any https picture renders direct; non-https still falls back to the glyph.
// Never use this for stored developer avatars.
export function resolveIdPPictureUrl(
  source: string | null | undefined,
): string | undefined {
  if (!source) return undefined;
  const trimmed = source.trim();
  if (!trimmed) return undefined;
  return (
    normalizeTrustedAvatarUrl(trimmed) ??
    (isDeveloperAssetUrl(trimmed) ? trimmed : parseHttpsUrl(trimmed)?.href)
  );
}
