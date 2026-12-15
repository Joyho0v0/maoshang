import type { components } from '../../../../packages/contracts/openapi/v2/review/2.2.0-review/types';

import { createIdempotencyKey } from './security';
import { SessionEpochChangedError, type SessionRuntime } from './session-runtime';
import { createStage9Request, type ReadInput } from './stage9-contract';
import type { CommandExecutionResponse, HttpResponse, PendingCommand, SucceededReceipt } from './types';
import { isStrongTaskEtag } from './task-complete-api';

export type TaskCommentV2 = components['schemas']['TaskCommentV2'];
export type TaskCommentPageV2 = components['schemas']['TaskCommentPageV2'];

export interface TaskCommentListOptions {
  readonly cursor?: string;
}

export interface TaskCommentResourceResult {
  readonly kind: 'resource';
  readonly data: TaskCommentV2;
  readonly etag?: string;
  readonly requestId?: string;
}

export interface TaskCommentPendingResult {
  readonly kind: 'pending';
  readonly commandId: string;
  readonly operationId: 'createTaskCommentV2';
  readonly taskId: string;
  readonly idempotencyKey: string;
  readonly state: 'IN_PROGRESS' | 'RESULT_UNKNOWN';
  readonly recover: () => Promise<TaskCommentResult>;
}

export type TaskCommentResult = TaskCommentResourceResult | TaskCommentPendingResult | SucceededReceipt;

export interface TaskCommentApi {
  listTaskComments(taskId: string, options?: TaskCommentListOptions): Promise<TaskCommentPageV2>;
  createTaskComment(taskId: string, etag: string, body: string): Promise<TaskCommentResult>;
}

export const TASK_COMMENT_API_KEY = Symbol('task-comment-api');

export class TaskCommentReadForbiddenError extends Error {
  constructor() {
    super('Task comments require task.read and current task visibility.');
    this.name = 'TaskCommentReadForbiddenError';
  }
}

export class TaskCommentForbiddenError extends Error {
  constructor() {
    super('Task comments require task.comment.');
    this.name = 'TaskCommentForbiddenError';
  }
}

export class TaskCommentEtagRequiredError extends Error {
  constructor() {
    super('Task comment creation requires the current strong task detail ETag.');
    this.name = 'TaskCommentEtagRequiredError';
  }
}

export class TaskCommentRequestInvalidError extends Error {
  constructor() {
    super('The task comment must contain non-whitespace text and be at most 10,000 Unicode code points.');
    this.name = 'TaskCommentRequestInvalidError';
  }
}

