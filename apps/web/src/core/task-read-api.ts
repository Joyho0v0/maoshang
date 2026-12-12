import type { components } from '../../../../packages/contracts/openapi/v2/review/2.2.0-review/types';

import { pageStateForError, type DomainPageState } from './domain-api';
import { createStage9Request } from './stage9-contract';
import type { SessionRuntime } from './session-runtime';
import { toDomainApiError } from './domain-api';

export type TaskV2 = components['schemas']['TaskV2'];
export type TaskActivityPageV2 = components['schemas']['ActivityPageV2'];

export interface TaskReadApi {
  getTask(taskId: string): Promise<TaskV2>;
  listTaskActivity(taskId: string): Promise<TaskActivityPageV2>;
}

export const TASK_READ_API_KEY = Symbol('task-read-api');

export function createTaskReadApi(runtime: Pick<SessionRuntime, 'request'>): TaskReadApi {
  return {
    async getTask(taskId): Promise<TaskV2> {
      const response = await runtime.request<TaskV2>(createStage9Request('getTaskV2', {
        pathParams: { taskId },
      }));
      return response.data;
    },
    async listTaskActivity(taskId): Promise<TaskActivityPageV2> {
      const response = await runtime.request<TaskActivityPageV2>(createStage9Request('listTaskActivityV2', {
        pathParams: { taskId },
      }));
      return response.data;
    },
  };
}

export function taskPageStateForError(error: unknown): DomainPageState {
  if (toDomainApiError(error).problem.status === 404) return 'empty';
  return pageStateForError(error);
}
