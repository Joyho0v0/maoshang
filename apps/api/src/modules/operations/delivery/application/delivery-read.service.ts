import type { AuthorizationPrincipal } from '../../../identity/domain/authz.js';
import { DomainProblemError } from '../../../../common/http/domain-error.js';
import type { DeliveryDetailApi, DeliveryListQuery, DeliveryPageApi, DeliveryReadStore } from './delivery-read.ports.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class DeliveryReadService {
  constructor(private readonly store: DeliveryReadStore) {
    if (store === null || typeof store !== 'object' || typeof store.getDelivery !== 'function') {
      throw internalError();
    }
  }

  async getDelivery(principal: AuthorizationPrincipal, deliveryId: string): Promise<DeliveryDetailApi> {
    if (principal === null || principal === undefined) throw new DomainProblemError('AUTHENTICATION_REQUIRED', 401);
    if (principal.status !== 'ACTIVE' || !principal.permissions?.has('delivery.read')) {
      throw new DomainProblemError('PERMISSION_DENIED', 403);
    }
    const scope = principal.scopes?.get('DELIVERY');
    if (scope === undefined || scope.resourceType !== 'DELIVERY') {
      throw new DomainProblemError('PERMISSION_DENIED', 403);
    }
    if (!UUID.test(deliveryId)) throw new DomainProblemError('VALIDATION_FAILED', 400);
    const normalizedDeliveryId = deliveryId.toLowerCase();
    if (scope.scopeType === 'GROUP_SET' && scope.groupIds.length === 0) {
      throw new DomainProblemError('RESOURCE_NOT_FOUND', 404);
    }

    const detail = await this.store.getDelivery(principal, normalizedDeliveryId);
    if (detail === undefined) throw new DomainProblemError('RESOURCE_NOT_FOUND', 404);
    if (detail === null || detail.id !== normalizedDeliveryId || detail.organizationId !== principal.organizationId) {
      throw internalError();
    }
    return detail;
  }

  async listDeliveries(principal: AuthorizationPrincipal, query: DeliveryListQuery): Promise<DeliveryPageApi> {
    if (principal === null || principal === undefined) throw new DomainProblemError('AUTHENTICATION_REQUIRED', 401);
    if (principal.status !== 'ACTIVE' || !principal.permissions?.has('delivery.read')) throw new DomainProblemError('PERMISSION_DENIED', 403);
    const scope = principal.scopes?.get('DELIVERY');
    if (scope === undefined || scope.resourceType !== 'DELIVERY') throw new DomainProblemError('PERMISSION_DENIED', 403);
    if (scope.scopeType === 'GROUP_SET' && scope.groupIds.length === 0) return { data: [], page: { hasNext: false, nextCursor: null } } as DeliveryPageApi;
    if (typeof this.store.listDeliveries !== 'function') throw internalError();
    return this.store.listDeliveries(principal, query);
  }
}

function internalError(): DomainProblemError {
  return new DomainProblemError('INTERNAL_ERROR', 500);
}
