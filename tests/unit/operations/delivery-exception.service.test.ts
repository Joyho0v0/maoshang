import { describe, expect, it, vi } from 'vitest';
import type { AuthorizationPrincipal } from '../../../apps/api/src/modules/identity/domain/authz.js';
import type { DeliveryDetailApi } from '../../../apps/api/src/modules/operations/delivery/application/delivery-read.ports.js';
import { DeliveryExceptionService } from '../../../apps/api/src/modules/operations/delivery/application/delivery-exception.service.js';

const organizationId = '00000000-0000-4000-8000-000000000001';
const deliveryId = '00000000-0000-4000-8000-000000000002';
const principal = {
  userId: '00000000-0000-4000-8000-000000000003',
  organizationId,
  status: 'ACTIVE',
  permissions: new Set(['delivery.exception']),
  scopes: new Map([['DELIVERY', { resourceType: 'DELIVERY', scopeType: 'ALL_ORG', groupIds: [] }]]),
} as unknown as AuthorizationPrincipal;
const detail = { id: deliveryId, organizationId } as unknown as DeliveryDetailApi;

function serviceWithStore() {
  const store = {
    reportException: vi.fn().mockResolvedValue(detail),
    resolveException: vi.fn().mockResolvedValue(detail),
  };
  return { service: new DeliveryExceptionService(store as never), store };
}

describe('DeliveryExceptionService text boundaries', () => {
  it('accepts supplementary Unicode text within the contract code point limits', async () => {
    const { service, store } = serviceWithStore();
    const summary = '🚚'.repeat(129);
    const details = '📦'.repeat(2049);
    const resolution = '🧭'.repeat(1025);

    await expect(service.reportException({
      client: {} as never, principal, sessionToken: 'session', deliveryId, expectedVersion: 1,
      body: { category: 'DELAY', severity: 'HIGH', summary, details }, requestId: 'request', commandId: 'command',
    })).resolves.toBe(detail);
    await expect(service.resolveException({
      client: {} as never, principal, sessionToken: 'session', deliveryId,
      exceptionId: '00000000-0000-4000-8000-000000000004', expectedVersion: 1,
      body: { resolution }, requestId: 'request', commandId: 'command',
    })).resolves.toBe(detail);

    expect(store.reportException).toHaveBeenCalledWith(expect.objectContaining({ body: { category: 'DELAY', severity: 'HIGH', summary, details } }));
    expect(store.resolveException).toHaveBeenCalledWith(expect.objectContaining({ body: { resolution } }));
  });

  it('rejects whitespace-only and over-limit text before calling the store', async () => {
    const { service, store } = serviceWithStore();
    const report = (summary: string, details?: string) => service.reportException({
      client: {} as never, principal, sessionToken: 'session', deliveryId, expectedVersion: 1,
      body: { category: 'DELAY', severity: 'HIGH', summary, ...(details === undefined ? {} : { details }) },
      requestId: 'request', commandId: 'command',
    });
    const resolve = (resolution: string) => service.resolveException({
      client: {} as never, principal, sessionToken: 'session', deliveryId,
      exceptionId: '00000000-0000-4000-8000-000000000004', expectedVersion: 1,
      body: { resolution }, requestId: 'request', commandId: 'command',
    });

    await expect(report(' \u2003 ')).rejects.toMatchObject({ status: 400, code: 'VALIDATION_FAILED' });
    await expect(report('valid', ' \u2003 ')).rejects.toMatchObject({ status: 400, code: 'VALIDATION_FAILED' });
    await expect(report('🚚'.repeat(257))).rejects.toMatchObject({ status: 400, code: 'VALIDATION_FAILED' });
    await expect(report('valid', '📦'.repeat(4097))).rejects.toMatchObject({ status: 400, code: 'VALIDATION_FAILED' });
    await expect(resolve('🧭'.repeat(2049))).rejects.toMatchObject({ status: 400, code: 'VALIDATION_FAILED' });

    expect(store.reportException).not.toHaveBeenCalled();
    expect(store.resolveException).not.toHaveBeenCalled();
  });
});
