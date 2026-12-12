import type { components } from '../../../../packages/contracts/openapi/v2/review/2.2.0-review/types';

import { pageStateForError, toDomainApiError, type DomainPageState } from './domain-api';
import { stage9QueryKey } from './stage9-cache';
import { createStage9Request } from './stage9-contract';
import { stableStringify } from './security';
import { SessionEpochChangedError, type SessionRuntime } from './session-runtime';
import type { SessionIdentity, SessionSnapshot } from './types';

export type DeliveryV2 = components['schemas']['DeliveryV2'];

export interface DeliveryReadApi {
  getDelivery(deliveryId: string): Promise<DeliveryV2>;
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

export function createDeliveryReadApi(runtime: Pick<SessionRuntime, 'request' | 'snapshot'>): DeliveryReadApi {
  return {
    async getDelivery(deliveryId): Promise<DeliveryV2> {
      const context = deliveryReadSessionContext(runtime.snapshot);
      if (context === undefined) throw new SessionEpochChangedError();
      const assertCurrentAccess = () => {
        const current = deliveryReadSessionContext(runtime.snapshot);
        if (current === undefined
          || current.sessionEpoch !== context.sessionEpoch
          || current.scopeFingerprint !== context.scopeFingerprint
          || current.authzVersion !== context.authzVersion) {
          throw new SessionEpochChangedError();
        }
      };
      assertCurrentAccess();
      const response = await runtime.request<DeliveryV2>(createStage9Request('getDeliveryV2', {
        pathParams: { deliveryId },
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
