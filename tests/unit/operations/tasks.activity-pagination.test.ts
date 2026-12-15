import { PostgresTasksStore } from '../../../apps/api/src/modules/operations/tasks/infrastructure/postgres-tasks.store.js';
import type { AuthorizationPrincipal } from '../../../apps/api/src/modules/identity/domain/authz.js';

describe('Tasks activity pagination', () => {
  it('returns a cursor whenever the activity page has another row', async () => {
    const taskId = '2f6a6a3d-90e4-4ff8-b0f3-8a8225e7f019';
    const organizationId = '3f6a6a3d-90e4-4ff8-b0f3-8a8225e7f019';
    const actorId = '4f6a6a3d-90e4-4ff8-b0f3-8a8225e7f019';
    const activityRows = [
      { id: '5f6a6a3d-90e4-4ff8-b0f3-8a8225e7f019', action: 'TASK_UPDATED', actor_user_id: actorId, actor_label: 'Actor', reason: null, note: null, occurred_at: new Date('2026-11-23T02:00:00.000Z'), request_id: actorId },
      { id: '6f6a6a3d-90e4-4ff8-b0f3-8a8225e7f019', action: 'TASK_CREATED', actor_user_id: actorId, actor_label: 'Actor', reason: null, note: null, occurred_at: new Date('2026-11-23T01:00:00.000Z'), request_id: actorId },
    ];
    const executor = {
      query: async (sql: string) => sql.includes('FROM operations.task_activity') ? { rows: activityRows } : { rows: [{ organization_id: organizationId, assignee_user_id: actorId, owner_group_id: '7f6a6a3d-90e4-4ff8-b0f3-8a8225e7f019' }] },
    } as never;
    const principal: AuthorizationPrincipal = {
      userId: actorId,
      organizationId,
      status: 'ACTIVE',
      permissions: new Set(['task.read']),
      scopes: new Map([['TASK', { resourceType: 'TASK', scopeType: 'ALL_ORG', groupIds: [] }]]),
      authzVersion: 1,
      sessionEpoch: 1,
    };

    const page = await new PostgresTasksStore({} as never).listActivity(executor, principal, taskId, { size: 1 });

    expect(page?.page.hasNext).toBe(true);
    expect(page?.page.nextCursor).toMatch(/^v2\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
  });
});
