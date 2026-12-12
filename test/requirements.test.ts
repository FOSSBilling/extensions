import { expect, it } from 'vitest';
import { describeConstraint, requirementLabels } from '@/lib/requirements';

it.each([
  ['>= 8.2', '8.2 or later', '8.2 or later'],
  ['>=0.8.9 <0.9', '0.8.9 or later (before 0.9)', '≥0.8.9, <0.9'],
  ['^8.2 || ^9.0', '^8.2 || ^9.0', '^8.2 || ^9.0'],
  ['>=8.4-beta', '>=8.4-beta', '>=8.4-beta'],
])('preserves %s in detail and card copy', (range, full, compact) => {
  expect(describeConstraint(range)).toBe(full);
  expect(describeConstraint(range, { compact: true })).toBe(compact);
});

it('uses the legacy minimum when a release has no requirements', () => {
  expect(requirementLabels(undefined, '0.8.7')).toEqual([
    'FOSSBilling 0.8.7 or later',
  ]);
});

it('lists compatibility requirements even without a FOSSBilling constraint', () => {
  expect(
    requirementLabels({
      fossbilling: '',
      php: '>=8.2 <9',
      modules: { Invoice: '^1.0' },
    }),
  ).toEqual(['PHP 8.2 or later (before 9)', 'Invoice module ^1.0']);
});
