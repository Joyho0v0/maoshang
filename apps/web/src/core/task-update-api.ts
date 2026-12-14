import type { components } from '../../../../packages/contracts/openapi/v2/review/2.2.0-review/types';

import { createIdempotencyKey } from './security';
import { SessionEpochChangedError, type SessionRuntime } from './session-runtime';
import { createStage9Request } from './stage9-contract';
import type { CommandExecutionResponse, HttpResponse, PendingCommand, SucceededReceipt } from './types';
import { isStrongTaskEtag } from './task-complete-api';
import type { TaskV2 } from './task-read-api';

export type TaskUpdateRequest = components['schemas']['TaskUpdateRequestV2'];

export interface TaskUpdateResourceResult {
  readonly kind: 'resource';
  readonly data: TaskV2;
  readonly etag?: string;
  readonly requestId?: string;
}

export interface TaskUpdatePendingResult {
  readonly kind: 'pending';
  readonly commandId: string;
  readonly operationId: 'updateTaskV2';
  readonly idempotencyKey: string;
  readonly state: 'IN_PROGRESS' | 'RESULT_UNKNOWN';
  readonly recover: () => Promise<TaskUpdateResult>;
}

export type TaskUpdateResult = TaskUpdateResourceResult | TaskUpdatePendingResult | SucceededReceipt;

export interface TaskUpdateApi {
  updateTask(taskId: string, etag: string, input: TaskUpdateRequest): Promise<TaskUpdateResult>;
}

export const TASK_UPDATE_API_KEY = Symbol('task-update-api');

export class TaskUpdateForbiddenError extends Error {
  constructor() {
    super('Task updates require task.update.');
    this.name = 'TaskUpdateForbiddenError';
  }
}

export class TaskUpdateEtagRequiredError extends Error {
  constructor() {
    super('Task updates require the current strong task detail ETag.');
    this.name = 'TaskUpdateEtagRequiredError';
  }
}

export class TaskUpdateRequestInvalidError extends Error {
  constructor() {
    super('The task update request does not satisfy TaskUpdateRequestV2.');
    this.name = 'TaskUpdateRequestInvalidError';
  }
}

