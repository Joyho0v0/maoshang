import { describe, expect, it } from 'vitest';
import { PostgresTaskReferencePolicy } from '../../../apps/api/src/modules/operations/tasks/infrastructure/postgres-tasks.store.js';
import type { AuthorizationPrincipal } from '../../../apps/api/src/modules/identity/domain/authz.js';

const actorId = '00000000-0000-4000-8000-000000000001';
const organizationId = '00000000-0000-4000-8000-000000000002';
const groupId = '00000000-0000-4000-8000-000000000004';

function principal(permissions: readonly string[], scope: { resourceType: string; scopeType: 'ALL_ORG' | 'OWN' | 'GROUP_SET'; groupIds: readonly string[] }): AuthorizationPrincipal {
  return {
    userId: actorId,
    organizationId,
    status: 'ACTIVE',
    permissions: new Set(permissions),
    scopes: new Map([[scope.resourceType, scope]]),
    authzVersion: 1,
    sessionEpoch: 1,
  };
}

describe('LB3-03 task replay reference policy', () => {
  it('requires the fine organization.tree.read permission and an ORGANIZATION scope', async () => {
    const pool = { query: async () => ({ rowCount: 1, rows: [{}] }) } as never;
    const policy = new PostgresTaskReferencePolicy(pool);

    await expect(policy.canReadGroup(principal(['organization.tree.read'], { resourceType: 'TASK', scopeType: 'ALL_ORG', groupIds: [] }), groupId)).resolves.toBe(false);
    await expect(policy.canReadGroup(principal(['organization.read'], { resourceType: 'ORGANIZATION', scopeType: 'ALL_ORG', groupIds: [] }), groupId)).resolves.toBe(false);
    await expect(policy.canReadGroup(principal(['organization.tree.read'], { resourceType: 'ORGANIZATION', scopeType: 'ALL_ORG', groupIds: [] }), groupId)).resolves.toBe(true);
  });
});
