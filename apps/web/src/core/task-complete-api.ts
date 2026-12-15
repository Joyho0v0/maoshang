import type { components } from '../../../../packages/contracts/openapi/v2/review/2.2.0-review/types';

import { createIdempotencyKey } from './security';
import { SessionEpochChangedError, type SessionRuntime } from './session-runtime';
import { createStage9Request } from './stage9-contract';
import type { CommandExecutionResponse, HttpResponse, PendingCommand, SucceededReceipt } from './types';

export type TaskV2 = components['schemas']['TaskV2'];
export type TaskCompleteRequest = components['schemas']['TaskCompleteRequestV2'];

export interface TaskCompleteResourceResult {
  readonly kind: 'resource';
  readonly data: TaskV2;
  readonly etag?: string;
  readonly requestId?: string;
}

export interface TaskCompletePendingResult {
  readonly kind: 'pending';
  readonly commandId: string;
  readonly operationId: 'completeTaskV2';
  readonly idempotencyKey: string;
  readonly state: 'IN_PROGRESS' | 'RESULT_UNKNOWN';
  readonly recover: () => Promise<TaskCompleteResult>;
}

export type TaskCompleteResult = TaskCompleteResourceResult | TaskCompletePendingResult | SucceededReceipt;

export interface TaskCompleteApi {
  completeTask(taskId: string, etag: string, input?: TaskCompleteRequest): Promise<TaskCompleteResult>;
}

export const TASK_COMPLETE_API_KEY = Symbol('task-complete-api');

export class TaskCompleteForbiddenError extends Error {
  constructor() {
    super('Task completion requires task.complete.');
    this.name = 'TaskCompleteForbiddenError';
  }
}

export class TaskCompleteEtagRequiredError extends Error {
  constructor() {
    super('Task completion requires the current strong task detail ETag.');
    this.name = 'TaskCompleteEtagRequiredError';
  }
}

export class TaskCompleteRequestInvalidError extends Error {
  constructor() {
    super('The task completion note does not satisfy TaskCompleteRequestV2.');
    this.name = 'TaskCompleteRequestInvalidError';
  }
}

export function isStrongTaskEtag(value: string | undefined): value is string {
  return value !== undefined && /^"v[1-9][0-9]*"$/.test(value);
}

export function createTaskCompleteApi(
  runtime: Pick<SessionRuntime, 'snapshot' | 'executeCommand' | 'pendingCommands' | 'recoverPendingCommand'>,
): TaskCompleteApi {
  return {
    async completeTask(taskId, etag, input = {}): Promise<TaskCompleteResult> {
      assertTaskCompleteAllowed(runtime.snapshot);
      if (!isStrongTaskEtag(etag)) throw new TaskCompleteEtagRequiredError();
      const body = normalizeTaskCompleteRequest(input);
      const idempotencyKey = createIdempotencyKey();
      try {
        const response = await runtime.executeCommand(createStage9Request('completeTaskV2', {
          pathParams: { taskId },
          body,
          idempotencyKey,
          etag,
        }));
        if (response.status === 202) return pendingFromCommand(response.commandId, taskId);
        return resultFromResponse(response, taskId);
      } catch (error) {
        const pending = runtime.pendingCommands.findByIdempotencyKey(idempotencyKey);
        if (pending !== undefined && runtime.snapshot.epoch !== pending.sessionEpoch) {
          throw new SessionEpochChangedError();
        }
        if (pending?.status === 'in-flight'
          && (pending.state === 'result-unknown' || pending.state === 'querying-status')) {
          return pendingFromCommand(pending.id, taskId);
        }
        throw error;
      }
    },
  };

  function pendingFromCommand(commandId: string, taskId: string): TaskCompletePendingResult {
    const command = runtime.pendingCommands.get(commandId);
    if (command === undefined || command.operationId !== 'completeTaskV2') {
      throw new Error('The accepted task completion command was not retained for recovery.');
    }
    return {
      kind: 'pending',
      commandId: command.id,
      operationId: 'completeTaskV2',
      idempotencyKey: command.idempotencyKey,
      state: command.state === 'result-unknown' ? 'RESULT_UNKNOWN' : 'IN_PROGRESS',
      recover: async () => {
        const response = await runtime.recoverPendingCommand(command.id, {
          shouldHydrateResult: () => canReadTask(runtime.snapshot),
        });
        if (response.status === 202) return pendingFromCommand(command.id, taskId);
        return resultFromResponse(response, taskId, true);
      },
    };
  }
}

