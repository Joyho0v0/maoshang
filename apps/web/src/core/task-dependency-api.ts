import type { components } from '../../../../packages/contracts/openapi/v2/review/2.2.0-review/types';

import { createIdempotencyKey } from './security';
import { SessionEpochChangedError, type SessionRuntime } from './session-runtime';
import { createStage9Request } from './stage9-contract';
import type { CommandExecutionResponse, HttpResponse, PendingCommand, SucceededReceipt } from './types';
import { isStrongTaskEtag } from './task-complete-api';
import type { TaskV2 } from './task-read-api';

export type TaskDependencyAddRequest = components['schemas']['TaskDependencyAddRequestV2'];
export type TaskDependencyRemoveRequest = components['schemas']['ReasonRequestV2'];

export interface TaskDependencyResourceResult {
  readonly kind: 'resource';
  readonly data: TaskV2;
  readonly etag?: string;
  readonly requestId?: string;
}

export interface TaskDependencyPendingResult {
  readonly kind: 'pending';
  readonly commandId: string;
  readonly operationId: 'addTaskDependencyV2' | 'removeTaskDependencyV2';
  readonly taskId: string;
  readonly dependsOnTaskId: string;
  readonly idempotencyKey: string;
  readonly state: 'IN_PROGRESS' | 'RESULT_UNKNOWN';
  readonly recover: () => Promise<TaskDependencyResult>;
}

export type TaskDependencyResult = TaskDependencyResourceResult | TaskDependencyPendingResult | SucceededReceipt;

export interface TaskDependencyApi {
  addTaskDependency(taskId: string, etag: string, dependsOnTaskId: string): Promise<TaskDependencyResult>;
  removeTaskDependency(
    taskId: string,
    dependsOnTaskId: string,
    etag: string,
    input: TaskDependencyRemoveRequest,
  ): Promise<TaskDependencyResult>;
}

export const TASK_DEPENDENCY_API_KEY = Symbol('task-dependency-api');

export class TaskDependencyForbiddenError extends Error {
  constructor() {
    super('Task dependency changes require task.dependency and the operation capability.');
    this.name = 'TaskDependencyForbiddenError';
  }
}

export class TaskDependencyEtagRequiredError extends Error {
  constructor() {
    super('Task dependency changes require the current strong task detail ETag.');
    this.name = 'TaskDependencyEtagRequiredError';
  }
}

export class TaskDependencyRequestInvalidError extends Error {
  constructor() {
    super('The task dependency request does not satisfy the signed request schema.');
    this.name = 'TaskDependencyRequestInvalidError';
  }
}

export function createTaskDependencyApi(
  runtime: Pick<SessionRuntime, 'snapshot' | 'executeCommand' | 'pendingCommands' | 'recoverPendingCommand'>,
): TaskDependencyApi {
  return {
    async addTaskDependency(taskId, etag, dependsOnTaskId): Promise<TaskDependencyResult> {
      assertTaskDependencyAllowed(runtime.snapshot, 'task.addDependency');
      assertStrongEtag(etag);
      assertDependencyIds(taskId, dependsOnTaskId);
      const idempotencyKey = createIdempotencyKey();
      try {
        const response = await runtime.executeCommand(createStage9Request('addTaskDependencyV2', {
          pathParams: { taskId },
          body: { dependsOnTaskId },
          idempotencyKey,
          etag,
        }));
        if (response.status === 202) return pendingFromCommand(response.commandId, taskId, dependsOnTaskId);
        return resultFromResponse(response, taskId);
      } catch (error) {
        return recoverIfCommandAccepted(error, idempotencyKey, taskId, dependsOnTaskId);
      }
    },

    async removeTaskDependency(taskId, dependsOnTaskId, etag, input): Promise<TaskDependencyResult> {
      assertTaskDependencyAllowed(runtime.snapshot, 'task.removeDependency');
      assertStrongEtag(etag);
      assertDependencyIds(taskId, dependsOnTaskId);
      const reason = normalizeReason(input);
      const idempotencyKey = createIdempotencyKey();
      try {
        const response = await runtime.executeCommand(createStage9Request('removeTaskDependencyV2', {
          pathParams: { taskId, dependsOnTaskId },
          body: { reason },
          idempotencyKey,
          etag,
        }));
        if (response.status === 202) return pendingFromCommand(response.commandId, taskId, dependsOnTaskId);
        return resultFromResponse(response, taskId);
      } catch (error) {
        return recoverIfCommandAccepted(error, idempotencyKey, taskId, dependsOnTaskId);
      }
    },
  };

  function recoverIfCommandAccepted(
    error: unknown,
    idempotencyKey: string,
    taskId: string,
    dependsOnTaskId: string,
  ): TaskDependencyResult {
    const pending = runtime.pendingCommands.findByIdempotencyKey(idempotencyKey);
    if (pending !== undefined && runtime.snapshot.epoch !== pending.sessionEpoch) {
      throw new SessionEpochChangedError();
    }
    if (pending?.status === 'in-flight'
      && (pending.state === 'result-unknown' || pending.state === 'querying-status')) {
      return pendingFromCommand(pending.id, taskId, dependsOnTaskId);
    }
    throw error;
  }

  function pendingFromCommand(commandId: string, taskId: string, dependsOnTaskId: string): TaskDependencyPendingResult {
    const command = runtime.pendingCommands.get(commandId);
    const operationId = command?.operationId;
    if (command === undefined || operationId === undefined || !isDependencyOperation(operationId)) {
      throw new Error('The accepted task dependency command was not retained for recovery.');
    }
    return {
      kind: 'pending',
      commandId: command.id,
      operationId,
      taskId,
      dependsOnTaskId,
      idempotencyKey: command.idempotencyKey,
      state: command.state === 'result-unknown' ? 'RESULT_UNKNOWN' : 'IN_PROGRESS',
      recover: async () => {
        const response = await runtime.recoverPendingCommand(command.id, { shouldHydrateResult: () => false });
        if (response.status === 202) return pendingFromCommand(command.id, taskId, dependsOnTaskId);
        return resultFromResponse(response, taskId, true);
      },
    };
  }
}

