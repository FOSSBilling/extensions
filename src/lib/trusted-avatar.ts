// Trusted avatar sources: provider-controlled profile images that are safe
// to render directly. Host AND path must match — raw.githubusercontent.com
// serves arbitrary user repo bytes and is never trusted, even though it
// shares a suffix with trusted GitHub hosts.
//
// To add a provider (e.g. another login/avatar host), append one entry:
// exact host, path rule for that provider's identity URLs, and how to force
// its server-side resize. Unknown query params are dropped at normalize
// time so only the entry's allowlisted params survive.
interface TrustedAvatarSource {
  host: string;
  pathPattern: RegExp;
  normalize: (url: URL) => string | undefined;
}

function normalizeGithubAvatar(url: URL): string | undefined {
  const userId = url.pathname.match(/^\/u\/(\d+)\/?$/)?.[1];
  if (!userId) return undefined;
  const version = url.searchParams.get('v');
  // GitHub resizes via `s=`; force 128 so the image proxy stays unnecessary.
  // `v` is preserved when present (cache-buster), everything else dropped.
  return version
    ? `https://avatars.githubusercontent.com/u/${userId}?s=128&v=${encodeURIComponent(version)}`
    : `https://avatars.githubusercontent.com/u/${userId}?s=128`;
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

// Resolve any stored avatar_url to its renderable direct URL:
// trusted providers normalize, frozen CDN assets pass through, and any
// other valid https URL renders direct as a transitional state (pre-freeze
// customs) with the onerror glyph fallback covering failures.
export function resolveAvatarUrl(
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
