import type { QueryClient } from '@tanstack/vue-query';

export type InventoryListTab = 'balances' | 'movements' | 'reservations' | 'observations';

export interface V2CacheInvalidation {
  readonly queryKey: readonly unknown[];
  readonly exact?: boolean;
}

export interface ReservationMutationCacheContext {
  readonly reservationId: string;
  readonly operationId?: string;
  readonly orderId?: string;
  readonly paymentId?: string;
}

export interface OperationMutationCacheContext {
  readonly operationId: string;
  readonly reservationId?: string;
}

export interface PaymentMutationCacheContext {
  readonly paymentId: string;
  readonly orderId?: string;
}

export function inventoryListQueryKey(tab: InventoryListTab, options: unknown): readonly unknown[] {
  return ['v2', 'inventory', tab, 'list', options];
}

export function paymentListQueryKey(options: unknown): readonly unknown[] {
  return ['v2', 'payments', 'list', options];
}

export function reservationQueryKey(reservationId: string): readonly unknown[] {
  return ['v2', 'inventory', 'reservation', reservationId];
}

export function operationQueryKey(operationId: string): readonly unknown[] {
  return ['v2', 'inventory', 'operation', operationId];
}

export function paymentQueryKey(paymentId: string): readonly unknown[] {
  return ['v2', 'payments', 'detail', paymentId];
}

export function reservationMutationInvalidations(context: ReservationMutationCacheContext): readonly V2CacheInvalidation[] {
  return [
    { queryKey: reservationQueryKey(context.reservationId), exact: true },
    { queryKey: ['v2', 'inventory', 'reservations', 'list'] },
    { queryKey: ['v2', 'inventory', 'balances', 'list'] },
    { queryKey: ['v2', 'inventory', 'movements', 'list'] },
    ...(context.operationId === undefined ? [] : [{ queryKey: operationQueryKey(context.operationId), exact: true }]),
    ...(context.orderId === undefined ? [] : [{ queryKey: ['order', context.orderId], exact: true }]),
    ...(context.paymentId === undefined ? [] : [
      { queryKey: ['v2', 'payments', 'list'] },
      { queryKey: paymentQueryKey(context.paymentId), exact: true },
    ]),
  ];
}

export function operationMutationInvalidations(context: OperationMutationCacheContext): readonly V2CacheInvalidation[] {
  return [
    { queryKey: operationQueryKey(context.operationId), exact: true },
    { queryKey: ['v2', 'inventory', 'balances', 'list'] },
    { queryKey: ['v2', 'inventory', 'movements', 'list'] },
    ...(context.reservationId === undefined ? [] : [
      { queryKey: ['v2', 'inventory', 'reservations', 'list'] },
      { queryKey: reservationQueryKey(context.reservationId), exact: true },
    ]),
  ];
}

export function paymentMutationInvalidations(context: PaymentMutationCacheContext): readonly V2CacheInvalidation[] {
  return [
    { queryKey: ['v2', 'payments', 'list'] },
    { queryKey: paymentQueryKey(context.paymentId), exact: true },
    ...(context.orderId === undefined ? [] : [{ queryKey: ['order', context.orderId], exact: true }]),
    { queryKey: ['v2', 'inventory', 'reservations', 'list'] },
    { queryKey: ['v2', 'inventory', 'reservation'] },
    { queryKey: ['v2', 'inventory', 'balances', 'list'] },
    { queryKey: ['v2', 'inventory', 'movements', 'list'] },
  ];
}

export async function invalidateV2Queries(
  queryClient: Pick<QueryClient, 'invalidateQueries'>,
  invalidations: readonly V2CacheInvalidation[],
): Promise<void> {
  await Promise.all(invalidations.map(({ queryKey, exact }) => queryClient.invalidateQueries({
    queryKey,
    ...(exact === undefined ? {} : { exact }),
  })));
}
