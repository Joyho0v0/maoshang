import { describe, expect, it, vi } from 'vitest';
import type { AuthorizationPrincipal } from '../../../apps/api/src/modules/identity/domain/authz.js';
import type { DeliveryDetailApi } from '../../../apps/api/src/modules/operations/delivery/application/delivery-read.ports.js';
import { DeliveryProgressService } from '../../../apps/api/src/modules/operations/delivery/application/delivery-progress.service.js';

const organizationId = '00000000-0000-4000-8000-000000000001';
const deliveryId = '00000000-0000-4000-8000-000000000002';
const principal = {
  userId: '00000000-0000-4000-8000-000000000003',
  organizationId,
  status: 'ACTIVE',
  permissions: new Set(['delivery.progress']),
  scopes: new Map([['DELIVERY', { resourceType: 'DELIVERY', scopeType: 'ALL_ORG', groupIds: [] }]]),
} as unknown as AuthorizationPrincipal;
const detail = { id: deliveryId, organizationId, version: 2 } as unknown as DeliveryDetailApi;

function makeService() {
  const store = {
    start: vi.fn().mockResolvedValue(detail),
    complete: vi.fn().mockResolvedValue(detail),
    skip: vi.fn().mockResolvedValue(detail),
    readCurrentProgressAuthorized: vi.fn(),
    authorizeProgressDelivery: vi.fn(),
  };
  return { service: new DeliveryProgressService(store), store };
}

const commandBase = {
  client: {} as never, principal, sessionToken: 'session', deliveryId, expectedVersion: 1,
  requestId: 'request', commandId: 'command',
};

describe('DeliveryProgressService text boundaries', () => {
  it('accepts complete location and note values allowed by the nullable length contract', async () => {
    const { service, store } = makeService();
    await expect(service.complete({
      ...commandBase, milestoneCode: 'SHIPPED', body: { actualAt: '2026-12-04T10:00:00Z', location: ' ', note: '\t' },
    })).resolves.toBe(detail);
    await expect(service.complete({
      ...commandBase, milestoneCode: 'SHIPPED', body: { actualAt: '2026-12-04T10:00:00Z', location: null, note: null },
    })).resolves.toBe(detail);
    await expect(service.complete({
      ...commandBase, milestoneCode: 'SHIPPED', body: { actualAt: '2026-12-04T10:00:00Z' },
    })).resolves.toBe(detail);
    expect(() => service.complete({
      ...commandBase, milestoneCode: 'SHIPPED', body: { actualAt: '2026-12-04T10:00:00Z', note: '' },
    })).toThrow(expect.objectContaining({ status: 400, code: 'VALIDATION_FAILED' }));
    expect(store.complete).toHaveBeenCalledTimes(3);
  });

  it('keeps the nonblank rules for start notes and skip reasons', async () => {
    const { service, store } = makeService();
    expect(() => service.start({ ...commandBase, body: { note: '  ' } })).toThrow(expect.objectContaining({ status: 400, code: 'VALIDATION_FAILED' }));
    expect(() => service.skip({ ...commandBase, milestoneCode: 'SHIPPED', body: { reason: '  ' } })).toThrow(expect.objectContaining({ status: 400, code: 'VALIDATION_FAILED' }));
    expect(store.start).not.toHaveBeenCalled();
    expect(store.skip).not.toHaveBeenCalled();
  });
});
