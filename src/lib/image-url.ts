// Directory CDN assets + icon helpers. The /images/* transform proxy was
// removed with avatar self-hosting: trusted avatars render direct (see
// trusted-avatar.ts), frozen customs are CDN URLs, and nothing needs
// signing anymore.
const UUID_PATH =
  '[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}';
const DIRECTORY_ASSET_PATH = new RegExp(
  `^/extensions/${UUID_PATH}/icons/${UUID_PATH}\\.(svg|png|avif)$`,
);

export function isDirectoryAssetUrl(source: string): boolean {
  try {
    const url = new URL(source);
    return (
      url.origin === 'https://extensions-assets.fossbilling.net' &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash &&
      DIRECTORY_ASSET_PATH.test(url.pathname)
    );
  } catch {
    return false;
  }
}

export function directoryAssetAvifUrl(source?: string): string | undefined {
  return source && isDirectoryAssetUrl(source) && source.endsWith('.png')
    ? source.replace(/\.png$/, '.avif')
    : undefined;
}
