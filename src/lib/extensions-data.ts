// Domain data is owned by the API Worker. These small adapters keep the
// existing page-facing models stable while routing every read through the
// generated Extensions v2 client.
import {
  createApiClient,
  getDeveloperByIdentifier as getDeveloperByIdentifierFromApi,
  paginateAll,
  type DeveloperProfile as ApiDeveloperProfile,
  type Extension as ApiExtension,
  type OwnedExtension as ApiOwnedExtension,
  type OwnedExtensionListItem,
} from './api/client';
import type { PublicDeveloper } from './api/generated/extensions-v2';
import type { ApplicationEnv } from './runtime';
import type {
  DeveloperProfile,
  Extension,
  PublicDeveloperProfile,
} from '@/types';

export interface OwnerReadOptions {
  /**
   * Return the adapter's empty-state value when the API cannot be reached.
   * Account overview pages disable this so they can distinguish an API error
   * from a user who simply has no profile or published extensions.
   */
  failSoft?: boolean;
}

// The content of a proposed revision. Revision history predates current
// validation rules, so every field is optional here — unlike Extension,
// which describes only published content and is always complete.
export type StoredExtensionFields =
  import('./api/generated/extensions-v2').StoredExtensionContent;

export interface PendingRevision {
  id: string;
  createdAt: string;
  content: StoredExtensionFields;
}

export interface LastReview {
  revisionId: string;
  status: 'approved' | 'rejected';
  reviewNote: string | null;
  reviewedAt: string | null;
}

// The owner's view of an extension: its live content (if any), any edit
// awaiting review, and the last moderator decision. These three fields are
// independent — see the Extensions v2 README's state table — so callers
// must not collapse them into a single derived status.
export interface OwnedExtensionDetail {
  id: string;
  identifier: string;
  developer: PublicDeveloperProfile;
  published: Extension | null;
  publishedRevisionId: string | null;
  pendingRevision: PendingRevision | null;
  lastReview: LastReview | null;
  delisted: { reason: string; at: string } | null;
}

function toDeveloperProfile(
  developer: ApiDeveloperProfile & { has_pending_transfer?: boolean },
): DeveloperProfile & { has_pending_transfer?: boolean } {
  return {
    id: developer.id,
    identifier: developer.identifier,
    type: developer.type,
    name: developer.name,
    URL: developer.URL,
    avatar_url: developer.avatar_url,
    contact_email: developer.contact_email,
    approved: developer.approved,
    content_revision: developer.content_revision,
    profile_generation: developer.profile_generation,
    github_org_verified: developer.github_org_verified,
    github_verification_note: developer.github_verification_note,
    github_verified_at: developer.github_verified_at,
    github_url_verified: developer.github_url_verified,
    unclaimed: developer.unclaimed,
    ...(developer.has_pending_transfer !== undefined
      ? { has_pending_transfer: developer.has_pending_transfer }
      : {}),
  };
}

function toPublicDeveloper(developer: PublicDeveloper): PublicDeveloperProfile {
  return {
    id: developer.id,
    identifier: developer.identifier,
    type: developer.type,
    name: developer.name,
    URL: developer.URL,
    avatar_url: developer.avatar_url,
    approved: developer.approved,
    unclaimed: developer.unclaimed,
  };
}

function toExtension(extension: ApiExtension): Extension {
  return {
    manifest_version: extension.manifest_version,
    author: extension.author,
    requires: extension.requires,
    id: extension.id,
    identifier: extension.identifier,
    type: extension.type,
    name: extension.name,
    description: extension.description,
    releases: extension.releases,
    homepage_url: extension.homepage_url,
    license: extension.license,
    icon_url: extension.icon_url,
    readme: extension.readme,
    source: extension.source,
    version: extension.version,
    download_url: extension.download_url,
    developer: toPublicDeveloper(extension.developer),
  };
}

// Maps either detail view — owner or moderation — to the same shape, so a
// moderator's view can never disagree with an owner's about what one row
// means. Exported for the admin edit page, which reads through the
// moderation view itself to preserve read errors (a failed load must not
// look like a missing extension).
export function toOwnedExtensionDetail(
  owned: ApiOwnedExtension,
): OwnedExtensionDetail {
  return {
    id: owned.id,
    identifier: owned.identifier,
    publishedRevisionId: owned.published_revision_id,
    developer: toPublicDeveloper(owned.developer),
    published: owned.published
      ? toExtension({
          ...owned.published,
          id: owned.id,
          identifier: owned.identifier,
          developer: owned.developer,
        })
      : null,
    pendingRevision: owned.pending_revision
      ? {
          id: owned.pending_revision.id,
          createdAt: owned.pending_revision.created_at,
          content: owned.pending_revision.content,
        }
      : null,
    lastReview: owned.last_review
      ? {
          revisionId: owned.last_review.revision_id,
          status: owned.last_review.status,
          reviewNote: owned.last_review.review_note,
          reviewedAt: owned.last_review.reviewed_at,
        }
      : null,
    delisted: owned.delisted
      ? { reason: owned.delisted.reason, at: owned.delisted.at }
      : null,
  };
}

export async function getOwnedExtension(
  env: ApplicationEnv,
  userId: string,
  id: string,
): Promise<OwnedExtensionDetail | null> {
  try {
    const owned = await createApiClient(env, userId).getMyExtension(id);
    return toOwnedExtensionDetail(owned);
  } catch {
    // 404 (no such extension) and 403 (not the owner) both resolve to "not
    // found" here — this adapter backs an owner-only page that already
    // redirects on a missing resource, and it must not distinguish "doesn't
    // exist" from "isn't yours" to an unauthenticated prober.
    return null;
  }
}

export async function getExtensionsByOwner(
  env: ApplicationEnv,
  userId: string,
  options: OwnerReadOptions = {},
): Promise<OwnedExtensionListItem[]> {
  try {
    const api = createApiClient(env, userId);
    return await paginateAll<OwnedExtensionListItem>((cursor, limit) =>
      api.listMyExtensions({ limit, cursor }),
    );
  } catch (error) {
    if (options.failSoft === false) {
      throw error;
    }

    // Developer-profile and deletion pages use an empty list as their
    // non-fatal "nothing to show" state. Callers that render an explicit
    // error state can disable fail-soft handling through the option above.
    return [];
  }
}

export async function getDeveloperByOwner(
  env: ApplicationEnv,
  userId: string,
  options: OwnerReadOptions = {},
): Promise<(DeveloperProfile & { has_pending_transfer?: boolean }) | null> {
  try {
    const developer = await createApiClient(env, userId).getOwnDeveloper();
    return developer ? toDeveloperProfile(developer) : null;
  } catch (error) {
    if (options.failSoft === false) {
      throw error;
    }

    // Fail-soft callers treat a missing profile and a temporarily unavailable
    // profile as the same empty state; API-backed mutations still enforce
    // ownership. Callers that need to distinguish those states can disable
    // fail-soft handling through the option above.
    return null;
  }
}

export async function getDeveloperByIdentifier(
  env: ApplicationEnv,
  id: string,
): Promise<PublicDeveloperProfile | null> {
  try {
    return toPublicDeveloper(await getDeveloperByIdentifierFromApi(env, id));
  } catch {
    // Public pages historically treated any domain read failure as a missing
    // profile. Keep that fail-soft behavior at the API adapter boundary.
    return null;
  }
}
