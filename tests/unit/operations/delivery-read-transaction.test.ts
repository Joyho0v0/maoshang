import { describe, expect, it, vi } from 'vitest';
import type { AuthorizationPrincipal } from '../../../apps/api/src/modules/identity/domain/authz.js';
import { PostgresDeliveryReadStore } from '../../../apps/api/src/modules/operations/delivery/infrastructure/postgres-delivery-read.store.js';

const organizationId = '00000000-0000-4000-8000-000000000001';
const userId = '00000000-0000-4000-8000-000000000002';
const deliveryId = '00000000-0000-4000-8000-000000000003';

describe('Delivery read transaction ownership', () => {
  it('does not commit an external transaction when the locked snapshot is missing', async () => {
    const client = {
      query: vi.fn(async (statement: string) => {
        if (statement.includes('FROM operations.delivery d')) {
          return { rows: [{ id: deliveryId, organization_id: organizationId, owner_user_id: null, owner_group_id: null }], rowCount: 1 };
        }
        if (statement.includes('FROM operations.delivery')) return { rows: [], rowCount: 0 };
        return { rows: [], rowCount: 0 };
      }),
      release: vi.fn(),
    };
    const principal: AuthorizationPrincipal = {
      userId,
      organizationId,
      status: 'ACTIVE',
      permissions: new Set(['delivery.update']),
      scopes: new Map([['DELIVERY', { resourceType: 'DELIVERY', scopeType: 'ALL_ORG', groupIds: [] }]]),
      authzVersion: 1,
      sessionEpoch: 1,
    };
    const store = new PostgresDeliveryReadStore({ connect: vi.fn() } as never);

    await expect(store.getDeliveryForUpdate(client as never, principal, deliveryId)).resolves.toBeUndefined();

    expect(client.query.mock.calls.some(([statement]) => statement === 'COMMIT')).toBe(false);
    expect(client.query.mock.calls.some(([statement]) => statement === 'ROLLBACK')).toBe(false);
    expect(client.release).not.toHaveBeenCalled();
  });
});
