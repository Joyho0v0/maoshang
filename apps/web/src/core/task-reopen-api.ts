import type { components } from '../../../../packages/contracts/openapi/v2/review/2.2.0-review/types';

import { createIdempotencyKey } from './security';
import { SessionEpochChangedError, type SessionRuntime } from './session-runtime';
import { createStage9Request } from './stage9-contract';
import type { CommandExecutionResponse, HttpResponse, PendingCommand, SucceededReceipt } from './types';
import { isStrongTaskEtag, type TaskV2 } from './task-complete-api';

export type TaskReopenRequest = components['schemas']['ReasonRequestV2'];

export interface TaskReopenResourceResult {
  readonly kind: 'resource';
  readonly data: TaskV2;
  readonly etag?: string;
  readonly requestId?: string;
}

export interface TaskReopenPendingResult {
  readonly kind: 'pending';
  readonly commandId: string;
  readonly operationId: 'reopenTaskV2';
  readonly idempotencyKey: string;
  readonly state: 'IN_PROGRESS' | 'RESULT_UNKNOWN';
  readonly recover: () => Promise<TaskReopenResult>;
}

export type TaskReopenResult = TaskReopenResourceResult | TaskReopenPendingResult | SucceededReceipt;

export interface TaskReopenApi {
  reopenTask(taskId: string, etag: string, input: TaskReopenRequest): Promise<TaskReopenResult>;
}

export const TASK_REOPEN_API_KEY = Symbol('task-reopen-api');

export class TaskReopenForbiddenError extends Error {
  constructor() {
    super('Task reopening requires task.reopen.');
    this.name = 'TaskReopenForbiddenError';
  }
}

export class TaskReopenEtagRequiredError extends Error {
  constructor() {
    super('Task reopening requires the current strong task detail ETag.');
    this.name = 'TaskReopenEtagRequiredError';
  }
}

export class TaskReopenRequestInvalidError extends Error {
  constructor() {
    super('The reopening reason does not satisfy ReasonRequestV2.');
    this.name = 'TaskReopenRequestInvalidError';
  }
}

export function createTaskReopenApi(
  runtime: Pick<SessionRuntime, 'snapshot' | 'executeCommand' | 'pendingCommands' | 'recoverPendingCommand'>,
): TaskReopenApi {
  return {
    async reopenTask(taskId, etag, input): Promise<TaskReopenResult> {
      assertTaskReopenAllowed(runtime.snapshot);
      if (!isStrongTaskEtag(etag)) throw new TaskReopenEtagRequiredError();
      const body = normalizeTaskReopenRequest(input);
      const idempotencyKey = createIdempotencyKey();
      try {
        const response = await runtime.executeCommand(createStage9Request('reopenTaskV2', {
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

  function pendingFromCommand(commandId: string, taskId: string): TaskReopenPendingResult {
    const command = runtime.pendingCommands.get(commandId);
    if (command === undefined || command.operationId !== 'reopenTaskV2') {
      throw new Error('The accepted task reopening command was not retained for recovery.');
    }
    return {
      kind: 'pending',
      commandId: command.id,
      operationId: 'reopenTaskV2',
      idempotencyKey: command.idempotencyKey,
      state: command.state === 'result-unknown' ? 'RESULT_UNKNOWN' : 'IN_PROGRESS',
      recover: async () => {
        const response = await runtime.recoverPendingCommand(command.id, {
          shouldHydrateResult: () => false,
        });
        if (response.status === 202) return pendingFromCommand(command.id, taskId);
        return resultFromResponse(response, taskId, true);
      },
    };
  }
}

function normalizeTaskReopenRequest(input: TaskReopenRequest): TaskReopenRequest {
  if (typeof input.reason !== 'string') throw new TaskReopenRequestInvalidError();
  const reason = input.reason.trim();
  if (reason.length === 0 || reason.length > 2048) throw new TaskReopenRequestInvalidError();
  return { reason };
}

function assertTaskReopenAllowed(snapshot: SessionRuntime['snapshot']): void {
  if (snapshot.status !== 'authenticated'
    || snapshot.identity?.capabilities.includes('task.reopen') !== true) {
    throw new TaskReopenForbiddenError();
  }
}

function resultFromResponse(
  response: HttpResponse<unknown> | CommandExecutionResponse<unknown>,
  taskId: string,
  allowCurrentTaskStatus = false,
): TaskReopenResult {
  if (isSucceededReceipt(response.data)) return response.data;
  if (!isTaskResource(response.data)
    || response.data.id !== taskId
    || (!allowCurrentTaskStatus && response.data.status !== 'TODO')) {
    throw new Error(allowCurrentTaskStatus
      ? 'The task reopening recovery did not contain the expected task.'
      : 'The task reopening response did not contain the expected TODO task.');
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
    && (value as { operationId?: unknown }).operationId === 'reopenTaskV2';
}

function headerValue(headers: Readonly<Record<string, string>>, name: string): string | undefined {
  const key = Object.keys(headers).find((candidate) => candidate.toLowerCase() === name.toLowerCase());
  return key === undefined ? undefined : headers[key];
}

export function pendingTaskReopenFromRuntime(
  command: PendingCommand,
  runtime: Pick<SessionRuntime, 'snapshot' | 'recoverPendingCommand' | 'pendingCommands'>,
  taskId: string,
): TaskReopenPendingResult {
  if (command.operationId !== 'reopenTaskV2'
    || command.href !== `/api/v2/tasks/${encodeURIComponent(taskId)}/reopen`) {
    throw new Error('The pending command is not a reopening for this task.');
  }
  return {
    kind: 'pending',
    commandId: command.id,
    operationId: 'reopenTaskV2',
    idempotencyKey: command.idempotencyKey,
    state: command.state === 'result-unknown' ? 'RESULT_UNKNOWN' : 'IN_PROGRESS',
    recover: async () => {
      const response = await runtime.recoverPendingCommand(command.id, {
        shouldHydrateResult: () => false,
      });
      if (response.status === 202) {
        const next = runtime.pendingCommands.get(command.id);
        if (next === undefined) throw new Error('The pending task reopening disappeared during recovery.');
        return pendingTaskReopenFromRuntime(next, runtime, taskId);
      }
      return resultFromResponse(response, taskId, true);
    },
  };
}
