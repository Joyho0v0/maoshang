export type PaymentStatus = 'PENDING' | 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED' | 'REVERSED';
export type PaymentReviewAction = 'SUBMIT_REVIEW' | 'APPROVE' | 'REJECT' | 'REVERSE';

export class PaymentInvariantError extends Error {
  constructor(readonly code: 'DUTY_SEPARATION' | 'PAYMENT_STATE') {
    super(code);
    this.name = 'PaymentInvariantError';
  }
}

export function assertPaymentDutiesSeparated(submitterUserId: string, reviewerUserId: string): void {
  if (submitterUserId.length === 0 || reviewerUserId.length === 0 || submitterUserId === reviewerUserId) throw new PaymentInvariantError('DUTY_SEPARATION');
}

export function assertPaymentReviewTransition(current: PaymentStatus, action: PaymentReviewAction): PaymentStatus {
  if (current === 'PENDING' && action === 'SUBMIT_REVIEW') return 'PENDING_REVIEW';
  if (current === 'PENDING_REVIEW' && action === 'APPROVE') return 'APPROVED';
  if (current === 'PENDING_REVIEW' && action === 'REJECT') return 'REJECTED';
  if (current === 'APPROVED' && action === 'REVERSE') return 'REVERSED';
  throw new PaymentInvariantError('PAYMENT_STATE');
}
