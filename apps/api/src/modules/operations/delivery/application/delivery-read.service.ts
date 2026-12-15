import type { AuthorizationPrincipal } from '../../../identity/domain/authz.js';
import { DomainProblemError } from '../../../../common/http/domain-error.js';
import type { DeliveryActivityPageApi, DeliveryActivityQuery, DeliveryDetailApi, DeliveryListQuery, DeliveryPageApi, DeliveryReadStore } from './delivery-read.ports.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class DeliveryReadService {
  constructor(private readonly store: DeliveryReadStore) {
    if (store === null || typeof store !== 'object' || typeof store.getDelivery !== 'function') {
      throw internalError();
    }
  }

  async getDelivery(principal: AuthorizationPrincipal, deliveryId: string): Promise<DeliveryDetailApi> {
    const scope = assertDeliveryRead(principal);
    if (!UUID.test(deliveryId)) throw new DomainProblemError('VALIDATION_FAILED', 400);
    const normalizedDeliveryId = deliveryId.toLowerCase();
    if (scope.scopeType === 'GROUP_SET' && scope.groupIds.length === 0) throw notFound();

    const detail = await this.store.getDelivery(principal, normalizedDeliveryId);
    if (detail === undefined) throw notFound();
    if (detail === null || detail.id !== normalizedDeliveryId || detail.organizationId !== principal.organizationId) {
      throw internalError();
    }
    return detail;
  }

  async getOrderDelivery(principal: AuthorizationPrincipal, orderId: string): Promise<DeliveryDetailApi> {
    const scope = assertDeliveryRead(principal);
    if (!UUID.test(orderId)) throw new DomainProblemError('VALIDATION_FAILED', 400);
    if (scope.scopeType === 'GROUP_SET' && scope.groupIds.length === 0) throw notFound();
    if (typeof this.store.getOrderDelivery !== 'function') throw internalError();
    const normalizedOrderId = orderId.toLowerCase();
    const detail = await this.store.getOrderDelivery(principal, normalizedOrderId);
    if (detail === undefined) throw notFound();
    if (detail === null || detail.organizationId !== principal.organizationId || detail.order.visibility !== 'VISIBLE' || detail.order.id !== normalizedOrderId) throw internalError();
    return detail;
  }

  async listDeliveryActivity(principal: AuthorizationPrincipal, deliveryId: string, query: DeliveryActivityQuery): Promise<DeliveryActivityPageApi> {
    const scope = assertDeliveryRead(principal);
    if (!UUID.test(deliveryId)) throw new DomainProblemError('VALIDATION_FAILED', 400);
    if (scope.scopeType === 'GROUP_SET' && scope.groupIds.length === 0) throw notFound();
    if (typeof this.store.listDeliveryActivity !== 'function') throw internalError();
    const page = await this.store.listDeliveryActivity(principal, deliveryId.toLowerCase(), query);
    if (page === undefined) throw notFound();
    return page;
  }

  async listDeliveries(principal: AuthorizationPrincipal, query: DeliveryListQuery): Promise<DeliveryPageApi> {
    assertDeliveryRead(principal);
    if (typeof this.store.listDeliveries !== 'function') throw internalError();
    return this.store.listDeliveries(principal, query);
  }
}

function assertDeliveryRead(principal: AuthorizationPrincipal) {
  if (principal === null || principal === undefined) throw new DomainProblemError('AUTHENTICATION_REQUIRED', 401);
  if (principal.status !== 'ACTIVE' || !principal.permissions?.has('delivery.read')) throw new DomainProblemError('PERMISSION_DENIED', 403);
  const scope = principal.scopes?.get('DELIVERY');
  if (scope === undefined || scope.resourceType !== 'DELIVERY') throw new DomainProblemError('PERMISSION_DENIED', 403);
  return scope;
}

function notFound(): DomainProblemError { return new DomainProblemError('RESOURCE_NOT_FOUND', 404); }

function internalError(): DomainProblemError {
  return new DomainProblemError('INTERNAL_ERROR', 500);
}
