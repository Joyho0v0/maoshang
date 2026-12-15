import type { components } from '../../../../packages/contracts/openapi/v2/review/2.2.0-review/types';

import { createIdempotencyKey } from './security';
import { SessionEpochChangedError, type SessionRuntime } from './session-runtime';
import { createStage9Request } from './stage9-contract';
import type { CommandExecutionResponse, HttpResponse, PendingCommand, SucceededReceipt } from './types';

export type TaskV2 = components['schemas']['TaskV2'];

export interface TaskStartResourceResult {
  readonly kind: 'resource';
  readonly data: TaskV2;
  readonly etag?: string;
  readonly requestId?: string;
}

export interface TaskStartPendingResult {
  readonly kind: 'pending';
  readonly commandId: string;
  readonly operationId: 'startTaskV2';
  readonly idempotencyKey: string;
  readonly state: 'IN_PROGRESS' | 'RESULT_UNKNOWN';
  readonly recover: () => Promise<TaskStartResult>;
}

export type TaskStartResult = TaskStartResourceResult | TaskStartPendingResult | SucceededReceipt;

export interface TaskStartApi {
  startTask(taskId: string, etag: string, note?: string): Promise<TaskStartResult>;
}

export const TASK_START_API_KEY = Symbol('task-start-api');

export class TaskStartForbiddenError extends Error {
  constructor() {
    super('Task start requires task.start.');
    this.name = 'TaskStartForbiddenError';
  }
}

export class TaskStartEtagRequiredError extends Error {
  constructor() {
    super('Task start requires the current task detail ETag.');
    this.name = 'TaskStartEtagRequiredError';
  }
}

export function createTaskStartApi(
  runtime: Pick<SessionRuntime, 'snapshot' | 'executeCommand' | 'pendingCommands' | 'recoverPendingCommand'>,
): TaskStartApi {
  return {
    async startTask(taskId, etag, note): Promise<TaskStartResult> {
      assertTaskStartAllowed(runtime.snapshot);
      if (etag.trim().length === 0) throw new TaskStartEtagRequiredError();
      const idempotencyKey = createIdempotencyKey();
      try {
        const response = await runtime.executeCommand(createStage9Request('startTaskV2', {
          pathParams: { taskId },
          body: note === undefined ? {} : { note },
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

  function pendingFromCommand(commandId: string, taskId: string): TaskStartPendingResult {
    const command = runtime.pendingCommands.get(commandId);
    if (command === undefined || command.operationId !== 'startTaskV2') {
      throw new Error('The accepted task start command was not retained for recovery.');
    }
    return {
      kind: 'pending',
      commandId: command.id,
      operationId: 'startTaskV2',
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

function assertTaskStartAllowed(snapshot: SessionRuntime['snapshot']): void {
  if (snapshot.status !== 'authenticated' || snapshot.identity?.capabilities.includes('task.start') !== true) {
    throw new TaskStartForbiddenError();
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
): TaskStartResult {
  if (isSucceededReceipt(response.data)) return response.data;
  if (!isTaskResource(response.data)
    || response.data.id !== taskId
    || (!allowCurrentTaskStatus && response.data.status !== 'IN_PROGRESS')) {
    throw new Error(allowCurrentTaskStatus
      ? 'The task start recovery did not contain the expected task.'
      : 'The task start response did not contain the expected IN_PROGRESS task.');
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
    && (value as { operationId?: unknown }).operationId === 'startTaskV2';
}

function headerValue(headers: Readonly<Record<string, string>>, name: string): string | undefined {
  const key = Object.keys(headers).find((candidate) => candidate.toLowerCase() === name.toLowerCase());
  return key === undefined ? undefined : headers[key];
}

export function pendingTaskStartFromRuntime(
  command: PendingCommand,
  runtime: Pick<SessionRuntime, 'snapshot' | 'recoverPendingCommand' | 'pendingCommands'>,
  taskId: string,
): TaskStartPendingResult {
  if (command.operationId !== 'startTaskV2' || command.href !== `/api/v2/tasks/${encodeURIComponent(taskId)}/start`) {
    throw new Error('The pending command is not a start for this task.');
  }
  return {
    kind: 'pending',
    commandId: command.id,
    operationId: 'startTaskV2',
    idempotencyKey: command.idempotencyKey,
    state: command.state === 'result-unknown' ? 'RESULT_UNKNOWN' : 'IN_PROGRESS',
    recover: async () => {
      const response = await runtime.recoverPendingCommand(command.id, {
        shouldHydrateResult: () => canReadTask(runtime.snapshot),
      });
      if (response.status === 202) {
        const next = runtime.pendingCommands.get(command.id);
        if (next === undefined) throw new Error('The pending task start disappeared during recovery.');
        return pendingTaskStartFromRuntime(next, runtime, taskId);
      }
      return resultFromResponse(response, taskId, true);
    },
  };
}
