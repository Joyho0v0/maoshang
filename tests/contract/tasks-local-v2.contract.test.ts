import { describe, expect, it } from 'vitest';
import { LOCAL_TASK_OPERATION_IDS, localTaskOperation, isLocalBusinessContract } from '../../apps/api/src/modules/v2/local-business-contract.js';
import { v2OperationForRequest } from '../../apps/api/src/modules/v2/v2-contract.js';
import { operations as previousCandidateOperations } from '../../packages/contracts/openapi/v2/review/2.2.3-review/client.js';
import { operations as candidateOperations } from '../../packages/contracts/openapi/v2/review/2.2.4-review/client.js';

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
      const previousCandidate = previousCandidateOperations[operationId];
      expect(local.method).toBe(candidate.method);
      expect(local.path).toBe(candidate.path);
      expect(candidate).toEqual(previousCandidate);
      expect(local.idempotent).toBe(operationId !== 'listTasksV2' && operationId !== 'getTaskV2' && operationId !== 'listTaskActivityV2');
      expect(local.ifMatch).toBe((candidate.parameters ?? []).some((parameter) => parameter.in === 'header' && parameter.name.toLowerCase() === 'if-match'));
    }
  });

  it('maps only the signed organization user list into the local profile', () => {
    const request = {
      method: 'GET',
      url: '/api/v2/organizations/00000000-0000-4000-8000-000000000001/users?page[size]=2',
      routeOptions: { url: '/api/v2/organizations/:organizationId/users' },
    };
    expect(v2OperationForRequest(request as never, 'JOYHO40_LOCAL')?.path).toBe('/organizations/{organizationId}/users');
    expect(v2OperationForRequest(request as never, 'FORMAL_V2')).toBeUndefined();
    for (const route of [
      '/api/v2/organizations/current/tree',
      '/api/v2/organizations/:organizationId/grantable-access',
    ]) {
      expect(v2OperationForRequest({ ...request, routeOptions: { url: route } } as never, 'JOYHO40_LOCAL')).toBeUndefined();
    }
  });

  it('recognizes only the explicit local profile', () => {
    expect(isLocalBusinessContract('JOYHO40_LOCAL')).toBe(true);
    expect(isLocalBusinessContract('FORMAL_V2')).toBe(false);
  });
});
