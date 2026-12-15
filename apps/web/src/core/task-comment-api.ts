import type { components } from '../../../../packages/contracts/openapi/v2/review/2.2.5-review/types';

import { createIdempotencyKey, createSignedTransferClient } from './security';
import { SessionEpochChangedError, type SessionRuntime } from './session-runtime';
import { createStage9Request, type ReadInput } from './stage9-contract';
import type { CommandExecutionResponse, HttpResponse, PendingCommand, SucceededReceipt } from './types';
import { isStrongTaskEtag } from './task-complete-api';

export type TaskCommentV2 = components['schemas']['TaskCommentV2'];
export type TaskCommentPageV2 = components['schemas']['TaskCommentPageV2'];
export type TaskCommentFileReferenceV2 = components['schemas']['TaskCommentFileReferenceV2'];
type FileDownloadIntentV2 = components['schemas']['FileDownloadIntentV2'];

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

export interface TaskCommentDetachPendingResult {
  readonly kind: 'pending';
  readonly commandId: string;
  readonly operationId: 'detachTaskCommentAttachmentV2';
  readonly taskId: string;
  readonly commentId: string;
  readonly fileId: string;
  readonly idempotencyKey: string;
  readonly state: 'IN_PROGRESS' | 'RESULT_UNKNOWN';
  readonly recover: () => Promise<TaskCommentDetachResult>;
}

export type TaskCommentResult = TaskCommentResourceResult | TaskCommentPendingResult | SucceededReceipt;
export type TaskCommentDetachResult = TaskCommentResourceResult | TaskCommentDetachPendingResult | SucceededReceipt;

export interface TaskCommentApi {
  listTaskComments(taskId: string, options?: TaskCommentListOptions): Promise<TaskCommentPageV2>;
  createTaskComment(taskId: string, etag: string, body: string, fileIds?: readonly string[]): Promise<TaskCommentResult>;
  detachTaskCommentAttachment(
    taskId: string,
    commentId: string,
    fileId: string,
    etag: string,
    reason: string,
  ): Promise<TaskCommentDetachResult>;
  downloadTaskCommentAttachment(fileId: string): Promise<Response>;
}

export interface TaskCommentApiOptions {
  readonly fetch?: typeof fetch;
  readonly now?: () => Date;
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
    super('Task comment mutation requires the current strong task detail ETag.');
    this.name = 'TaskCommentEtagRequiredError';
  }
}

export class TaskCommentRequestInvalidError extends Error {
  constructor() {
    super('The task comment request does not satisfy the signed request schema.');
    this.name = 'TaskCommentRequestInvalidError';
  }
}

