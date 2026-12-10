import { expect, it } from 'vitest';
import { compatibilityLabel, describeConstraint } from '@/lib/requirements';

it.each([
  ['>=0.7.0', '0.7.0 or Later'],
  ['>= 8.3', '8.3 or Later'],
  ['>=8.3 <9', '>=8.3 <9'],
  ['^0.8.9 || ^1.0', '^0.8.9 || ^1.0'],
  ['~8.3', '~8.3'],
  ['>=8.4-beta', '>=8.4-beta'],
])('presents %s without changing constraint semantics', (range, expected) => {
  expect(compatibilityLabel(range)).toBe(expected);
});

it.each([
  ['>= 8.2', '8.2 or later', '8.2 or later'],
  ['>=0.8.9 <0.9', '0.8.9 or later (before 0.9)', '≥0.8.9, <0.9'],
  ['^8.2 || ^9.0', '^8.2 || ^9.0', '^8.2 || ^9.0'],
])('preserves %s in detail and card copy', (range, full, compact) => {
  expect(describeConstraint(range)).toBe(full);
  expect(describeConstraint(range, { compact: true })).toBe(compact);
});
