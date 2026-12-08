import { describe, expect, it, vi } from 'vitest';
import { PostgresServicePrincipalStore } from '../../apps/api/src/modules/identity/infrastructure/postgres-service-principal.store.js';
import { PostgresIdentityStore } from '../../apps/api/src/modules/identity/infrastructure/postgres-identity.store.js';
import { serviceCommandActor, userCommandActor } from '../../apps/api/src/common/security/command-actor.js';
import { IdentityServicePrincipalCommandService } from '../../apps/api/src/modules/identity/application/identity-command.service.js';

const organizationId = '00000000-0000-4000-8000-000000000921';
const principalId = '00000000-0000-4000-8000-000000000922';

describe('IAM-owned inventory lifecycle service principal adapter', () => {
  it('classifies an existing principal in another organization as invalid', async () => {
    const client = { query: vi.fn().mockResolvedValue({ rows: [{ organization_id: '00000000-0000-4000-8000-000000000923', id: principalId, service_code: 'INVENTORY_LIFECYCLE_WORKER', status: 'ACTIVE' }] }) };
    const store = new PostgresServicePrincipalStore({} as never);

    await expect(store.requireActiveInventoryLifecyclePrincipal(client as never, organizationId, principalId)).rejects.toMatchObject({
      kind: 'SERVICE_PRINCIPAL_VALIDATION',
      category: 'SERVICE_PRINCIPAL_INVALID',
      organizationId,
      servicePrincipalId: principalId,
    });
  });

  it('writes an IAM audit event when a USER repairs/provisions the stable principal', async () => {
    const client = {
      query: vi.fn()
        .mockResolvedValueOnce({ rows: [{ organization_id: organizationId, status: 'ACTIVE' }] })
        .mockResolvedValueOnce({ rows: [{ id: principalId }] })
        .mockResolvedValueOnce({ rows: [{ organization_id: organizationId, id: principalId, service_code: 'INVENTORY_LIFECYCLE_WORKER', status: 'ACTIVE' }] })
        .mockResolvedValueOnce({ rows: [{ status: 'ACTIVE' }] })
        .mockResolvedValue({ rows: [] }),
    };
    const store = new PostgresServicePrincipalStore({} as never);

    await expect(store.provisionInventoryLifecyclePrincipal(client as never, organizationId, userCommandActor('00000000-0000-4000-8000-000000000924'), '00000000-0000-4000-8000-000000000925')).resolves.toEqual(serviceCommandActor(principalId));
    expect(client.query).toHaveBeenCalledWith(expect.stringContaining('INSERT INTO audit.audit_event'), expect.any(Array));
  });

  it('exposes a discriminated internal audit read model with service identity details', async () => {
    const client = {
      query: vi.fn().mockResolvedValue({ rows: [{
        id: '00000000-0000-4000-8000-000000000926',
        organization_id: organizationId,
        actor_kind: 'SERVICE',
        actor_user_id: null,
        actor_service_principal_id: principalId,
        service_code: 'INVENTORY_LIFECYCLE_WORKER',
        service_display_name: 'Inventory lifecycle worker',
        action: 'inventory.expiry.released',
        resource_type: 'INVENTORY',
        resource_id: '00000000-0000-4000-8000-000000000927',
        outcome: 'SUCCEEDED',
        reason: null,
        created_at: new Date('2026-11-02T04:00:00.000Z'),
      }] }),
      release: vi.fn(),
    };
    const store = new PostgresIdentityStore({ connect: vi.fn().mockResolvedValue(client) } as never);

    await expect(store.listInternalAuditEvents({ organizationId })).resolves.toEqual([expect.objectContaining({
      actor: { kind: 'SERVICE', servicePrincipalId: principalId, serviceCode: 'INVENTORY_LIFECYCLE_WORKER', displayName: 'Inventory lifecycle worker' },
    })]);
  });

  it('exposes repair through an IAM application boundary with a real USER actor and request id', async () => {
    const provision = vi.fn().mockResolvedValue(serviceCommandActor(principalId));
    const service = new IdentityServicePrincipalCommandService({ provisionInventoryLifecyclePrincipal: provision });
    const actor = userCommandActor('00000000-0000-4000-8000-000000000924');

    await expect(service.provisionInventoryLifecyclePrincipal({} as never, organizationId, actor, '00000000-0000-4000-8000-000000000925')).resolves.toEqual(serviceCommandActor(principalId));
    expect(provision).toHaveBeenCalledWith({}, organizationId, actor, '00000000-0000-4000-8000-000000000925');
    await expect(service.provisionInventoryLifecyclePrincipal({} as never, organizationId, { kind: 'SERVICE', servicePrincipalId: principalId, serviceCode: 'INVENTORY_LIFECYCLE_WORKER' } as never, 'request')).rejects.toThrow(/USER actor/);
    await expect(service.provisionInventoryLifecyclePrincipal({} as never, organizationId, actor, '   ')).rejects.toThrow(/request id/);
  });
});
