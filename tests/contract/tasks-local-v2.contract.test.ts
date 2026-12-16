import { describe, expect, it } from 'vitest';
import { LOCAL_TASK_OPERATION_IDS, localTaskOperation, isLocalBusinessContract } from '../../apps/api/src/modules/v2/local-business-contract.js';
import { operations as candidateOperations } from '../../packages/contracts/openapi/v2/review/2.2.3-review/client.js';

describe('JOYHO-40 local Tasks v2 profile', () => {
  it('allowlists exactly the ten implemented task operations and their permissions', () => {
    expect(LOCAL_TASK_OPERATION_IDS).toEqual([
      'listTasksV2',
      'createTaskV2',
      'getTaskV2',
      'updateTaskV2',
      'listTaskActivityV2',
      'startTaskV2',
      'completeTaskV2',
      'cancelTaskV2',
      'reopenTaskV2',
      'reassignTaskV2',
    ]);
    expect(localTaskOperation('startTaskV2')).toMatchObject({ method: 'POST', path: '/tasks/{taskId}/start', permission: 'task.start' });
    expect(localTaskOperation('createTaskV2')).toMatchObject({ method: 'POST', path: '/tasks', permission: 'task.create' });
    for (const operationId of LOCAL_TASK_OPERATION_IDS) {
      const local = localTaskOperation(operationId);
      const candidate = candidateOperations[operationId];
      expect(local.method).toBe(candidate.method);
      expect(local.path).toBe(candidate.path);
      expect(local.idempotent).toBe(operationId !== 'listTasksV2' && operationId !== 'getTaskV2' && operationId !== 'listTaskActivityV2');
      expect(local.ifMatch).toBe((candidate.parameters ?? []).some((parameter) => parameter.in === 'header' && parameter.name.toLowerCase() === 'if-match'));
    }
  });

  it('recognizes only the explicit local profile', () => {
    expect(isLocalBusinessContract('JOYHO40_LOCAL')).toBe(true);
    expect(isLocalBusinessContract('FORMAL_V2')).toBe(false);
  });
});
