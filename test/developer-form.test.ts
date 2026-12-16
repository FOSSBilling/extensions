import { describe, expect, it } from 'vitest';
import {
  buildDeveloperProfile,
  DeveloperValidationError,
} from '@/lib/developer-form';

describe('buildDeveloperProfile', () => {
  it.each(['', ' \t '])('rejects contact email %j', (contactEmail) => {
    const form = new FormData();
    form.set('identifier', 'example');
    form.set('contact_email', contactEmail);

    expect(() => buildDeveloperProfile(form, null)).toThrow(
      DeveloperValidationError,
    );
  });

  it('trims the contact email', () => {
    const form = new FormData();
    form.set('identifier', 'example');
    form.set('contact_email', '  developer@example.test  ');

    expect(buildDeveloperProfile(form, null).contact_email).toBe(
      'developer@example.test',
    );
  });
});