export function createTaskCommentApi(
  runtime: Pick<SessionRuntime, 'snapshot' | 'request' | 'executeCommand' | 'pendingCommands' | 'recoverPendingCommand'>,
  options: TaskCommentApiOptions = {},
): TaskCommentApi {
  const signedTransfer = createSignedTransferClient(options.fetch);
  const now = options.now ?? (() => new Date());
  return {
    async listTaskComments(taskId, listOptions = {}): Promise<TaskCommentPageV2> {
      assertTaskCommentReadAllowed(runtime.snapshot);
      assertTaskId(taskId);
      const query: NonNullable<ReadInput<'listTaskCommentsV2'>['query']> = {
        'page[size]': 20,
        sort: '-createdAt,-id',
        ...(listOptions.cursor === undefined ? {} : { 'page[after]': listOptions.cursor }),
      };
      const response = await runtime.request<TaskCommentPageV2>(createStage9Request('listTaskCommentsV2', {
        pathParams: { taskId },
        query,
      }));
      return response.data;
    },

    async createTaskComment(taskId, etag, body, fileIds = []): Promise<TaskCommentResult> {
      assertTaskCommentAllowed(runtime.snapshot);
      assertTaskId(taskId);
      assertStrongEtag(etag);
      const normalizedBody = validateCommentBody(body);
      const normalizedFileIds = validateFileIds(fileIds);
      const idempotencyKey = createIdempotencyKey();
      try {
        const response = await runtime.executeCommand(createStage9Request('createTaskCommentV2', {
          pathParams: { taskId },
          body: { body: normalizedBody, ...(normalizedFileIds.length > 0 ? { fileIds: normalizedFileIds } : {}) },
          idempotencyKey,
          etag,
        }));
        if (response.status === 202) return pendingFromCreateCommand(response.commandId, taskId);
        return resultFromResponse(response, taskId, 'createTaskCommentV2');
      } catch (error) {
        const pending = runtime.pendingCommands.findByIdempotencyKey(idempotencyKey);
        if (pending !== undefined && runtime.snapshot.epoch !== pending.sessionEpoch) {
          throw new SessionEpochChangedError();
        }
        if (pending?.status === 'in-flight'
          && (pending.state === 'result-unknown' || pending.state === 'querying-status')) {
          return pendingFromCreateCommand(pending.id, taskId);
        }
        throw error;
      }
    },

    async detachTaskCommentAttachment(taskId, commentId, fileId, etag, reason): Promise<TaskCommentDetachResult> {
      assertTaskCommentAllowed(runtime.snapshot);
      assertTaskId(taskId);
      assertTaskId(commentId);
      assertTaskId(fileId);
      assertStrongEtag(etag);
      const normalizedReason = validateDetachReason(reason);
      const idempotencyKey = createIdempotencyKey();
      try {
        const response = await runtime.executeCommand(createStage9Request('detachTaskCommentAttachmentV2', {
          pathParams: { taskId, commentId, fileId },
          body: { reason: normalizedReason },
          idempotencyKey,
          etag,
        }));
        if (response.status === 202) return pendingFromDetachCommand(response.commandId, taskId, commentId, fileId);
        return detachResultFromResponse(response, taskId, commentId, fileId);
      } catch (error) {
        const pending = runtime.pendingCommands.findByIdempotencyKey(idempotencyKey);
        if (pending !== undefined && runtime.snapshot.epoch !== pending.sessionEpoch) {
          throw new SessionEpochChangedError();
        }
        if (pending?.status === 'in-flight'
          && (pending.state === 'result-unknown' || pending.state === 'querying-status')) {
          return pendingFromDetachCommand(pending.id, taskId, commentId, fileId);
        }
        throw error;
      }
    },

    async downloadTaskCommentAttachment(fileId): Promise<Response> {
      assertTaskId(fileId);
      const response = await runtime.request<FileDownloadIntentV2>(createStage9Request('createFileDownloadIntentV2', {
        pathParams: { fileId },
      }));
      const intent = response.data;
      validateDownloadIntent(intent, fileId, now());
      const transferred = await signedTransfer.send(intent.transfer.locator, {
        method: intent.transfer.method,
        headers: intent.transfer.headers,
      });
      if (!transferred.ok) throw new Error('The Files attachment download failed.');
      return transferred;
    },
  };

  function pendingFromCreateCommand(commandId: string, taskId: string): TaskCommentPendingResult {
    const command = runtime.pendingCommands.get(commandId);
    if (command === undefined || command.operationId !== 'createTaskCommentV2') {
      throw new Error('The accepted task comment command was not retained for recovery.');
    }
    return {
      kind: 'pending', commandId: command.id, operationId: 'createTaskCommentV2', taskId,
      idempotencyKey: command.idempotencyKey,
      state: pendingState(command),
      recover: async () => {
        const response = await runtime.recoverPendingCommand(command.id, { shouldHydrateResult: () => false });
        if (response.status === 202) return pendingFromCreateCommand(command.id, taskId);
        return resultFromResponse(response, taskId, 'createTaskCommentV2', true);
      },
    };
  }

  function pendingFromDetachCommand(
    commandId: string,
    taskId: string,
    commentId: string,
    fileId: string,
  ): TaskCommentDetachPendingResult {
    const command = runtime.pendingCommands.get(commandId);
    if (command === undefined || command.operationId !== 'detachTaskCommentAttachmentV2') {
      throw new Error('The accepted attachment detach command was not retained for recovery.');
    }
    return {
      kind: 'pending', commandId: command.id, operationId: 'detachTaskCommentAttachmentV2', taskId, commentId, fileId,
      idempotencyKey: command.idempotencyKey,
      state: pendingState(command),
      recover: async () => {
        const response = await runtime.recoverPendingCommand(command.id, { shouldHydrateResult: () => false });
        if (response.status === 202) return pendingFromDetachCommand(command.id, taskId, commentId, fileId);
        return detachResultFromResponse(response, taskId, commentId, fileId, true);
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
    kind: 'pending', commandId: command.id, operationId: 'createTaskCommentV2', taskId,
    idempotencyKey: command.idempotencyKey,
    state: pendingState(command),
    recover: async () => {
      const response = await runtime.recoverPendingCommand(command.id, { shouldHydrateResult: () => false });
      if (response.status === 202) {
        const next = runtime.pendingCommands.get(command.id);
        if (next === undefined) throw new Error('The pending comment command disappeared during recovery.');
        return pendingTaskCommentFromRuntime(next, runtime, taskId);
      }
      return resultFromResponse(response, taskId, 'createTaskCommentV2', true);
    },
  };
}

export function pendingTaskCommentDetachFromRuntime(
  command: PendingCommand,
  runtime: Pick<SessionRuntime, 'snapshot' | 'recoverPendingCommand' | 'pendingCommands'>,
  taskId: string,
  commentId: string,
  fileId: string,
): TaskCommentDetachPendingResult {
  const href = `/api/v2/tasks/${encodeURIComponent(taskId)}/comments/${encodeURIComponent(commentId)}/attachments/${encodeURIComponent(fileId)}`;
  if (command.operationId !== 'detachTaskCommentAttachmentV2' || command.method !== 'DELETE' || command.href !== href) {
    throw new Error('The pending command is not a detach for this task comment attachment.');
  }
  return {
    kind: 'pending', commandId: command.id, operationId: 'detachTaskCommentAttachmentV2', taskId, commentId, fileId,
    idempotencyKey: command.idempotencyKey,
    state: pendingState(command),
    recover: async () => {
      const response = await runtime.recoverPendingCommand(command.id, { shouldHydrateResult: () => false });
      if (response.status === 202) {
        const next = runtime.pendingCommands.get(command.id);
        if (next === undefined) throw new Error('The pending attachment detach command disappeared during recovery.');
        return pendingTaskCommentDetachFromRuntime(next, runtime, taskId, commentId, fileId);
      }
      return detachResultFromResponse(response, taskId, commentId, fileId, true);
    },
  };
}

function pendingState(command: PendingCommand): 'IN_PROGRESS' | 'RESULT_UNKNOWN' {
  return command.state === 'result-unknown' || command.state === 'recovery-required' ? 'RESULT_UNKNOWN' : 'IN_PROGRESS';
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

function validateFileIds(fileIds: readonly string[]): string[] {
  if (!Array.isArray(fileIds) || fileIds.length > 20 || fileIds.some((fileId) => !isUuid(fileId))
    || new Set(fileIds).size !== fileIds.length) {
    throw new TaskCommentRequestInvalidError();
  }
  return [...fileIds];
}

function validateDetachReason(reason: string): string {
  const normalized = typeof reason === 'string' ? reason.trim() : '';
  if (normalized.length === 0 || [...normalized].length > 2048) throw new TaskCommentRequestInvalidError();
  return normalized;
}

function resultFromResponse(
  response: HttpResponse<unknown> | CommandExecutionResponse<unknown>,
  taskId: string,
  operationId: 'createTaskCommentV2',
  allowReplayedComment = false,
): TaskCommentResult {
  if (isSucceededReceipt(response.data, operationId)) return response.data;
  if (!isTaskComment(response.data) || response.data.taskId !== taskId) {
    throw new Error(allowReplayedComment
      ? 'The task comment recovery did not contain the expected task comment.'
      : 'The task comment response did not contain the expected task comment.');
  }
  return resourceResult(response, response.data);
}

function detachResultFromResponse(
  response: HttpResponse<unknown> | CommandExecutionResponse<unknown>,
  taskId: string,
  commentId: string,
  fileId: string,
  allowReplayedComment = false,
): TaskCommentDetachResult {
  if (isSucceededReceipt(response.data, 'detachTaskCommentAttachmentV2')) return response.data;
  if (!isTaskComment(response.data) || response.data.taskId !== taskId || response.data.id !== commentId) {
    throw new Error(allowReplayedComment
      ? 'The attachment detach recovery did not contain the expected task comment.'
      : 'The attachment detach response did not contain the expected task comment.');
  }
  if (response.data.attachments.some((attachment) => attachment.fileId === fileId)) {
    throw new Error('The attachment detach response still contains the detached file.');
  }
  return resourceResult(response, response.data);
}

function resourceResult(
  response: HttpResponse<unknown> | CommandExecutionResponse<unknown>,
  data: TaskCommentV2,
): TaskCommentResourceResult {
  const etag = headerValue(response.headers, 'ETag');
  const requestId = headerValue(response.headers, 'X-Request-ID');
  return { kind: 'resource', data, ...(etag === undefined ? {} : { etag }), ...(requestId === undefined ? {} : { requestId }) };
}

function isTaskComment(value: unknown): value is TaskCommentV2 {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as { id?: unknown; taskId?: unknown; body?: unknown; attachments?: unknown };
  return typeof candidate.id === 'string'
    && typeof candidate.taskId === 'string'
    && typeof candidate.body === 'string'
    && Array.isArray(candidate.attachments);
}

function isSucceededReceipt(value: unknown, operationId: string): value is SucceededReceipt {
  return typeof value === 'object' && value !== null
    && (value as { kind?: unknown }).kind === 'succeeded-receipt'
    && (value as { operationId?: unknown }).operationId === operationId;
}

function validateDownloadIntent(intent: FileDownloadIntentV2, fileId: string, now: Date): void {
  const expectedHref = `/api/v2/files/${encodeURIComponent(fileId)}`;
  const expiresAt = Date.parse(intent.transfer.expiresAt);
  if (intent.file.id !== fileId || intent.file.status !== 'AVAILABLE'
    || intent.href !== expectedHref
    || intent.transfer.kind !== 'HTTP_GET' || intent.transfer.method !== 'GET'
    || !Number.isFinite(expiresAt) || expiresAt <= now.getTime()) {
    throw new Error('The Files download intent is not valid for this attachment.');
  }
  const locator = new URL(intent.transfer.locator);
  if (locator.protocol !== 'https:') throw new Error('The Files download locator must use HTTPS.');
}

function headerValue(headers: Readonly<Record<string, string>>, name: string): string | undefined {
  const key = Object.keys(headers).find((candidate) => candidate.toLowerCase() === name.toLowerCase());
  return key === undefined ? undefined : headers[key];
}

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}
