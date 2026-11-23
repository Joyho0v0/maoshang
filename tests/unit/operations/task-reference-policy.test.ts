import { describe, expect, it } from 'vitest';
import { PostgresTaskReferencePolicy } from '../../../apps/api/src/modules/operations/tasks/infrastructure/postgres-tasks.store.js';
import { PostgresTasksStore } from '../../../apps/api/src/modules/operations/tasks/infrastructure/postgres-tasks.store.js';
import type { TaskApi, TaskReferencePolicy } from '../../../apps/api/src/modules/operations/tasks/application/tasks.ports.js';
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

  it('runs the production projection with actual fine/coarse group policy outcomes', async () => {
    const queries: string[] = [];
    const pool = {
      query: async (statement: string) => {
        queries.push(statement);
        return { rowCount: 1, rows: [{}] };
      },
    } as never;
    const policy = new PostgresTaskReferencePolicy(pool);
    const stored: TaskApi = {
      id: '00000000-0000-4000-8000-000000000003', organizationId, origin: 'MANUAL', taskType: 'FOLLOW_UP', source: null,
      title: 'Original', description: 'Original body', status: 'TODO', priority: 'MEDIUM', progress: 0, completionMode: 'MANUAL_ACTION',
      assignee: null, ownerGroup: { visibility: 'VISIBLE', id: groupId, label: 'Group' }, dueAt: null, timeZone: 'Asia/Shanghai',
      dependencies: [], commentsCount: 0, capabilities: ['task.update'], allowedTransitions: [], readonlyFields: [],
      audit: { createdBy: { visibility: 'VISIBLE', id: actorId, label: 'Actor' }, createdAt: '2026-11-23T00:00:00.000Z', updatedBy: { visibility: 'VISIBLE', id: actorId, label: 'Actor' }, updatedAt: '2026-11-23T00:00:00.000Z' }, version: 1,
    };
    const store = new PostgresTasksStore({} as never, undefined, undefined, policy);
    const fineTaskOnly = await store.projectReplayTask({} as never, principal(['organization.tree.read'], { resourceType: 'TASK', scopeType: 'ALL_ORG', groupIds: [] }), stored, stored);
    const coarseOrganization = await store.projectReplayTask({} as never, principal(['organization.read'], { resourceType: 'ORGANIZATION', scopeType: 'ALL_ORG', groupIds: [] }), stored, stored);
    const fineOrganization = await store.projectReplayTask({} as never, principal(['organization.tree.read'], { resourceType: 'ORGANIZATION', scopeType: 'ALL_ORG', groupIds: [] }), stored, stored);

    expect(fineTaskOnly.ownerGroup).toEqual({ visibility: 'REDACTED', id: null, label: null });
    expect(coarseOrganization.ownerGroup).toEqual({ visibility: 'REDACTED', id: null, label: null });
    expect(fineOrganization.ownerGroup).toEqual({ visibility: 'VISIBLE', id: groupId, label: 'Group' });
    expect(queries.some((statement) => statement.includes('FROM org.business_group'))).toBe(true);
  });

  it('redacts live references while preserving the stored receipt fields', async () => {
    const policy: TaskReferencePolicy = {
      canReadSource: async () => false,
      canReadUser: async () => false,
      canReadGroup: async () => false,
    };
    const stored: TaskApi = {
      id: '00000000-0000-4000-8000-000000000003', organizationId, origin: 'MANUAL', taskType: 'FOLLOW_UP',
      source: { visibility: 'VISIBLE', type: 'DOCUMENT', id: '00000000-0000-4000-8000-000000000010', label: 'Document', href: '/api/v2/documents/00000000-0000-4000-8000-000000000010' },
      title: 'Original', description: 'Original body', status: 'TODO', priority: 'MEDIUM', progress: 0, completionMode: 'MANUAL_ACTION',
      assignee: { visibility: 'VISIBLE', id: actorId, label: 'Actor' }, ownerGroup: { visibility: 'VISIBLE', id: groupId, label: 'Group' },
      dueAt: null, timeZone: 'Asia/Shanghai', dependencies: [{ visibility: 'VISIBLE', taskId: '00000000-0000-4000-8000-000000000011', title: 'Dependency', status: 'TODO', blocking: true }], commentsCount: 2,
      capabilities: ['task.update'], allowedTransitions: [], readonlyFields: [],
      audit: { createdBy: { visibility: 'VISIBLE', id: actorId, label: 'Actor' }, createdAt: '2026-11-23T00:00:00.000Z', updatedBy: { visibility: 'VISIBLE', id: actorId, label: 'Actor' }, updatedAt: '2026-11-23T00:00:00.000Z' }, version: 1,
    };
    const current = { ...stored, title: 'Edited', status: 'COMPLETED' as const, progress: 100, capabilities: [], readonlyFields: ['title' as const] };
    const store = new PostgresTasksStore({} as never, undefined, undefined, policy);
    const replay = await store.projectReplayTask({} as never, principal(['task.update'], { resourceType: 'TASK', scopeType: 'ALL_ORG', groupIds: [] }), stored, current);

    expect(replay.title).toBe('Original');
    expect(replay.status).toBe('TODO');
    expect(replay.version).toBe(1);
    expect(replay.source).toMatchObject({ visibility: 'REDACTED', id: null, label: null, href: null });
    expect(replay.assignee).toMatchObject({ visibility: 'REDACTED', id: null, label: null });
    expect(replay.ownerGroup).toMatchObject({ visibility: 'REDACTED', id: null, label: null });
    expect(replay.dependencies).toEqual([{ visibility: 'REDACTED', blocking: true }]);
    expect(replay.audit.createdBy).toMatchObject({ visibility: 'REDACTED', id: null, label: null });
    expect(replay.capabilities).toEqual([]);
    expect(replay.readonlyFields).toEqual(['title']);
  });

  it('redacts a default-policy group when no live group read port is supplied', async () => {
    const stored: TaskApi = {
      id: '00000000-0000-4000-8000-000000000003', organizationId, origin: 'MANUAL', taskType: 'FOLLOW_UP',
      source: null, title: 'Original', description: 'Original body', status: 'TODO', priority: 'MEDIUM', progress: 0, completionMode: 'MANUAL_ACTION',
      assignee: null, ownerGroup: { visibility: 'VISIBLE', id: groupId, label: 'Group' }, dueAt: null, timeZone: 'Asia/Shanghai',
      dependencies: [], commentsCount: 0, capabilities: [], allowedTransitions: [], readonlyFields: [],
      audit: { createdBy: { visibility: 'VISIBLE', id: actorId, label: 'Actor' }, createdAt: '2026-11-23T00:00:00.000Z', updatedBy: { visibility: 'VISIBLE', id: actorId, label: 'Actor' }, updatedAt: '2026-11-23T00:00:00.000Z' }, version: 1,
    };
    const fineOrganization = principal(['organization.tree.read'], { resourceType: 'ORGANIZATION', scopeType: 'ALL_ORG', groupIds: [] });
    const store = new PostgresTasksStore({} as never);
    const replay = await store.projectReplayTask({} as never, fineOrganization, stored, stored);
    expect(replay.ownerGroup).toEqual({ visibility: 'REDACTED', id: null, label: null });
  });
});
