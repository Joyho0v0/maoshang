import type { SessionRuntime } from './session-runtime';
import type { ApiRequest, HttpResponse } from './types';
import { createTaskReadApi, taskPageStateForError } from './task-read-api';

describe('Task read API', () => {
  it('uses only the versioned task detail and activity GET operations', async () => {
    const requests: ApiRequest[] = [];
    const runtime: Pick<SessionRuntime, 'request'> = {
      async request<T>(request: ApiRequest): Promise<HttpResponse<T>> {
        requests.push(request);
        return { status: 200, data: {} as T, headers: {} };
      },
    };
    const api = createTaskReadApi(runtime);
    const taskId = '00000000-0000-4000-8000-000000000901';

    await api.getTask(taskId);
    await api.listTaskActivity(taskId);

    expect(requests).toEqual([
      {
        apiVersion: 'v2', method: 'GET', href: `/api/v2/tasks/${taskId}`,
        operationId: 'getTaskV2', requiresCsrf: false,
      },
      {
        apiVersion: 'v2', method: 'GET', href: `/api/v2/tasks/${taskId}/activity?page%5Bsize%5D=20`,
        operationId: 'listTaskActivityV2', requiresCsrf: false,
      },
    ]);
    expect(requests.every((request) => !['POST', 'PATCH', 'PUT', 'DELETE'].includes(request.method))).toBe(true);
  });

  it.each([
    [403, 'forbidden'],
    [404, 'empty'],
    [503, 'offline'],
  ] as const)('maps a %i read response to the safe %s page state', (status, expected) => {
    expect(taskPageStateForError({
      type: 'about:blank', title: 'Task read failed', status,
    })).toBe(expected);
  });
});
