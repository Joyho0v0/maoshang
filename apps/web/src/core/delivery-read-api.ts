import type { components } from '../../../../packages/contracts/openapi/v2/review/2.2.0-review/types';

import { pageStateForError, toDomainApiError, type DomainPageState } from './domain-api';
import { stage9QueryKey } from './stage9-cache';
import { createStage9Request, type ReadInput } from './stage9-contract';
import { stableStringify } from './security';
import { SessionEpochChangedError, type SessionRuntime } from './session-runtime';
import type { SessionIdentity, SessionSnapshot } from './types';

export type DeliveryV2 = components['schemas']['DeliveryV2'];
export type DeliveryPageV2 = components['schemas']['DeliveryPageV2'];
export type DeliveryActivityPageV2 = components['schemas']['ActivityPageV2'];
export type DeliveryListQuery = NonNullable<ReadInput<'listDeliveriesV2'>['query']>;
export type DeliveryActivityQuery = NonNullable<ReadInput<'listDeliveryActivityV2'>['query']>;
export type DeliveryActivityAccess = Pick<DeliveryV2, 'id' | 'capabilities'>;

export interface DeliveryReadApi {
  getDelivery(deliveryId: string): Promise<DeliveryV2>;
  getOrderDelivery(orderId: string): Promise<DeliveryV2>;
  listDeliveries(query?: DeliveryListQuery): Promise<DeliveryPageV2>;
  listDeliveryActivity(delivery: DeliveryActivityAccess, query?: DeliveryActivityQuery): Promise<DeliveryActivityPageV2>;
}

export interface DeliveryReadSessionContext {
  readonly sessionEpoch: number;
  readonly scopeFingerprint: string;
  readonly authzVersion: number;
}

export const DELIVERY_READ_API_KEY = Symbol('delivery-read-api');

export function deliveryReadSessionContext(snapshot: SessionSnapshot): DeliveryReadSessionContext | undefined {
  if (snapshot.status !== 'authenticated' || snapshot.identity === undefined) return undefined;
  if (!snapshot.identity.capabilities.includes('delivery.read')) return undefined;
  return {
    sessionEpoch: snapshot.epoch,
    scopeFingerprint: deliveryReadScopeFingerprint(snapshot.identity),
    authzVersion: snapshot.identity.authzVersion,
  };
}

export function deliveryReadScopeFingerprint(identity: Pick<SessionIdentity, 'organizationId' | 'scopeSummary'>): string {
  return stableStringify({
    organizationId: identity.organizationId,
    scopeSummary: identity.scopeSummary,
  });
}

export function deliveryReadQueryKey(deliveryId: string, context: DeliveryReadSessionContext): readonly unknown[] {
  return [
    ...stage9QueryKey('deliveries:detail', {
      operation: 'getDeliveryV2',
      resourceId: deliveryId,
      scopeFingerprint: context.scopeFingerprint,
      authzVersion: context.authzVersion,
    }),
    context.sessionEpoch,
  ];
}

export function orderDeliveryQueryKey(orderId: string, context: DeliveryReadSessionContext): readonly unknown[] {
  return [
    ...stage9QueryKey('orders:delivery', {
      operation: 'getOrderDeliveryV2',
      orderId,
      scopeFingerprint: context.scopeFingerprint,
      authzVersion: context.authzVersion,
    }),
    context.sessionEpoch,
  ];
}

export function deliveryActivityReadContext(
  snapshot: SessionSnapshot,
  delivery: DeliveryActivityAccess,
): DeliveryReadSessionContext | undefined {
  const context = deliveryReadSessionContext(snapshot);
  return context !== undefined && delivery.capabilities.includes('delivery.readActivity') ? context : undefined;
}

export function deliveryActivityQueryKey(
  deliveryId: string,
  query: DeliveryActivityQuery,
  context: DeliveryReadSessionContext,
): readonly unknown[] {
  return [
    ...stage9QueryKey('deliveries:activity', {
      operation: 'listDeliveryActivityV2',
      resourceId: deliveryId,
      ...(query['page[after]'] === undefined ? {} : { cursor: query['page[after]'] }),
      ...(query['page[size]'] === undefined ? {} : { pageSize: query['page[size]'] }),
      ...(query.sort === undefined ? {} : { sort: query.sort }),
      scopeFingerprint: context.scopeFingerprint,
      authzVersion: context.authzVersion,
    }),
    context.sessionEpoch,
  ];
}

