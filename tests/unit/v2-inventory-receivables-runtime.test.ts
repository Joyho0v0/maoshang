import { describe, expect, it } from 'vitest';
import { DomainProblemError } from '../../apps/api/src/common/http/domain-error.js';
import { V2Controller, inventoryReservationVisible, projectV2Problem } from '../../apps/api/src/modules/v2/v2.controller.js';
import type { AuthorizationPrincipal } from '../../apps/api/src/modules/identity/domain/authz.js';

const request = {
  url: '/api/v2/inventory/operations/00000000-0000-4000-8000-000000000921/reverse',
  headers: { 'x-request-id': '00000000-0000-4000-8000-000000000922' },
  params: { operationId: '00000000-0000-4000-8000-000000000921' },
} as never;

const scopedPrincipal = (inventory: { scopeType: 'OWN' | 'GROUP_SET' | 'ALL_ORG'; groupIds: string[] }, order: { scopeType: 'OWN' | 'GROUP_SET' | 'ALL_ORG'; groupIds: string[] }): AuthorizationPrincipal => ({
  userId: '00000000-0000-4000-8000-000000000923',
  organizationId: '00000000-0000-4000-8000-000000000924',
  status: 'ACTIVE',
  permissions: new Set(['inventory.read']),
  scopes: new Map([
    ['INVENTORY', { resourceType: 'INVENTORY', ...inventory }],
    ['ORDER', { resourceType: 'ORDER', ...order }],
  ]),
  authzVersion: 1,
  sessionEpoch: 1,
});

describe('Gate 4 v2 inventory and receivables route surface', () => {
  it('registers every frozen inventory and payment operation on the owning controller', () => {
    const methods = [
      'listInventoryBalances', 'listInventoryMovements', 'listInventoryReservations', 'getInventoryReservation',
      'releaseInventoryReservation', 'issueInventoryReservation', 'listSimpleInventoryObservations',
      'createSimpleInventoryObservation', 'getSimpleInventoryObservation', 'getInventoryOperation',
      'createInitialReceipt', 'createInventoryReceipt', 'createInventoryAdjustment', 'reverseInventoryOperation',
      'listPayments', 'createPayment', 'getPayment', 'attachPaymentProof', 'submitPaymentReview',
      'reviewPayment', 'reversePayment',
    ] as const;
    for (const method of methods) expect(typeof V2Controller.prototype[method]).toBe('function');
  });

  it('projects v2 terminal problems into the frozen typed Problem409 union', () => {
    const version = projectV2Problem(new DomainProblemError('VERSION_CONFLICT', 409, {
      currentVersion: 2,
      currentEtag: '"v2"',
      resourceHref: '/api/v1/inventory/operations/00000000-0000-4000-8000-000000000921',
    }), request);
    expect(version.problem).toMatchObject({ code: 'VERSION_CONFLICT', retryable: false, meta: { kind: 'VERSION_CONFLICT', resourceHref: '/api/v2/inventory/operations/00000000-0000-4000-8000-000000000921' } });

    const file = projectV2Problem(new DomainProblemError('FILE_NOT_READY', 409, {
      fileId: '00000000-0000-4000-8000-000000000925', state: 'SCANNING', statusHref: '/api/v1/files/00000000-0000-4000-8000-000000000925',
    }), request);
    expect(file.problem).toMatchObject({ code: 'FILE_NOT_READY', retryable: true, meta: { kind: 'FILE_NOT_READY', statusHref: '/api/v2/files/00000000-0000-4000-8000-000000000925' } });

    const reversal = projectV2Problem(new DomainProblemError('REVERSAL_NOT_ALLOWED', 409, {
      operationId: '00000000-0000-4000-8000-000000000921', operationType: 'RESERVATION', currentStatus: 'POSTED',
    }), request);
    expect(reversal.problem).toMatchObject({ code: 'STATE_CONFLICT', retryable: false, meta: { kind: 'STATE_CONFLICT', resourceType: 'INVENTORY_OPERATION', resourceId: '00000000-0000-4000-8000-000000000921' } });

    const legacyResource = projectV2Problem(new DomainProblemError('STATE_CONFLICT', 409, {
      resourceType: 'INVENTORY_BALANCE', resourceId: '00000000-0000-4000-8000-000000000926', currentState: 'INSUFFICIENT_AVAILABLE',
    }), request);
    expect(legacyResource.problem).toMatchObject({ code: 'STATE_CONFLICT', meta: { kind: 'STATE_CONFLICT', resourceType: 'INVENTORY_OPERATION', resourceId: '00000000-0000-4000-8000-000000000926' } });
  });

  it('requires an explicit Inventory grant and intersects it with Order visibility', () => {
    const groupA = '00000000-0000-4000-8000-000000000926';
    const groupB = '00000000-0000-4000-8000-000000000927';
    const principal = scopedPrincipal({ scopeType: 'GROUP_SET', groupIds: [groupA] }, { scopeType: 'ALL_ORG', groupIds: [] });
    expect(inventoryReservationVisible(principal, { organizationId: principal.organizationId, ownerUserId: '00000000-0000-4000-8000-000000000928', businessGroupId: groupA })).toBe(true);
    expect(inventoryReservationVisible(principal, { organizationId: principal.organizationId, ownerUserId: '00000000-0000-4000-8000-000000000928', businessGroupId: groupB })).toBe(false);
    expect(inventoryReservationVisible(scopedPrincipal({ scopeType: 'GROUP_SET', groupIds: [] }, { scopeType: 'ALL_ORG', groupIds: [] }), { organizationId: principal.organizationId, ownerUserId: '00000000-0000-4000-8000-000000000928', businessGroupId: groupA })).toBe(false);
  });
});
