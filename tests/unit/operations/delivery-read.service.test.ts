import { describe, expect, it, vi } from 'vitest';
import { DomainProblemError } from '../../../apps/api/src/common/http/domain-error.js';
import type { AuthorizationPrincipal, DataScopeGrant } from '../../../apps/api/src/modules/identity/domain/authz.js';
import { DeliveryReadService } from '../../../apps/api/src/modules/operations/delivery/application/delivery-read.service.js';
import type { DeliveryDetailApi, DeliveryReadStore } from '../../../apps/api/src/modules/operations/delivery/application/delivery-read.ports.js';
import { v2OperationForRequest } from '../../../apps/api/src/modules/v2/v2-contract.js';

const deliveryId = '11111111-1111-4111-8111-111111111111';
const organizationId = '22222222-2222-4222-8222-222222222222';
const userId = '33333333-3333-4333-8333-333333333333';

function principal(options: { permission?: boolean; scope?: DataScopeGrant } = {}): AuthorizationPrincipal {
  const scopes = new Map<string, DataScopeGrant>();
  if (options.scope !== undefined) scopes.set('DELIVERY', options.scope);
  return {
    userId,
    organizationId,
    status: 'ACTIVE',
    permissions: new Set(options.permission === false ? [] : ['delivery.read']),
    scopes,
    authzVersion: 1,
    sessionEpoch: 1,
  };
}

function response(): DeliveryDetailApi {
  return {
    id: deliveryId,
    organizationId,
    order: { visibility: 'REDACTED', type: 'ORDER', id: null, label: null, href: null },
    owner: null,
    ownerGroup: { visibility: 'REDACTED', id: null, label: null },
    status: 'PLANNED',
    currentMilestone: 'FOB_COMPLETED',
    milestones: [],
    openExceptions: [],
    evidence: [],
    capabilities: [],
    allowedTransitions: [],
    audit: {
      createdBy: { visibility: 'REDACTED', id: null, label: null },
      createdAt: '2026-12-12T00:00:00.000Z',
      updatedBy: { visibility: 'REDACTED', id: null, label: null },
      updatedAt: '2026-12-12T00:00:00.000Z',
    },
    version: 1,
  };
}

function storeReturning(value: DeliveryDetailApi | undefined): DeliveryReadStore & { getDelivery: ReturnType<typeof vi.fn>; listDeliveries: ReturnType<typeof vi.fn> } {
  return {
    getDelivery: vi.fn(async () => value),
    listDeliveries: vi.fn(async () => ({ data: [], page: { hasNext: false, nextCursor: null } })),
  };
}

async function rejected(work: () => Promise<unknown>): Promise<unknown> {
  try {
    await work();
  } catch (error) {
    return error;
  }
  throw new Error('Expected the Delivery read to reject.');
}

