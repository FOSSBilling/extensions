import { latestRelease } from './releases';
import { isPackageIconPath, packageDownloadPath } from './package-download';
import type { StoredExtensionFields } from './extensions-data';
import { isDirectoryAssetUrl } from './image-url';

/** Package icons are discovered from fixed filenames by the package service. */
export function extensionIconUrl(extension: {
  icon_url?: string;
  releases?: StoredExtensionFields['releases'];
}): string | undefined {
  if (extension.icon_url && isDirectoryAssetUrl(extension.icon_url))
    return extension.icon_url;
  if (extension.icon_url && isPackageIconPath(extension.icon_url))
    return extension.icon_url;
  const packagePath = packageDownloadPath(
    latestRelease(extension.releases ?? [])?.artifact_id,
  );
  if (packagePath) return `${packagePath}/icon`;
  // Legacy external icon URLs are intentionally unsupported: every prepared
  // icon is served from the directory CDN or the package endpoint, so a
  // stray external URL renders the caller's fallback instead of leaking a
  // third-party request (or a broken proxy) into the page.
  return undefined;
}
