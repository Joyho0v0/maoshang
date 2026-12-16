import { describe, expect, it, vi } from 'vitest';
import type { Pool } from 'pg';
import { DomainProblemError } from '../../apps/api/src/common/http/domain-error.js';
import type { AuthorizationPrincipal } from '../../apps/api/src/modules/identity/domain/authz.js';
import { normalizeDeliveryListQuery, normalizeUtcTimestamp, PostgresDeliveryListStore } from '../../apps/api/src/modules/operations/delivery/infrastructure/postgres-delivery-list.store.js';
import type { FilesService } from '../../apps/api/src/modules/files/application/files.service.js';

const principal: AuthorizationPrincipal = {
  userId: '33333333-3333-4333-8333-333333333333',
  organizationId: '22222222-2222-4222-8222-222222222222',
  status: 'ACTIVE',
  permissions: new Set(['delivery.read']),
  scopes: new Map([['DELIVERY', { resourceType: 'DELIVERY', scopeType: 'GROUP_SET', groupIds: [] }]]),
  authzVersion: 1,
  sessionEpoch: 1,
};

describe('Postgres Delivery list validation', () => {
  it('normalizes fractional UTC timestamps to fixed six-digit microseconds', () => {
    expect(normalizeUtcTimestamp('2026-12-04T00:00:00Z')).toBe('2026-12-04T00:00:00.000000Z');
    expect(normalizeUtcTimestamp('2026-12-04T00:00:00.000001Z')).toBe('2026-12-04T00:00:00.000001Z');
    expect(normalizeUtcTimestamp('2026-12-04T00:00:00.1Z')).toBe('2026-12-04T00:00:00.100000Z');
    expect(normalizeUtcTimestamp('2026-12-04T00:00:00.100000Z')).toBe('2026-12-04T00:00:00.100000Z');
    expect(() => normalizeUtcTimestamp('2026-02-30T00:00:00Z')).toThrow(DomainProblemError);
  });

  it('canonicalizes UUID filters and order-insensitive filter sets for cursor binding', () => {
    expect(normalizeDeliveryListQuery({
      orderId: 'AAAAAAAA-AAAA-4AAA-8AAA-AAAAAAAAAAAA',
      groupIds: ['BBBBBBBB-BBBB-4BBB-8BBB-BBBBBBBBBBBB', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'],
      statuses: ['IN_PROGRESS', 'PLANNED'],
    })).toEqual({
      orderId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      groupIds: ['aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'],
      statuses: ['IN_PROGRESS', 'PLANNED'],
    });
  });

  it('validates a cursor against the empty current scope before returning an empty page without connecting', async () => {
    const connect = vi.fn();
    const store = new PostgresDeliveryListStore({ connect } as unknown as Pool, {} as FilesService);

    await expect(store.listDeliveries(principal, { after: 'invalid-cursor' })).rejects.toBeInstanceOf(DomainProblemError);
    await expect(store.listDeliveries(principal, { after: 'invalid-cursor' })).rejects.toMatchObject({ code: 'VALIDATION_FAILED', status: 400 });
    expect(connect).not.toHaveBeenCalled();
  });

  it('returns an empty first page for a valid empty scope without connecting', async () => {
    const connect = vi.fn();
    const store = new PostgresDeliveryListStore({ connect } as unknown as Pool, {} as FilesService);

    await expect(store.listDeliveries(principal, {})).resolves.toEqual({ data: [], page: { hasNext: false, nextCursor: null } });
    expect(connect).not.toHaveBeenCalled();
  });
});
