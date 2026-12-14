import type { SessionRuntime } from './session-runtime';
import type { ApiRequest, HttpResponse } from './types';
import { createTaskReadApi, taskPageStateForError } from './task-read-api';
import { createStage9FixtureAdapter } from './stage9-fixtures';
import { createStage9Request } from './stage9-contract';
import { TASK_READ_FIXTURE_RESPONSES, taskActivityFixture, taskDetailFixture } from './task-read-fixtures';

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
    await api.listTasks({ 'page[size]': 20, 'filter[status]': ['TODO'], sort: 'dueAt,id' });

    expect(requests).toEqual([
      {
        apiVersion: 'v2', method: 'GET', href: `/api/v2/tasks/${taskId}`,
        operationId: 'getTaskV2', requiresCsrf: false,
      },
      {
        apiVersion: 'v2', method: 'GET', href: `/api/v2/tasks/${taskId}/activity?page%5Bsize%5D=20`,
        operationId: 'listTaskActivityV2', requiresCsrf: false,
      },
      {
        apiVersion: 'v2', method: 'GET', href: '/api/v2/tasks?page%5Bsize%5D=20&filter%5Bstatus%5D=TODO&sort=dueAt%2Cid',
        operationId: 'listTasksV2', requiresCsrf: false,
      },
    ]);
    expect(requests.every((request) => !['POST', 'PATCH', 'PUT', 'DELETE'].includes(request.method))).toBe(true);
  });

  it('retains the task detail ETag for conditional task commands', async () => {
    const runtime: Pick<SessionRuntime, 'request'> = {
      async request<T>(): Promise<HttpResponse<T>> {
        return { status: 200, data: taskDetailFixture as T, headers: { ETag: '"v3"' } };
      },
    };
    const response = await createTaskReadApi(runtime).getTaskWithMetadata?.(taskDetailFixture.id);

    expect(response?.data).toEqual(taskDetailFixture);
    expect(response?.headers.ETag).toBe('"v3"');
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

  it.each([
    ['getTaskV2', taskDetailFixture],
    ['listTaskActivityV2', taskActivityFixture],
  ] as const)('matches the %s fixture by requested task ID and hides unknown IDs', async (operationId, expectedData) => {
    const adapter = createStage9FixtureAdapter({ mode: 'fixture', responses: TASK_READ_FIXTURE_RESPONSES });
    const readTask = (taskId: string) => adapter.request(createStage9Request(operationId, {
      pathParams: { taskId },
    }));

    const known = await readTask(taskDetailFixture.id);
    expect(known.status).toBe(200);
    expect(known.data).toEqual(expectedData);

    await expect(readTask('00000000-0000-4000-8000-000000000999')).rejects.toMatchObject({
      status: 404,
      problem: {
        code: 'RESOURCE_NOT_FOUND',
        title: 'Resource not found',
        retryable: false,
      },
    });
  });
});