export function deliveryListQueryKey(
  query: DeliveryListQuery,
  context: DeliveryReadSessionContext,
): readonly unknown[] {
  return [
    ...stage9QueryKey('deliveries:list', {
      operation: 'listDeliveriesV2',
      ...(query['page[after]'] === undefined ? {} : { cursor: query['page[after]'] }),
      ...(query['page[size]'] === undefined ? {} : { pageSize: query['page[size]'] }),
      filters: Object.fromEntries(Object.entries(query).filter(([key]) => key.startsWith('filter['))),
      ...(query.sort === undefined ? {} : { sort: query.sort }),
      scopeFingerprint: context.scopeFingerprint,
      authzVersion: context.authzVersion,
    }),
    context.sessionEpoch,
  ];
}

function assertCurrentDeliveryAccess(
  runtime: Pick<SessionRuntime, 'snapshot'>,
  expected: DeliveryReadSessionContext,
): void {
  const current = deliveryReadSessionContext(runtime.snapshot);
  if (current === undefined
    || current.sessionEpoch !== expected.sessionEpoch
    || current.scopeFingerprint !== expected.scopeFingerprint
    || current.authzVersion !== expected.authzVersion) {
    throw new SessionEpochChangedError();
  }
}

export function createDeliveryReadApi(runtime: Pick<SessionRuntime, 'request' | 'snapshot'>): DeliveryReadApi {
  return {
    async getDelivery(deliveryId): Promise<DeliveryV2> {
      const context = deliveryReadSessionContext(runtime.snapshot);
      if (context === undefined) throw new SessionEpochChangedError();
      const assertCurrentAccess = () => assertCurrentDeliveryAccess(runtime, context);
      assertCurrentAccess();
      const response = await runtime.request<DeliveryV2>(createStage9Request('getDeliveryV2', {
        pathParams: { deliveryId },
      }), assertCurrentAccess);
      assertCurrentAccess();
      return response.data;
    },
    async getOrderDelivery(orderId): Promise<DeliveryV2> {
      const context = deliveryReadSessionContext(runtime.snapshot);
      if (context === undefined) throw new SessionEpochChangedError();
      const assertCurrentAccess = () => assertCurrentDeliveryAccess(runtime, context);
      assertCurrentAccess();
      const response = await runtime.request<DeliveryV2>(createStage9Request('getOrderDeliveryV2', {
        pathParams: { orderId },
      }), assertCurrentAccess);
      assertCurrentAccess();
      return response.data;
    },
    async listDeliveries(query = {}): Promise<DeliveryPageV2> {
      const context = deliveryReadSessionContext(runtime.snapshot);
      if (context === undefined) throw new SessionEpochChangedError();
      const assertCurrentAccess = () => assertCurrentDeliveryAccess(runtime, context);
      assertCurrentAccess();
      const response = await runtime.request<DeliveryPageV2>(createStage9Request('listDeliveriesV2', { query }), assertCurrentAccess);
      assertCurrentAccess();
      return response.data;
    },
    async listDeliveryActivity(delivery, query = {}): Promise<DeliveryActivityPageV2> {
      const context = deliveryActivityReadContext(runtime.snapshot, delivery);
      if (context === undefined) throw new SessionEpochChangedError();
      const assertCurrentAccess = () => {
        assertCurrentDeliveryAccess(runtime, context);
        if (!delivery.capabilities.includes('delivery.readActivity')) throw new SessionEpochChangedError();
      };
      assertCurrentAccess();
      const response = await runtime.request<DeliveryActivityPageV2>(createStage9Request('listDeliveryActivityV2', {
        pathParams: { deliveryId: delivery.id },
        query,
      }), assertCurrentAccess);
      assertCurrentAccess();
      return response.data;
    },
  };
}

export function deliveryPageStateForError(error: unknown): DomainPageState {
  if (toDomainApiError(error).problem.status === 404) return 'empty';
  return pageStateForError(error);
}