describe('Delivery read service', () => {
  it('resolves listDeliveriesV2 only in the signed local business profile', () => {
    const request = {
      method: 'GET',
      url: '/api/v2/deliveries',
      routeOptions: { url: '/api/v2/deliveries' },
    };

    expect(v2OperationForRequest(request as never, 'JOYHO40_LOCAL')?.operationId).toBe('listDeliveriesV2');
    expect(v2OperationForRequest(request as never, 'FORMAL_V2')).toBeUndefined();
  });

  it('requires delivery.read and a DELIVERY grant before listing', async () => {
    const store = storeReturning(response());
    const service = new DeliveryReadService(store);
    const denied = await rejected(() => service.listDeliveries(principal({ permission: false }), {}));
    expect(denied).toMatchObject({ code: 'PERMISSION_DENIED', status: 403 });
    const missingScope = await rejected(() => service.listDeliveries(principal(), {}));
    expect(missingScope).toMatchObject({ code: 'PERMISSION_DENIED', status: 403 });
  });

  it('delegates an empty GROUP_SET so the store can validate the cursor before returning an empty page', async () => {
    const store = storeReturning(response());
    const service = new DeliveryReadService(store);
    await expect(service.listDeliveries(principal({ scope: { resourceType: 'DELIVERY', scopeType: 'GROUP_SET', groupIds: [] } }), {}))
      .resolves.toEqual({ data: [], page: { hasNext: false, nextCursor: null } });
    expect(store.listDeliveries).toHaveBeenCalledWith(
      expect.objectContaining({ scopes: expect.any(Map) }),
      {},
    );
  });

  it('delegates listing to the scoped store for a non-empty grant', async () => {
    const store = storeReturning(response());
    const service = new DeliveryReadService(store);
    const query = { size: 10, sort: '-updatedAt,-id' };
    const current = principal({ scope: { resourceType: 'DELIVERY', scopeType: 'ALL_ORG', groupIds: [] } });

    await expect(service.listDeliveries(current, query)).resolves.toEqual({ data: [], page: { hasNext: false, nextCursor: null } });
    expect(store.listDeliveries).toHaveBeenCalledWith(current, query);
  });

  it('resolves the signed local detail contract without exposing it in the formal profile', () => {
    const request = {
      method: 'GET',
      url: `/api/v2/deliveries/${deliveryId}`,
      routeOptions: { url: '/api/v2/deliveries/:deliveryId' },
    };

    expect(v2OperationForRequest(request as never, 'JOYHO40_LOCAL')?.operationId).toBe('getDeliveryV2');
    expect(v2OperationForRequest(request as never, 'FORMAL_V2')).toBeUndefined();
  });

  it('requires the active session capability before reading the resource', async () => {
    const store = storeReturning(response());
    const service = new DeliveryReadService(store);

    const error = await rejected(() => service.getDelivery(principal({ permission: false }), deliveryId));

    expect(error).toMatchObject({ code: 'PERMISSION_DENIED', status: 403 });
    expect(store.getDelivery).not.toHaveBeenCalled();
  });

  it('requires a DELIVERY scope grant after delivery.read', async () => {
    const store = storeReturning(response());
    const service = new DeliveryReadService(store);

    const error = await rejected(() => service.getDelivery(principal(), deliveryId));

    expect(error).toMatchObject({ code: 'PERMISSION_DENIED', status: 403 });
    expect(store.getDelivery).not.toHaveBeenCalled();
  });

  it('returns the complete read projection from the scoped store', async () => {
    const value = response();
    const store = storeReturning(value);
    const service = new DeliveryReadService(store);

    await expect(service.getDelivery(principal({ scope: { resourceType: 'DELIVERY', scopeType: 'ALL_ORG', groupIds: [] } }), deliveryId)).resolves.toBe(value);

    expect(store.getDelivery).toHaveBeenCalledTimes(1);
    expect(store.getDelivery).toHaveBeenCalledWith(expect.objectContaining({ organizationId, userId }), deliveryId);
  });

  it('uses the same hidden 404 for a missing or out-of-scope Delivery', async () => {
    const store = storeReturning(undefined);
    const service = new DeliveryReadService(store);

    const error = await rejected(() => service.getDelivery(
      principal({ scope: { resourceType: 'DELIVERY', scopeType: 'OWN', groupIds: [] } }),
      deliveryId,
    ));

    expect(error).toBeInstanceOf(DomainProblemError);
    expect(error).toMatchObject({ code: 'RESOURCE_NOT_FOUND', status: 404 });
  });

  it('rejects a malformed identifier before querying the store', async () => {
    const store = storeReturning(response());
    const service = new DeliveryReadService(store);

    const error = await rejected(() => service.getDelivery(
      principal({ scope: { resourceType: 'DELIVERY', scopeType: 'ALL_ORG', groupIds: [] } }),
      'not-a-uuid',
    ));

    expect(error).toMatchObject({ code: 'VALIDATION_FAILED', status: 400 });
    expect(store.getDelivery).not.toHaveBeenCalled();
  });

  it('accepts UUID syntax without restricting the version nibble', async () => {
    const store = storeReturning(undefined);
    const service = new DeliveryReadService(store);
    const uuidV7 = '018f47c0-7b5b-7cc5-ae8d-123456789abc';

    const error = await rejected(() => service.getDelivery(
      principal({ scope: { resourceType: 'DELIVERY', scopeType: 'ALL_ORG', groupIds: [] } }),
      uuidV7,
    ));

    expect(error).toMatchObject({ code: 'RESOURCE_NOT_FOUND', status: 404 });
    expect(store.getDelivery).toHaveBeenCalledWith(expect.anything(), uuidV7);
  });

  it('normalizes a valid uppercase UUID before querying and comparing the scoped row', async () => {
    const uppercaseId = 'AAAAAAAA-AAAA-4AAA-8AAA-AAAAAAAAAAAA';
    const lowercaseId = uppercaseId.toLowerCase();
    const value = { ...response(), id: lowercaseId };
    const store = storeReturning(value);
    const service = new DeliveryReadService(store);

    await expect(service.getDelivery(
      principal({ scope: { resourceType: 'DELIVERY', scopeType: 'ALL_ORG', groupIds: [] } }),
      uppercaseId,
    )).resolves.toEqual(value);

    expect(store.getDelivery).toHaveBeenCalledWith(expect.anything(), lowercaseId);
  });
});
