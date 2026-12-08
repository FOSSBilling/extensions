import prerelease from 'semver/functions/prerelease.js';
import valid from 'semver/functions/valid.js';
import rcompare from 'semver/functions/rcompare.js';
import type { Release } from '@/types';

type SortableRelease = Pick<Release, 'tag' | 'date' | 'is_latest'>;

function releaseTime(release: SortableRelease): number {
  const time = Date.parse(release.date);
  return Number.isFinite(time) ? time : Number.NEGATIVE_INFINITY;
}

function compareReleases(a: SortableRelease, b: SortableRelease): number {
  const aVersion = valid(a.tag);
  const bVersion = valid(b.tag);
  if (aVersion && bVersion) {
    const order = rcompare(aVersion, bVersion);
    if (order) return order;
  } else if (aVersion || bVersion) {
    return aVersion ? -1 : 1;
  }
  const aTime = releaseTime(a);
  const bTime = releaseTime(b);
  return aTime === bTime ? 0 : aTime > bTime ? -1 : 1;
}

export function latestRelease<T extends SortableRelease>(
  releases: readonly T[],
): T | undefined {
  const selected = releases.find((release) => release.is_latest === true);
  if (selected) return selected;
  const stable = releases.filter((release) =>
    defaultLatestForVersion(release.tag),
  );
  return (stable.length ? stable : releases).reduce<T | undefined>(
    (latest, release) =>
      !latest || compareReleases(release, latest) < 0 ? release : latest,
    undefined,
  );
}

export function releasesDescending<T extends SortableRelease>(
  releases: readonly T[],
): T[] {
  return [...releases].sort(compareReleases);
}

export function selectLatestRelease(
  releases: readonly Release[],
  tag: string,
): Release[] {
  if (!releases.some((release) => release.tag === tag))
    throw new Error('Choose an existing release.');
  return releases.map(({ is_latest: _selected, ...release }) =>
    release.tag === tag ? { ...release, is_latest: true } : release,
  );
}

export function defaultLatestForVersion(tag: string): boolean {
  return Boolean(valid(tag)) && prerelease(tag) === null;
}