export function pendingTaskDependencyFromRuntime(
  command: PendingCommand,
  runtime: Pick<SessionRuntime, 'snapshot' | 'recoverPendingCommand' | 'pendingCommands'>,
  taskId: string,
  dependsOnTaskId: string,
): TaskDependencyPendingResult {
  const operationId = command.operationId;
  if (operationId === undefined || !isDependencyOperation(operationId)) {
    throw new Error('The pending command is not a task dependency change.');
  }
  const expectedHref = operationId === 'addTaskDependencyV2'
    ? `/api/v2/tasks/${encodeURIComponent(taskId)}/dependencies`
    : `/api/v2/tasks/${encodeURIComponent(taskId)}/dependencies/${encodeURIComponent(dependsOnTaskId)}`;
  if (command.href !== expectedHref) throw new Error('The pending task dependency command targets a different resource.');
  return {
    kind: 'pending',
    commandId: command.id,
    operationId,
    taskId,
    dependsOnTaskId,
    idempotencyKey: command.idempotencyKey,
    state: command.state === 'result-unknown' ? 'RESULT_UNKNOWN' : 'IN_PROGRESS',
    recover: async () => {
      const response = await runtime.recoverPendingCommand(command.id, { shouldHydrateResult: () => false });
      if (response.status === 202) {
        const next = runtime.pendingCommands.get(command.id);
        if (next === undefined) throw new Error('The pending task dependency command disappeared during recovery.');
        return pendingTaskDependencyFromRuntime(next, runtime, taskId, dependsOnTaskId);
      }
      return resultFromResponse(response, taskId, true);
    },
  };
}

function assertTaskDependencyAllowed(
  snapshot: SessionRuntime['snapshot'],
  operationCapability: 'task.addDependency' | 'task.removeDependency',
): void {
  const capabilities = snapshot.identity?.capabilities;
  if (snapshot.status !== 'authenticated'
    || capabilities?.includes('task.dependency') !== true
    || capabilities.includes(operationCapability) !== true) {
    throw new TaskDependencyForbiddenError();
  }
}

function assertStrongEtag(etag: string): void {
  if (!isStrongTaskEtag(etag)) throw new TaskDependencyEtagRequiredError();
}

function assertDependencyIds(taskId: string, dependsOnTaskId: string): void {
  if (!isUuid(taskId) || !isUuid(dependsOnTaskId) || taskId === dependsOnTaskId) {
    throw new TaskDependencyRequestInvalidError();
  }
}

function normalizeReason(input: TaskDependencyRemoveRequest): string {
  if (typeof input !== 'object' || input === null || typeof input.reason !== 'string') {
    throw new TaskDependencyRequestInvalidError();
  }
  const reason = input.reason.trim();
  if (reason.length === 0 || reason.length > 2048) throw new TaskDependencyRequestInvalidError();
  return reason;
}

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function isDependencyOperation(value: string): value is 'addTaskDependencyV2' | 'removeTaskDependencyV2' {
  return value === 'addTaskDependencyV2' || value === 'removeTaskDependencyV2';
}

function resultFromResponse(
  response: HttpResponse<unknown> | CommandExecutionResponse<unknown>,
  taskId: string,
  allowCurrentTaskStatus = false,
): TaskDependencyResult {
  if (isSucceededReceipt(response.data)) return response.data;
  if (!isTaskResource(response.data) || response.data.id !== taskId) {
    throw new Error(allowCurrentTaskStatus
      ? 'The task dependency recovery did not contain the expected task.'
      : 'The task dependency response did not contain the expected task.');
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
    && isDependencyOperation(String((value as { operationId?: unknown }).operationId));
}

function headerValue(headers: Readonly<Record<string, string>>, name: string): string | undefined {
  const key = Object.keys(headers).find((candidate) => candidate.toLowerCase() === name.toLowerCase());
  return key === undefined ? undefined : headers[key];
}
