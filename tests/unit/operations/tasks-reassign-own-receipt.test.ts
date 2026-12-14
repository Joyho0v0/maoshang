import { describe, expect, it } from 'vitest';
import type { PoolClient } from 'pg';
import type { AuthorizationPrincipal } from '../../../apps/api/src/modules/identity/domain/authz.js';
import type { TaskReferencePolicy, TaskTimePolicy } from '../../../apps/api/src/modules/operations/tasks/application/tasks.ports.js';
import { PostgresTasksStore } from '../../../apps/api/src/modules/operations/tasks/infrastructure/postgres-tasks.store.js';

const actorId = '00000000-0000-4000-8000-000000000101';
const organizationId = '00000000-0000-4000-8000-000000000102';
const taskId = '00000000-0000-4000-8000-000000000103';
const groupId = '00000000-0000-4000-8000-000000000104';

const principal: AuthorizationPrincipal = {
  userId: actorId,
  organizationId,
  status: 'ACTIVE',
  permissions: new Set(['task.read', 'task.reassign']),
  scopes: new Map([['TASK', { resourceType: 'TASK', scopeType: 'OWN', groupIds: [] }]]),
  authzVersion: 1,
  sessionEpoch: 1,
};

const taskRow = {
  id: taskId,
  organization_id: organizationId,
  origin: 'MANUAL' as const,
  task_type: 'FOLLOW_UP',
  source_type: null,
  source_id: null,
  rule_key: null,
  occurrence_key: null,
  title: 'OWN task',
  description: null,
  status: 'TODO' as const,
  priority: 'MEDIUM' as const,
  progress: 0,
  completion_mode: 'MANUAL_ACTION' as const,
  assignee_user_id: actorId,
  owner_group_id: groupId,
  due_at: null,
  time_zone: 'UTC',
  version: 1,
  created_by: actorId,
  updated_by: actorId,
  created_at: new Date('2026-12-14T08:00:00.000Z'),
  updated_at: new Date('2026-12-14T08:00:00.000Z'),
  owner_group_label: 'Group A',
  assignee_label: 'Actor',
  created_by_label: 'Actor',
  updated_by_label: 'Actor',
  comments_count: 0,
};

const updatedTaskRow = {
  ...taskRow,
  assignee_user_id: null,
  assignee_label: null,
  version: 2,
  updated_at: new Date('2026-12-14T08:01:00.000Z'),
};

const timePolicy: TaskTimePolicy = {
  timeZoneForOrganization: async () => 'UTC',
  nowForOrganization: async () => '2026-12-14T08:01:00.000Z',
};

const referencePolicy: TaskReferencePolicy = {
  canReadSource: async () => false,
  canReadUser: async () => false,
  canReadGroup: async () => false,
};

describe('Tasks OWN reassignment receipt', () => {
  it('returns the locked task write receipt when the reassignment removes the caller’s OWN visibility', async () => {
    const statements: string[] = [];
    let writeCount = 0;
    const client = {
      query: async (statement: string) => {
        statements.push(statement);
        if (statement.includes('FOR UPDATE OF t')) return { rows: [taskRow], rowCount: 1 };
        if (statement.includes('UPDATE operations.task SET assignee_user_id=')) {
          writeCount += 1;
          return { rows: [], rowCount: 1 };
        }
        if (statement.includes('FROM operations.task_dependency d JOIN operations.task t')) return { rows: [], rowCount: 0 };
        if (statement.startsWith('SELECT t.*')) {
          if (statement.includes('t.organization_id=$1 AND t.id=$2')) return { rows: [updatedTaskRow], rowCount: 1 };
          return { rows: [], rowCount: 0 };
        }
        if (statement.trimStart().startsWith('INSERT INTO')) return { rows: [], rowCount: 1 };
        throw new Error(`Unexpected SQL in focused store test: ${statement}`);
      },
    } as unknown as PoolClient;
    const store = new PostgresTasksStore({} as never, timePolicy, undefined, referencePolicy);

    const receipt = await store.reassignTask(
      client,
      principal,
      taskId,
      1,
      { assigneeUserId: null, reason: 'clear assignee' },
      'request-1',
      'command-1',
    );

    expect(receipt).toMatchObject({ id: taskId, version: 2, assignee: null });
    expect(receipt.readonlyFields).toContain('assignee');
    expect(receipt.capabilities).toEqual([]);
    expect(receipt.allowedTransitions).toEqual([]);
    expect(writeCount).toBe(1);
    expect(statements.some((statement) => statement.includes('FOR UPDATE OF t'))).toBe(true);
    expect(statements.some((statement) => statement.includes('t.organization_id=$1 AND t.id=$2'))).toBe(true);
  });
});
