import type { components } from '../../../../packages/contracts/openapi/v2/review/2.2.0-review/types';

import { createIdempotencyKey } from './security';
import { SessionEpochChangedError, type SessionRuntime } from './session-runtime';
import { createStage9Request } from './stage9-contract';
import type { CommandExecutionResponse, HttpResponse, PendingCommand, SucceededReceipt } from './types';
import { isStrongTaskEtag, type TaskV2 } from './task-complete-api';

export type TaskCancelRequest = components['schemas']['ReasonRequestV2'];

export interface TaskCancelResourceResult {
  readonly kind: 'resource';
  readonly data: TaskV2;
  readonly etag?: string;
  readonly requestId?: string;
}

export interface TaskCancelPendingResult {
  readonly kind: 'pending';
  readonly commandId: string;
  readonly operationId: 'cancelTaskV2';
  readonly idempotencyKey: string;
  readonly state: 'IN_PROGRESS' | 'RESULT_UNKNOWN';
  readonly recover: () => Promise<TaskCancelResult>;
}

export type TaskCancelResult = TaskCancelResourceResult | TaskCancelPendingResult | SucceededReceipt;

export interface TaskCancelApi {
  cancelTask(taskId: string, etag: string, input: TaskCancelRequest): Promise<TaskCancelResult>;
}

export const TASK_CANCEL_API_KEY = Symbol('task-cancel-api');

export class TaskCancelForbiddenError extends Error {
  constructor() {
    super('Task cancellation requires task.cancel.');
    this.name = 'TaskCancelForbiddenError';
  }
}

export class TaskCancelEtagRequiredError extends Error {
  constructor() {
    super('Task cancellation requires the current strong task detail ETag.');
    this.name = 'TaskCancelEtagRequiredError';
  }
}

export class TaskCancelRequestInvalidError extends Error {
  constructor() {
    super('The cancellation reason does not satisfy ReasonRequestV2.');
    this.name = 'TaskCancelRequestInvalidError';
  }
}

export function createTaskCancelApi(
  runtime: Pick<SessionRuntime, 'snapshot' | 'executeCommand' | 'pendingCommands' | 'recoverPendingCommand'>,
): TaskCancelApi {
  return {
    async cancelTask(taskId, etag, input): Promise<TaskCancelResult> {
      assertTaskCancelAllowed(runtime.snapshot);
      if (!isStrongTaskEtag(etag)) throw new TaskCancelEtagRequiredError();
      const body = normalizeTaskCancelRequest(input);
      const idempotencyKey = createIdempotencyKey();
      try {
        const response = await runtime.executeCommand(createStage9Request('cancelTaskV2', {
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

  function pendingFromCommand(commandId: string, taskId: string): TaskCancelPendingResult {
    const command = runtime.pendingCommands.get(commandId);
    if (command === undefined || command.operationId !== 'cancelTaskV2') {
      throw new Error('The accepted task cancellation command was not retained for recovery.');
    }
    return {
      kind: 'pending',
      commandId: command.id,
      operationId: 'cancelTaskV2',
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

function normalizeTaskCancelRequest(input: TaskCancelRequest): TaskCancelRequest {
  if (typeof input.reason !== 'string') throw new TaskCancelRequestInvalidError();
  const reason = input.reason.trim();
  if (reason.length === 0 || reason.length > 2048) throw new TaskCancelRequestInvalidError();
  return { reason };
}

function assertTaskCancelAllowed(snapshot: SessionRuntime['snapshot']): void {
  if (snapshot.status !== 'authenticated'
    || snapshot.identity?.capabilities.includes('task.cancel') !== true) {
    throw new TaskCancelForbiddenError();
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
): TaskCancelResult {
  if (isSucceededReceipt(response.data)) return response.data;
  if (!isTaskResource(response.data)
    || response.data.id !== taskId
    || (!allowCurrentTaskStatus && response.data.status !== 'CANCELLED')) {
    throw new Error(allowCurrentTaskStatus
      ? 'The task cancellation recovery did not contain the expected task.'
      : 'The task cancellation response did not contain the expected CANCELLED task.');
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
    && (value as { operationId?: unknown }).operationId === 'cancelTaskV2';
}

function headerValue(headers: Readonly<Record<string, string>>, name: string): string | undefined {
  const key = Object.keys(headers).find((candidate) => candidate.toLowerCase() === name.toLowerCase());
  return key === undefined ? undefined : headers[key];
}

export function pendingTaskCancelFromRuntime(
  command: PendingCommand,
  runtime: Pick<SessionRuntime, 'snapshot' | 'recoverPendingCommand' | 'pendingCommands'>,
  taskId: string,
): TaskCancelPendingResult {
  if (command.operationId !== 'cancelTaskV2'
    || command.href !== `/api/v2/tasks/${encodeURIComponent(taskId)}/cancel`) {
    throw new Error('The pending command is not a cancellation for this task.');
  }
  return {
    kind: 'pending',
    commandId: command.id,
    operationId: 'cancelTaskV2',
    idempotencyKey: command.idempotencyKey,
    state: command.state === 'result-unknown' ? 'RESULT_UNKNOWN' : 'IN_PROGRESS',
    recover: async () => {
      const response = await runtime.recoverPendingCommand(command.id, {
        shouldHydrateResult: () => canReadTask(runtime.snapshot),
      });
      if (response.status === 202) {
        const next = runtime.pendingCommands.get(command.id);
        if (next === undefined) throw new Error('The pending task cancellation disappeared during recovery.');
        return pendingTaskCancelFromRuntime(next, runtime, taskId);
      }
      return resultFromResponse(response, taskId, true);
    },
  };
}
