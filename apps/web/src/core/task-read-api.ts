import type { components } from '../../../../packages/contracts/openapi/v2/review/2.2.0-review/types';

import { pageStateForError, type DomainPageState } from './domain-api';
import { stage9QueryKey } from './stage9-cache';
import { createStage9Request, type ReadInput } from './stage9-contract';
import { stableStringify } from './security';
import type { SessionRuntime } from './session-runtime';
import { toDomainApiError } from './domain-api';
import type { HttpResponse, SessionIdentity, SessionSnapshot } from './types';

export type TaskV2 = components['schemas']['TaskV2'];
export type TaskActivityPageV2 = components['schemas']['ActivityPageV2'];
export type TaskPageV2 = components['schemas']['TaskPageV2'];
export type TaskListQuery = NonNullable<ReadInput<'listTasksV2'>['query']>;

export interface TaskReadApi {
  listTasks(query?: TaskListQuery): Promise<TaskPageV2>;
  getTask(taskId: string): Promise<TaskV2>;
  getTaskWithMetadata?(taskId: string): Promise<HttpResponse<TaskV2>>;
  listTaskActivity(taskId: string): Promise<TaskActivityPageV2>;
}

export interface TaskReadSessionContext {
  readonly sessionEpoch: number;
  readonly scopeFingerprint: string;
  readonly authzVersion: number;
}

export type TaskReadQueryFamily = 'tasks:detail' | 'tasks:activity' | 'tasks:list';

export const TASK_READ_API_KEY = Symbol('task-read-api');

export function taskReadSessionContext(snapshot: SessionSnapshot): TaskReadSessionContext | undefined {
  if (snapshot.status !== 'authenticated' || snapshot.identity === undefined) return undefined;
  return {
    sessionEpoch: snapshot.epoch,
    scopeFingerprint: taskReadScopeFingerprint(snapshot.identity),
    authzVersion: snapshot.identity.authzVersion,
  };
}

export function taskReadScopeFingerprint(identity: Pick<SessionIdentity, 'organizationId' | 'scopeSummary'>): string {
  return stableStringify({
    organizationId: identity.organizationId,
    scopeSummary: identity.scopeSummary,
  });
}

export function taskReadQueryKey(
  family: TaskReadQueryFamily,
  taskId: string | undefined,
  context: TaskReadSessionContext,
  list?: { readonly query: TaskListQuery },
): readonly unknown[] {
  const queryKey = stage9QueryKey(family, {
    operation: family === 'tasks:detail' ? 'getTaskV2' : family === 'tasks:activity' ? 'listTaskActivityV2' : 'listTasksV2',
    ...(taskId === undefined ? {} : { resourceId: taskId }),
    ...(family === 'tasks:activity' ? { pageSize: 20 } : {}),
    ...(list === undefined ? {} : {
      cursor: list.query['page[after]'],
      pageSize: list.query['page[size]'],
      filters: Object.fromEntries(Object.entries(list.query).filter(([key]) => key.startsWith('filter['))),
      sort: list.query.sort,
    }),
    scopeFingerprint: context.scopeFingerprint,
    authzVersion: context.authzVersion,
  });
  return [...queryKey, context.sessionEpoch];
}

export function createTaskReadApi(runtime: Pick<SessionRuntime, 'request'>): TaskReadApi {
  const getTaskWithMetadata = (taskId: string): Promise<HttpResponse<TaskV2>> => runtime.request<TaskV2>(
    createStage9Request('getTaskV2', { pathParams: { taskId } }),
  );
  return {
    async listTasks(query = {}): Promise<TaskPageV2> {
      const response = await runtime.request<TaskPageV2>(createStage9Request('listTasksV2', { query }));
      return response.data;
    },
    async getTask(taskId): Promise<TaskV2> {
      return (await getTaskWithMetadata(taskId)).data;
    },
    getTaskWithMetadata,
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
