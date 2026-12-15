import type { components } from '../../../../packages/contracts/openapi/v2/review/2.2.0-review/types';

import { createIdempotencyKey } from './security';
import { SessionEpochChangedError, type SessionRuntime } from './session-runtime';
import { createStage9Request } from './stage9-contract';
import type { CommandExecutionResponse, HttpResponse, PendingCommand, SucceededReceipt } from './types';
import { isStrongTaskEtag, type TaskV2 } from './task-complete-api';

export type TaskReassignRequest = components['schemas']['ReassignRequestV2'];

export interface TaskReassignResourceResult {
  readonly kind: 'resource';
  readonly data: TaskV2;
  readonly etag?: string;
  readonly requestId?: string;
}

export interface TaskReassignPendingResult {
  readonly kind: 'pending';
  readonly commandId: string;
  readonly operationId: 'reassignTaskV2';
  readonly idempotencyKey: string;
  readonly state: 'IN_PROGRESS' | 'RESULT_UNKNOWN';
  readonly recover: () => Promise<TaskReassignResult>;
}

export type TaskReassignResult = TaskReassignResourceResult | TaskReassignPendingResult | SucceededReceipt;

export interface TaskReassignApi {
  reassignTask(taskId: string, etag: string, input: TaskReassignRequest): Promise<TaskReassignResult>;
}

export const TASK_REASSIGN_API_KEY = Symbol('task-reassign-api');

export class TaskReassignForbiddenError extends Error {
  constructor() {
    super('Task reassignment requires task.reassign.');
    this.name = 'TaskReassignForbiddenError';
  }
}

export class TaskReassignEtagRequiredError extends Error {
  constructor() {
    super('Task reassignment requires the current strong task detail ETag.');
    this.name = 'TaskReassignEtagRequiredError';
  }
}

export class TaskReassignRequestInvalidError extends Error {
  constructor() {
    super('The task reassignment request does not satisfy ReassignRequestV2.');
    this.name = 'TaskReassignRequestInvalidError';
  }
}

export function createTaskReassignApi(
  runtime: Pick<SessionRuntime, 'snapshot' | 'executeCommand' | 'pendingCommands' | 'recoverPendingCommand'>,
): TaskReassignApi {
  return {
    async reassignTask(taskId, etag, input): Promise<TaskReassignResult> {
      assertTaskReassignAllowed(runtime.snapshot);
      if (!isStrongTaskEtag(etag)) throw new TaskReassignEtagRequiredError();
      const body = normalizeTaskReassignRequest(input);
      const idempotencyKey = createIdempotencyKey();
      try {
        const response = await runtime.executeCommand(createStage9Request('reassignTaskV2', {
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

  function pendingFromCommand(commandId: string, taskId: string): TaskReassignPendingResult {
    const command = runtime.pendingCommands.get(commandId);
    if (command === undefined || command.operationId !== 'reassignTaskV2') {
      throw new Error('The accepted task reassignment command was not retained for recovery.');
    }
    return {
      kind: 'pending',
      commandId: command.id,
      operationId: 'reassignTaskV2',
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

function normalizeTaskReassignRequest(input: TaskReassignRequest): TaskReassignRequest {
  if (input.assigneeUserId !== null && !isUuid(input.assigneeUserId)) {
    throw new TaskReassignRequestInvalidError();
  }
  if (typeof input.reason !== 'string') throw new TaskReassignRequestInvalidError();
  const reason = input.reason.trim();
  if (reason.length === 0 || reason.length > 2048) throw new TaskReassignRequestInvalidError();
  return { assigneeUserId: input.assigneeUserId, reason };
}

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function assertTaskReassignAllowed(snapshot: SessionRuntime['snapshot']): void {
  if (snapshot.status !== 'authenticated'
    || snapshot.identity?.capabilities.includes('task.reassign') !== true) {
    throw new TaskReassignForbiddenError();
  }
}

function resultFromResponse(
  response: HttpResponse<unknown> | CommandExecutionResponse<unknown>,
  taskId: string,
  allowCurrentTaskStatus = false,
): TaskReassignResult {
  if (isSucceededReceipt(response.data)) return response.data;
  if (!isTaskResource(response.data) || response.data.id !== taskId) {
    throw new Error(allowCurrentTaskStatus
      ? 'The task reassignment recovery did not contain the expected task.'
      : 'The task reassignment response did not contain the expected task.');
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
  return typeof value === 'object' && value !== null
    && typeof (value as { id?: unknown }).id === 'string'
    && ['TODO', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'].includes(String((value as { status?: unknown }).status));
}

function isSucceededReceipt(value: unknown): value is SucceededReceipt {
  return typeof value === 'object' && value !== null
    && (value as { kind?: unknown }).kind === 'succeeded-receipt'
    && (value as { operationId?: unknown }).operationId === 'reassignTaskV2';
}

function headerValue(headers: Readonly<Record<string, string>>, name: string): string | undefined {
  const key = Object.keys(headers).find((candidate) => candidate.toLowerCase() === name.toLowerCase());
  return key === undefined ? undefined : headers[key];
}

export function pendingTaskReassignFromRuntime(
  command: PendingCommand,
  runtime: Pick<SessionRuntime, 'snapshot' | 'recoverPendingCommand' | 'pendingCommands'>,
  taskId: string,
): TaskReassignPendingResult {
  if (command.operationId !== 'reassignTaskV2'
    || command.href !== `/api/v2/tasks/${encodeURIComponent(taskId)}/reassign`) {
    throw new Error('The pending command is not a reassignment for this task.');
  }
  return {
    kind: 'pending',
    commandId: command.id,
    operationId: 'reassignTaskV2',
    idempotencyKey: command.idempotencyKey,
    state: command.state === 'result-unknown' ? 'RESULT_UNKNOWN' : 'IN_PROGRESS',
    recover: async () => {
      const response = await runtime.recoverPendingCommand(command.id, {
        shouldHydrateResult: () => false,
      });
      if (response.status === 202) {
        const next = runtime.pendingCommands.get(command.id);
        if (next === undefined) throw new Error('The pending task reassignment disappeared during recovery.');
        return pendingTaskReassignFromRuntime(next, runtime, taskId);
      }
      return resultFromResponse(response, taskId, true);
    },
  };
}