export function createTaskCommentApi(
  runtime: Pick<SessionRuntime, 'snapshot' | 'request' | 'executeCommand' | 'pendingCommands' | 'recoverPendingCommand'>,
): TaskCommentApi {
  return {
    async listTaskComments(taskId, options = {}): Promise<TaskCommentPageV2> {
      assertTaskCommentReadAllowed(runtime.snapshot);
      assertTaskId(taskId);
      const query: NonNullable<ReadInput<'listTaskCommentsV2'>['query']> = {
        'page[size]': 20,
        sort: '-createdAt,-id',
        ...(options.cursor === undefined ? {} : { 'page[after]': options.cursor }),
      };
      const response = await runtime.request<TaskCommentPageV2>(createStage9Request('listTaskCommentsV2', {
        pathParams: { taskId },
        query,
      }));
      return response.data;
    },

    async createTaskComment(taskId, etag, body): Promise<TaskCommentResult> {
      assertTaskCommentAllowed(runtime.snapshot);
      assertTaskId(taskId);
      assertStrongEtag(etag);
      const normalizedBody = validateCommentBody(body);
      const idempotencyKey = createIdempotencyKey();
      try {
        const response = await runtime.executeCommand(createStage9Request('createTaskCommentV2', {
          pathParams: { taskId },
          body: { body: normalizedBody },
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

  function pendingFromCommand(commandId: string, taskId: string): TaskCommentPendingResult {
    const command = runtime.pendingCommands.get(commandId);
    if (command === undefined || command.operationId !== 'createTaskCommentV2') {
      throw new Error('The accepted task comment command was not retained for recovery.');
    }
    return {
      kind: 'pending',
      commandId: command.id,
      operationId: 'createTaskCommentV2',
      taskId,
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

export function pendingTaskCommentFromRuntime(
  command: PendingCommand,
  runtime: Pick<SessionRuntime, 'snapshot' | 'recoverPendingCommand' | 'pendingCommands'>,
  taskId: string,
): TaskCommentPendingResult {
  if (command.operationId !== 'createTaskCommentV2'
    || command.method !== 'POST'
    || command.href !== `/api/v2/tasks/${encodeURIComponent(taskId)}/comments`) {
    throw new Error('The pending command is not a comment publish for this task.');
  }
  return {
    kind: 'pending',
    commandId: command.id,
    operationId: 'createTaskCommentV2',
    taskId,
    idempotencyKey: command.idempotencyKey,
    state: command.state === 'result-unknown' || command.state === 'recovery-required' ? 'RESULT_UNKNOWN' : 'IN_PROGRESS',
    recover: async () => {
      const response = await runtime.recoverPendingCommand(command.id, { shouldHydrateResult: () => false });
      if (response.status === 202) {
        const next = runtime.pendingCommands.get(command.id);
        if (next === undefined) throw new Error('The pending comment command disappeared during recovery.');
        return pendingTaskCommentFromRuntime(next, runtime, taskId);
      }
      return resultFromResponse(response, taskId, true);
    },
  };
}

function assertTaskCommentReadAllowed(snapshot: SessionRuntime['snapshot']): void {
  if (snapshot.status !== 'authenticated' || snapshot.identity?.capabilities.includes('task.read') !== true) {
    throw new TaskCommentReadForbiddenError();
  }
}

function assertTaskCommentAllowed(snapshot: SessionRuntime['snapshot']): void {
  if (snapshot.status !== 'authenticated' || snapshot.identity?.capabilities.includes('task.comment') !== true) {
    throw new TaskCommentForbiddenError();
  }
}

function assertTaskId(taskId: string): void {
  if (!isUuid(taskId)) throw new TaskCommentRequestInvalidError();
}

function assertStrongEtag(etag: string): void {
  if (!isStrongTaskEtag(etag)) throw new TaskCommentEtagRequiredError();
}

function validateCommentBody(body: string): string {
  if (typeof body !== 'string' || body.trim().length === 0 || [...body].length > 10_000) {
    throw new TaskCommentRequestInvalidError();
  }
  return body;
}

function resultFromResponse(
  response: HttpResponse<unknown> | CommandExecutionResponse<unknown>,
  taskId: string,
  allowReplayedComment = false,
): TaskCommentResult {
  if (isSucceededReceipt(response.data)) return response.data;
  if (!isTaskComment(response.data) || response.data.taskId !== taskId) {
    throw new Error(allowReplayedComment
      ? 'The task comment recovery did not contain the expected task comment.'
      : 'The task comment response did not contain the expected task comment.');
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

function isTaskComment(value: unknown): value is TaskCommentV2 {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as { id?: unknown; taskId?: unknown; body?: unknown; attachments?: unknown };
  return typeof candidate.id === 'string'
    && typeof candidate.taskId === 'string'
    && typeof candidate.body === 'string'
    && Array.isArray(candidate.attachments);
}

function isSucceededReceipt(value: unknown): value is SucceededReceipt {
  return typeof value === 'object' && value !== null
    && (value as { kind?: unknown }).kind === 'succeeded-receipt'
    && (value as { operationId?: unknown }).operationId === 'createTaskCommentV2';
}

function headerValue(headers: Readonly<Record<string, string>>, name: string): string | undefined {
  const key = Object.keys(headers).find((candidate) => candidate.toLowerCase() === name.toLowerCase());
  return key === undefined ? undefined : headers[key];
}

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}
