export class DomainProblemError extends Error {
  constructor(readonly code: string, readonly status = 409, readonly meta?: Record<string, unknown>, message = code) {
    super(message);
    this.name = 'DomainProblemError';
  }
}

export function internalError(): DomainProblemError {
  return new DomainProblemError('INTERNAL_ERROR', 500);
}
