import { DomainProblemError } from '../../../../common/http/domain-error.js';

export function invalidDeliveryCursor(): DomainProblemError {
  const message = 'The page cursor is invalid.';
  return new DomainProblemError('VALIDATION_FAILED', 400, {
    kind: 'VALIDATION',
    violations: [{ field: 'page[after]', code: 'INVALID_CURSOR', message }],
  }, message);
}
