import { describe, expect, it } from 'vitest';
import { DomainProblemError } from '../../../apps/api/src/common/http/domain-error.js';
import { TasksService } from '../../../apps/api/src/modules/operations/tasks/application/tasks.service.js';
import { TaskDomainError } from '../../../apps/api/src/modules/operations/tasks/domain/task.js';
import type { AuthorizationPrincipal } from '../../../apps/api/src/modules/identity/domain/authz.js';

const principal: AuthorizationPrincipal = {
  userId: '00000000-0000-4000-8000-000000000001',
  organizationId: '00000000-0000-4000-8000-000000000002',
  status: 'ACTIVE',
  permissions: new Set(['task.read', 'task.update', 'task.reopen']),
  scopes: new Map([['TASK', { resourceType: 'TASK', scopeType: 'ALL_ORG', groupIds: [] }]]),
  authzVersion: 1,
  sessionEpoch: 1,
};

describe('TasksService', () => {
  it('fails closed when the principal has no task scope', async () => {
    const service = new TasksService({} as never);
    await expect(service.listTasks({ ...principal, scopes: new Map() }, {})).rejects.toMatchObject({ code: 'PERMISSION_DENIED', status: 403 });
  });

  it('maps domain transition errors to stable client problems', async () => {
    const service = new TasksService({
      updateTask: async () => { throw new TaskDomainError('READONLY_FIELD'); },
    } as never);
    await expect(service.updateTask(principal, '00000000-0000-4000-8000-000000000003', 1, { title: 'x' }, '00000000-0000-4000-8000-000000000004', {} as never, '00000000-0000-4000-8000-000000000005')).rejects.toBeInstanceOf(DomainProblemError);
    await expect(service.updateTask(principal, '00000000-0000-4000-8000-000000000003', 1, { title: 'x' }, '00000000-0000-4000-8000-000000000004', {} as never, '00000000-0000-4000-8000-000000000005')).rejects.toMatchObject({ code: 'VALIDATION_FAILED', status: 400 });
  });

  it('keeps state conflicts typed with the resource and current state', async () => {
    const service = new TasksService({
      updateTask: async () => { throw new TaskDomainError('INVALID_STATE'); },
    } as never);
    await expect(service.updateTask(principal, '00000000-0000-4000-8000-000000000003', 1, { title: 'x' }, '00000000-0000-4000-8000-000000000004', {} as never, '00000000-0000-4000-8000-000000000005')).rejects.toMatchObject({ code: 'STATE_CONFLICT', status: 409, meta: { resourceType: 'TASK', resourceId: '00000000-0000-4000-8000-000000000003', currentState: expect.any(String) } });
  });

  it('projects a consumed dependent reopen as a typed 409 state conflict', async () => {
    const service = new TasksService({
      transitionTask: async () => { throw new TaskDomainError('DEPENDENT_CONSUMED'); },
    } as never);
    await expect(service.transitionTask(principal, '00000000-0000-4000-8000-000000000003', 1, 'REOPEN', { reason: 'retry' }, '00000000-0000-4000-8000-000000000004', {} as never, '00000000-0000-4000-8000-000000000005')).rejects.toMatchObject({ code: 'STATE_CONFLICT', status: 409, meta: { kind: 'STATE_CONFLICT', resourceType: 'TASK' } });
  });

  it('treats an empty GROUP_SET as an empty collection, not a list permission error', async () => {
    const list = { data: [], page: { hasNext: false, nextCursor: null } };
    const store = { listTasks: async () => list };
    const service = new TasksService(store as never);
    await expect(service.listTasks({ ...principal, scopes: new Map([['TASK', { resourceType: 'TASK', scopeType: 'GROUP_SET', groupIds: [] }]]) }, {})).resolves.toEqual(list);
  });
});
