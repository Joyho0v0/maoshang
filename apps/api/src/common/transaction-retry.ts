export function isRetryableTransactionError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && ((error as { code?: unknown }).code === '40P01' || (error as { code?: unknown }).code === '40001');
}
