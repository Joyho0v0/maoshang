import { describe, expect, it } from 'vitest';
import { PostgresTasksStore } from '../../../apps/api/src/modules/operations/tasks/infrastructure/postgres-tasks.store.js';
import type { AuthorizationPrincipal } from '../../../apps/api/src/modules/identity/domain/authz.js';

const actorId = '00000000-0000-4000-8000-000000000001';
const organizationId = '00000000-0000-4000-8000-000000000002';
const taskId = '00000000-0000-4000-8000-000000000003';

const principal: AuthorizationPrincipal = {
  userId: actorId,
  organizationId,
  status: 'ACTIVE',
  permissions: new Set(['task.read']),
  scopes: new Map([['TASK', { resourceType: 'TASK', scopeType: 'OWN', groupIds: [] }]]),
  authzVersion: 4,
  sessionEpoch: 2,
};

describe('Task comment list authorization snapshot', () => {
  it('checks parent scope and reads an authorized empty page in one SQL statement', async () => {
    const statements: string[] = [];
    const executor = {
      async query(sql: string) {
        statements.push(sql);
        return {
          rows: [{
            id: null,
            task_id: null,
            body: null,
            author_user_id: null,
            author_label: null,
            created_at: null,
            task_version: 1,
            cursor_created_at_utc: null,
          }],
          rowCount: 1,
        };
      },
    };
    const store = new PostgresTasksStore(executor as never);

    await expect(store.listComments(executor as never, principal, taskId, {})).resolves.toEqual({
      data: [],
      page: { hasNext: false, nextCursor: null },
    });
    expect(statements).toHaveLength(1);
    expect(statements[0]).toContain('p.organization_id = $1');
    expect(statements[0]).toContain('p.assignee_user_id = $2');
    expect(statements[0]).toContain('LEFT JOIN LATERAL');
  });
});
