// Only humanize a simple lower bound. Composer and compound constraints stay
// verbatim so presentation cannot change their meaning.
export function compatibilityLabel(constraint: string): string {
  const minimum = constraint.trim().match(/^>=\s*(\d+(?:\.\d+){0,2})$/);
  return minimum ? `${minimum[1]} or Later` : constraint;
}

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
