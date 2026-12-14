import type { ProblemDocument } from './problem.js';

/**
 * Projects the legacy validation member into the closed v2 Problem meta shape.
 * Keep this pure so direct errors and persisted command failures use one wire
 * conversion without changing the producer's stored bytes.
 */
export function toV2Problem(candidate: ProblemDocument): ProblemDocument {
  const { violations, ...withoutTopLevelViolations } = candidate;
  if (violations === undefined) return withoutTopLevelViolations;
  const meta = withoutTopLevelViolations.meta ?? {};
  return {
    ...withoutTopLevelViolations,
    meta: { ...meta, ...(Object.hasOwn(meta, 'kind') ? {} : { kind: 'VALIDATION' }), violations },
  };
}
