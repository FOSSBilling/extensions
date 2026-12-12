import type { Requirements } from '@/types';

export function describeConstraint(
  constraint: string,
  { compact = false } = {},
): string {
  const bounds = constraint
    .trim()
    .match(/^>=\s*(\d+(?:\.\d+){0,2})(?:\s+<\s*(\d+(?:\.\d+){0,2}))?$/);
  if (!bounds) return constraint;
  const [, minimum, maximum] = bounds;
  if (!maximum) return `${minimum} or later`;
  return compact
    ? `≥${minimum}, <${maximum}`
    : `${minimum} or later (before ${maximum})`;
}

export function requirementLabels(
  requires?: Requirements,
  minimumFossbilling?: string,
): string[] {
  const fossbilling =
    requires?.fossbilling?.trim() ||
    (minimumFossbilling ? `>=${minimumFossbilling}` : '');
  return [
    ...(fossbilling ? [`FOSSBilling ${describeConstraint(fossbilling)}`] : []),
    ...(requires?.php?.trim()
      ? [`PHP ${describeConstraint(requires.php)}`]
      : []),
    ...Object.entries(requires?.modules ?? {}).map(
      ([name, constraint]) =>
        `${name} module ${describeConstraint(constraint)}`,
    ),
  ];
}
