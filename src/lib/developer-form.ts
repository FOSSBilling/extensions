import type { Developer } from '@/types';
import type { DeveloperProfileInput } from '@/lib/api/client';
import { isDeveloperType } from '@/types';
import { formString } from './form';
import { withHttpsScheme } from './url-prefix';

// Thrown for form-level validation failures that should be shown to the
// user, distinct from ApiRequestError (the api rejecting an otherwise
// well-formed payload) — see the try/catch in account/developer/index.astro.
export class DeveloperValidationError extends Error {}

// Builds a DeveloperProfileInput from the developer-profile form, for
// PUT /developers/me. An existing profile keeps its public identifier;
// the API generates the UUID when creating a profile.
export function buildDeveloperProfile(
  form: FormData,
  existingDeveloper: Developer | null,
): DeveloperProfileInput {
  const str = (name: string) => formString(form, name);
  const typeInput = str('type');
  const identifier =
    existingDeveloper?.identifier ?? str('identifier').toLowerCase();
  if (!identifier) {
    throw new DeveloperValidationError('Developer ID is required.');
  }

  const contactEmail = str('contact_email');
  if (!contactEmail) {
    throw new DeveloperValidationError('Developer Contact Email is required.');
  }

  return {
    identifier,
    type: isDeveloperType(typeInput) ? typeInput : 'user',
    name: str('name'),
    URL: withHttpsScheme(str('url')),
    avatar_url: withHttpsScheme(str('avatar_url')),
    contact_email: contactEmail,
  };
}