export function createTaskUpdateApi(
  runtime: Pick<SessionRuntime, 'snapshot' | 'executeCommand' | 'pendingCommands' | 'recoverPendingCommand'>,
): TaskUpdateApi {
  return {
    async updateTask(taskId, etag, input): Promise<TaskUpdateResult> {
      assertTaskUpdateAllowed(runtime.snapshot);
      if (!isStrongTaskEtag(etag)) throw new TaskUpdateEtagRequiredError();
      const body = normalizeTaskUpdateRequest(input);
      const idempotencyKey = createIdempotencyKey();
      try {
        const response = await runtime.executeCommand(createStage9Request('updateTaskV2', {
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

  function pendingFromCommand(commandId: string, taskId: string): TaskUpdatePendingResult {
    const command = runtime.pendingCommands.get(commandId);
    if (command === undefined || command.operationId !== 'updateTaskV2') {
      throw new Error('The accepted task update command was not retained for recovery.');
    }
    return {
      kind: 'pending',
      commandId: command.id,
      operationId: 'updateTaskV2',
      idempotencyKey: command.idempotencyKey,
      state: command.state === 'result-unknown' ? 'RESULT_UNKNOWN' : 'IN_PROGRESS',
      recover: async () => {
        const response = await runtime.recoverPendingCommand(command.id, { shouldHydrateResult: () => false });
        if (response.status === 202) return pendingFromCommand(command.id, taskId);
        return resultFromResponse(response, taskId, true);
      },
    };
  }
}

function normalizeTaskUpdateRequest(input: TaskUpdateRequest): TaskUpdateRequest {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    throw new TaskUpdateRequestInvalidError();
  }
  const entries = Object.entries(input);
  if (entries.length === 0) throw new TaskUpdateRequestInvalidError();

  const normalized: Record<string, unknown> = {};
  for (const [field, value] of entries) {
    switch (field) {
      case 'title': {
        if (typeof value !== 'string') throw new TaskUpdateRequestInvalidError();
        const title = value.trim();
        if (title.length === 0 || title.length > 256) throw new TaskUpdateRequestInvalidError();
        normalized.title = title;
        break;
      }
      case 'description': {
        if (value === null) {
          normalized.description = null;
          break;
        }
        if (typeof value !== 'string') throw new TaskUpdateRequestInvalidError();
        const description = value.trim();
        if (description.length === 0 || description.length > 4096) throw new TaskUpdateRequestInvalidError();
        normalized.description = description;
        break;
      }
      case 'priority':
        if (!['LOW', 'MEDIUM', 'HIGH', 'URGENT'].includes(String(value))) throw new TaskUpdateRequestInvalidError();
        normalized.priority = value;
        break;
      case 'dueAt': {
        if (value === null) {
          normalized.dueAt = null;
          break;
        }
        const dueAt = typeof value === 'string' ? normalizeDateTime(value) : undefined;
        if (dueAt === undefined) throw new TaskUpdateRequestInvalidError();
        normalized.dueAt = dueAt;
        break;
      }
      case 'progress':
        if (typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value > 99) {
          throw new TaskUpdateRequestInvalidError();
        }
        normalized.progress = value;
        break;
      default:
        throw new TaskUpdateRequestInvalidError();
    }
  }
  return normalized as TaskUpdateRequest;
}

function normalizeDateTime(value: string): string | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d+))?(Z|([+-])(\d{2}):(\d{2}))$/.exec(value);
  if (match === null) return undefined;

  const [, yearText, monthText, dayText, hourText, minuteText, secondText, fraction, , sign, offsetHourText, offsetMinuteText] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const hour = Number(hourText);
  const minute = Number(minuteText);
  const second = Number(secondText);
  const milliseconds = Number((fraction ?? '').slice(0, 3).padEnd(3, '0'));
  const wallClock = new Date(0);
  wallClock.setUTCFullYear(year, month - 1, day);
  wallClock.setUTCHours(hour, minute, second, milliseconds);
  if (wallClock.getUTCFullYear() !== year
    || wallClock.getUTCMonth() !== month - 1
    || wallClock.getUTCDate() !== day
    || wallClock.getUTCHours() !== hour
    || wallClock.getUTCMinutes() !== minute
    || wallClock.getUTCSeconds() !== second
    || wallClock.getUTCMilliseconds() !== milliseconds) return undefined;

  const offsetHours = Number(offsetHourText ?? '0');
  const offsetMinutes = Number(offsetMinuteText ?? '0');
  if (offsetHours > 23 || offsetMinutes > 59) return undefined;
  const signedOffsetMinutes = (offsetHours * 60 + offsetMinutes) * (sign === '+' ? 1 : -1);
  const timestamp = Date.parse(value);
  const expectedTimestamp = wallClock.getTime() - signedOffsetMinutes * 60_000;
  if (!Number.isFinite(timestamp) || timestamp !== expectedTimestamp) return undefined;
  return new Date(timestamp).toISOString();
}

function assertTaskUpdateAllowed(snapshot: SessionRuntime['snapshot']): void {
  if (snapshot.status !== 'authenticated'
    || snapshot.identity?.capabilities.includes('task.update') !== true) {
    throw new TaskUpdateForbiddenError();
  }
}

function resultFromResponse(
  response: HttpResponse<unknown> | CommandExecutionResponse<unknown>,
  taskId: string,
  allowCurrentTaskStatus = false,
): TaskUpdateResult {
  if (isSucceededReceipt(response.data)) return response.data;
  if (!isTaskResource(response.data) || response.data.id !== taskId) {
    throw new Error(allowCurrentTaskStatus
      ? 'The task update recovery did not contain the expected task.'
      : 'The task update response did not contain the expected task.');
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
    && ['TODO', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'].includes(String(status));
}

function isSucceededReceipt(value: unknown): value is SucceededReceipt {
  return typeof value === 'object' && value !== null
    && (value as { kind?: unknown }).kind === 'succeeded-receipt'
    && (value as { operationId?: unknown }).operationId === 'updateTaskV2';
}

function headerValue(headers: Readonly<Record<string, string>>, name: string): string | undefined {
  const key = Object.keys(headers).find((candidate) => candidate.toLowerCase() === name.toLowerCase());
  return key === undefined ? undefined : headers[key];
}

export function pendingTaskUpdateFromRuntime(
  command: PendingCommand,
  runtime: Pick<SessionRuntime, 'snapshot' | 'recoverPendingCommand' | 'pendingCommands'>,
  taskId: string,
): TaskUpdatePendingResult {
  if (command.operationId !== 'updateTaskV2'
    || command.href !== `/api/v2/tasks/${encodeURIComponent(taskId)}`) {
    throw new Error('The pending command is not an update for this task.');
  }
  return {
    kind: 'pending',
    commandId: command.id,
    operationId: 'updateTaskV2',
    idempotencyKey: command.idempotencyKey,
    state: command.state === 'result-unknown' ? 'RESULT_UNKNOWN' : 'IN_PROGRESS',
    recover: async () => {
      const response = await runtime.recoverPendingCommand(command.id, { shouldHydrateResult: () => false });
      if (response.status === 202) {
        const next = runtime.pendingCommands.get(command.id);
        if (next === undefined) throw new Error('The pending task update disappeared during recovery.');
        return pendingTaskUpdateFromRuntime(next, runtime, taskId);
      }
      return resultFromResponse(response, taskId, true);
    },
  };
}