function normalizeTaskCompleteRequest(input: TaskCompleteRequest): TaskCompleteRequest {
  if (input.note === undefined) return {};
  if (input.note.trim().length === 0 || input.note.length > 2048) throw new TaskCompleteRequestInvalidError();
  return { note: input.note.trim() };
}

function assertTaskCompleteAllowed(snapshot: SessionRuntime['snapshot']): void {
  if (snapshot.status !== 'authenticated'
    || snapshot.identity?.capabilities.includes('task.complete') !== true) {
    throw new TaskCompleteForbiddenError();
  }
}

function canReadTask(snapshot: SessionRuntime['snapshot']): boolean {
  return snapshot.status === 'authenticated'
    && snapshot.identity?.capabilities.includes('task.read') === true;
}

function resultFromResponse(
  response: HttpResponse<unknown> | CommandExecutionResponse<unknown>,
  taskId: string,
  allowCurrentTaskStatus = false,
): TaskCompleteResult {
  if (isSucceededReceipt(response.data)) return response.data;
  if (!isTaskResource(response.data)
    || response.data.id !== taskId
    || (!allowCurrentTaskStatus && response.data.status !== 'COMPLETED')) {
    throw new Error(allowCurrentTaskStatus
      ? 'The task completion recovery did not contain the expected task.'
      : 'The task completion response did not contain the expected COMPLETED task.');
  }
  const etag = headerValue(response.headers, 'ETag');
  const requestId = headerValue(response.headers, 'X-Request-ID');
  return {
    kind: 'resource',
    data: response.data,
    ...(etag === undefined ? {} : { etag }),
    ...(requestId === undefined ? {} : { requestId }),
  };
}

function isTaskResource(value: unknown): value is TaskV2 {
  if (typeof value !== 'object' || value === null) return false;
  const status = (value as { status?: unknown }).status;
  return typeof (value as { id?: unknown }).id === 'string'
    && (status === 'TODO' || status === 'IN_PROGRESS' || status === 'COMPLETED' || status === 'CANCELLED');
}

function isSucceededReceipt(value: unknown): value is SucceededReceipt {
  return typeof value === 'object' && value !== null
    && (value as { kind?: unknown }).kind === 'succeeded-receipt'
    && (value as { operationId?: unknown }).operationId === 'completeTaskV2';
}

function headerValue(headers: Readonly<Record<string, string>>, name: string): string | undefined {
  const key = Object.keys(headers).find((candidate) => candidate.toLowerCase() === name.toLowerCase());
  return key === undefined ? undefined : headers[key];
}

export function pendingTaskCompleteFromRuntime(
  command: PendingCommand,
  runtime: Pick<SessionRuntime, 'snapshot' | 'recoverPendingCommand' | 'pendingCommands'>,
  taskId: string,
): TaskCompletePendingResult {
  if (command.operationId !== 'completeTaskV2'
    || command.href !== `/api/v2/tasks/${encodeURIComponent(taskId)}/complete`) {
    throw new Error('The pending command is not a completion for this task.');
  }
  return {
    kind: 'pending',
    commandId: command.id,
    operationId: 'completeTaskV2',
    idempotencyKey: command.idempotencyKey,
    state: command.state === 'result-unknown' ? 'RESULT_UNKNOWN' : 'IN_PROGRESS',
    recover: async () => {
      const response = await runtime.recoverPendingCommand(command.id, {
        shouldHydrateResult: () => canReadTask(runtime.snapshot),
      });
      if (response.status === 202) {
        const next = runtime.pendingCommands.get(command.id);
        if (next === undefined) throw new Error('The pending task completion disappeared during recovery.');
        return pendingTaskCompleteFromRuntime(next, runtime, taskId);
      }
      return resultFromResponse(response, taskId, true);
    },
  };
}
