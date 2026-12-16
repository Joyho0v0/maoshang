import { Body, Controller, Delete, Get, Inject, Param, Patch, Post, Query, Req, Res } from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { normalizeRequestId, buildProblem, ProblemError, RecoverableProblemError } from '../../../../common/http/problem.js';
import { DomainProblemError } from '../../../../common/http/domain-error.js';
import { projectV2Problem } from '../../../v2/v2.controller.js';
import { problemForFileError } from '../../../files/application/files.service.js';
import { v2OperationForRequest } from '../../../v2/v2-contract.js';
import { canonicalRequestHash } from '../../../../common/security/canonical-request.js';
import { parseEtag, formatEtag } from '../../../../common/http/etag.js';
import type { AuthorizationPrincipal } from '../../../identity/domain/authz.js';
import { CommandFailureError, IdempotencyConflictError, type CommandStatus } from '../../../integration/idempotency/in-memory-idempotency-store.js';
import { IDEMPOTENCY_REPOSITORY, IdempotencyOwnershipLostError, type PostgresClaim, type PostgresIdempotencyRepository } from '../../../integration/idempotency/postgres-idempotency-repository.js';
import { TasksService } from '../application/tasks.service.js';
import type { ActivityPageApi, ReassignInput, TaskApi, TaskCompleteInput, TaskCreateInput, TaskListQuery, TaskPageApi, TaskUpdateInput, OptionalNoteInput, ReasonInput, TaskCommentApi, TaskCommentCreateInput, TaskCommentPageApi } from '../application/tasks.ports.js';

type TaskRequest = FastifyRequest & { user?: AuthorizationPrincipal };
type JsonObject = Record<string, unknown>;
const TASK_SCOPED_COMMAND_OPERATION_IDS = new Set(['addTaskDependencyV2', 'removeTaskDependencyV2', 'createTaskCommentV2', 'detachTaskCommentAttachmentV2']);

@Controller('api/v2')
export class TasksV2Controller {
  constructor(
    @Inject('DATABASE_POOL') private readonly pool: Pool,
    @Inject(IDEMPOTENCY_REPOSITORY) private readonly idempotency: PostgresIdempotencyRepository,
    private readonly tasks: TasksService,
  ) {}

  @Get('tasks')
  async list(@Req() request: TaskRequest, @Query() query: JsonObject, @Res({ passthrough: true }) reply: FastifyReply): Promise<TaskPageApi> {
    const principal = principalOf(request);
    const result = await this.tasks.listTasks(principal, listQuery(query));
    setReadHeaders(reply, request);
    return result;
  }

  @Post('tasks')
  async create(@Req() request: TaskRequest, @Body() body: TaskCreateInput, @Res({ passthrough: true }) reply: FastifyReply): Promise<unknown> {
    const principal = principalOf(request);
    return this.mutate(request, reply, 'createTaskV2', 201, async (client, claim) => {
      const task = await this.tasks.createTask(principal, body, requestId(request), client, claim.commandId);
      return mutationResult(task);
    });
  }

  @Get('tasks/:taskId')
  async get(@Req() request: TaskRequest, @Param('taskId') taskId: string, @Res({ passthrough: true }) reply: FastifyReply): Promise<unknown> {
    const principal = principalOf(request);
    const task = await this.tasks.getTask(principal, taskId, this.pool);
    reply.header('etag', formatEtag(Number(task.version)));
    setReadHeaders(reply, request);
    return task;
  }

  @Patch('tasks/:taskId')
  async update(@Req() request: TaskRequest, @Param('taskId') taskId: string, @Body() body: TaskUpdateInput, @Res({ passthrough: true }) reply: FastifyReply): Promise<unknown> {
    const principal = principalOf(request);
    const expected = etag(request);
    return this.mutate(request, reply, 'updateTaskV2', 200, (client, claim) => this.tasks.updateTask(principal, taskId, expected, body, requestId(request), client, claim.commandId).then(mutationResult));
  }

  @Get('tasks/:taskId/activity')
  async activity(@Req() request: TaskRequest, @Param('taskId') taskId: string, @Query() query: JsonObject, @Res({ passthrough: true }) reply: FastifyReply): Promise<ActivityPageApi> {
    const principal = principalOf(request);
    const activityQuery: { after?: string; size?: number; sort?: string } = {};
    const after = stringValue(query['page[after]']); const size = integerValue(query['page[size]']); const sort = stringValue(query.sort);
    if (after !== undefined) activityQuery.after = after;
    if (size !== undefined) activityQuery.size = size;
    if (sort !== undefined) activityQuery.sort = sort;
    const result = await this.tasks.listActivity(principal, taskId, activityQuery, this.pool);
    setReadHeaders(reply, request);
    return result;
  }

  @Post('tasks/:taskId/start')
  async start(@Req() request: TaskRequest, @Param('taskId') taskId: string, @Body() body: OptionalNoteInput, @Res({ passthrough: true }) reply: FastifyReply): Promise<unknown> {
    return this.transition(request, reply, taskId, 'startTaskV2', 'START', body);
  }

  @Post('tasks/:taskId/complete')
  async complete(@Req() request: TaskRequest, @Param('taskId') taskId: string, @Body() body: TaskCompleteInput, @Res({ passthrough: true }) reply: FastifyReply): Promise<unknown> {
    return this.transition(request, reply, taskId, 'completeTaskV2', 'COMPLETE', body);
  }

  @Post('tasks/:taskId/cancel')
  async cancel(@Req() request: TaskRequest, @Param('taskId') taskId: string, @Body() body: ReasonInput, @Res({ passthrough: true }) reply: FastifyReply): Promise<unknown> {
    return this.transition(request, reply, taskId, 'cancelTaskV2', 'CANCEL', body);
  }

  @Post('tasks/:taskId/reopen')
  async reopen(@Req() request: TaskRequest, @Param('taskId') taskId: string, @Body() body: ReasonInput, @Res({ passthrough: true }) reply: FastifyReply): Promise<unknown> {
    return this.transition(request, reply, taskId, 'reopenTaskV2', 'REOPEN', body);
  }

  @Post('tasks/:taskId/reassign')
  async reassign(@Req() request: TaskRequest, @Param('taskId') taskId: string, @Body() body: ReassignInput, @Res({ passthrough: true }) reply: FastifyReply): Promise<unknown> {
    const principal = principalOf(request);
    const expected = etag(request);
    return this.mutate(request, reply, 'reassignTaskV2', 200, (client, claim) => this.tasks.reassignTask(principal, taskId, expected, body, requestId(request), client, claim.commandId).then(mutationResult));
  }

  @Get('tasks/:taskId/comments')
  async listComments(@Req() request: TaskRequest, @Param('taskId') taskId: string, @Query() query: JsonObject, @Res({ passthrough: true }) reply: FastifyReply): Promise<TaskCommentPageApi> {
    const client = await this.pool.connect();
    let result: TaskCommentPageApi;
    try {
      await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
      result = await this.tasks.listComments(principalOf(request), taskId, commentListQuery(query), client);
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
    setReadHeaders(reply, request);
    return result;
  }

  @Post('tasks/:taskId/comments')
  async createComment(@Req() request: TaskRequest, @Param('taskId') taskId: string, @Body() body: TaskCommentCreateInput, @Res({ passthrough: true }) reply: FastifyReply): Promise<unknown> {
    const principal = principalOf(request);
    const expected = etag(request);
    const hasAttachments = body.fileIds !== undefined && body.fileIds.length > 0;
    return this.mutate(request, reply, 'createTaskCommentV2', 201, async (client, claim) => commentMutationResult(await this.tasks.createComment(principal, taskId, expected, body, requestId(request), client, claim.commandId)), 'TASK_COMMENT', hasAttachments);
  }

  @Delete('tasks/:taskId/comments/:commentId/attachments/:fileId')
  async detachCommentAttachment(@Req() request: TaskRequest, @Param('taskId') taskId: string, @Param('commentId') commentId: string, @Param('fileId') fileId: string, @Body() body: ReasonInput, @Res({ passthrough: true }) reply: FastifyReply): Promise<unknown> {
    const principal = principalOf(request);
    const expected = etag(request);
    return this.mutate(request, reply, 'detachTaskCommentAttachmentV2', 200, async (client, claim) => commentMutationResult(await this.tasks.detachCommentAttachment(principal, taskId, commentId, fileId, expected, body?.reason, requestId(request), client, claim.commandId)), 'TASK_COMMENT', true);
  }

  @Post('tasks/:taskId/dependencies')
  async addDependency(@Req() request: TaskRequest, @Param('taskId') taskId: string, @Body() body: { dependsOnTaskId: string }, @Res({ passthrough: true }) reply: FastifyReply): Promise<unknown> {
    const principal = principalOf(request);
    const expected = etag(request);
    return this.mutate(request, reply, 'addTaskDependencyV2', 200, (client, claim) => this.tasks.addDependency(principal, taskId, body.dependsOnTaskId, expected, requestId(request), client, claim.commandId).then(mutationResult));
  }

  @Delete('tasks/:taskId/dependencies/:dependsOnTaskId')
  async removeDependency(@Req() request: TaskRequest, @Param('taskId') taskId: string, @Param('dependsOnTaskId') dependsOnTaskId: string, @Body() body: ReasonInput, @Res({ passthrough: true }) reply: FastifyReply): Promise<unknown> {
    const principal = principalOf(request);
    const expected = etag(request);
    return this.mutate(request, reply, 'removeTaskDependencyV2', 200, (client, claim) => this.tasks.removeDependency(principal, taskId, dependsOnTaskId, expected, body.reason, requestId(request), client, claim.commandId).then(mutationResult));
  }

  private async transition(request: TaskRequest, reply: FastifyReply, taskId: string, operationId: string, action: 'START' | 'COMPLETE' | 'CANCEL' | 'REOPEN', body: OptionalNoteInput | TaskCompleteInput | ReasonInput): Promise<unknown> {
    const principal = principalOf(request);
    const expected = etag(request);
    return this.mutate(request, reply, operationId, 200, (client, claim) => this.tasks.transitionTask(principal, taskId, expected, action, body, requestId(request), client, claim.commandId).then(mutationResult));
  }

  private async mutate(request: TaskRequest, reply: FastifyReply, operationId: string, status: 200 | 201, work: (client: PoolClient, claim: PostgresClaim) => Promise<{ body: unknown; resource: { type: string; id: string; version: number; href: string }; headers?: Record<string, string> }>, receiptType: 'TASK' | 'TASK_COMMENT' = 'TASK', hideEmptyTaskGroupSet = false): Promise<unknown> {
    const principal = principalOf(request);
    assertMutationPermission(request, principal, operationId, hideEmptyTaskGroupSet);
    const key = header(request, 'idempotency-key');
    if (key === undefined) throw new ProblemError(buildProblem({ status: 428, code: 'PRECONDITION_REQUIRED', title: 'Idempotency-Key is required', requestId: requestId(request), retryable: false }));
    const ifMatch = header(request, 'if-match');
    const params = request.params;
    const taskId = typeof params === 'object' && params !== null && 'taskId' in params ? stringValue((params as Record<string, unknown>).taskId) : undefined;
    const authorizationResource = TASK_SCOPED_COMMAND_OPERATION_IDS.has(operationId) && taskId !== undefined
      ? { type: 'TASK', id: taskId, href: `/api/v2/tasks/${taskId}` }
      : undefined;
    let outcome: Awaited<ReturnType<PostgresIdempotencyRepository['execute']>>;
    try {
      outcome = await this.idempotency.execute({ actorId: principal.userId, organizationId: principal.organizationId, operationId, idempotencyKey: key, requestHash: canonicalRequestHash({ method: request.method, path: request.url.split('?')[0] ?? request.url, query: canonicalQuery(request), body: request.body, ...(ifMatch === undefined ? {} : { ifMatch }) }), ...(authorizationResource === undefined ? {} : { authorizationResource }) }, async (client, claim) => {
        try {
          const result = await work(client, claim);
          const responseHeaders = result.headers === undefined
            ? undefined
            : status === 201
              ? result.headers
              : withoutLocation(result.headers);
          return { status, body: result.body, resource: result.resource, resultHref: result.resource.href, ...(responseHeaders === undefined ? {} : { responseHeaders }) };
        } catch (error) {
          if (isRetryableTransactionError(error)) throw error;
          if (error instanceof CommandFailureError) {
            const projected = projectV2Problem(new ProblemError(error.problem), request);
            throw new CommandFailureError(projected.problem, error.replayed);
          }
          const fileProblem = problemForFileError(error, requestId(request));
          if (fileProblem !== undefined) throw projectV2Problem(new ProblemError(fileProblem), request);
          throw projectV2Problem(error, request);
        }
      }, async (stored) => {
        if (stored.resource === undefined || stored.resource === null || stored.resource.type !== receiptType) throw new ProblemError(buildProblem({ status: 500, code: 'INTERNAL_ERROR', title: 'Stored task receipt is inconsistent', requestId: requestId(request), retryable: false }));
        const responseSchema = receiptType === 'TASK' ? 'TaskV2' : 'TaskCommentV2';
        if (!isDeclaredSuccessReceipt(request, operationId, status, stored.status, stored.responseHeaders, responseSchema)) throw new ProblemError(buildProblem({ status: 500, code: 'INTERNAL_ERROR', title: 'Stored task receipt is inconsistent', requestId: requestId(request), retryable: false }));
        if (receiptType === 'TASK') {
          if (!isTaskReceipt(stored.body)) throw new ProblemError(buildProblem({ status: 500, code: 'INTERNAL_ERROR', title: 'Stored task receipt is invalid', requestId: requestId(request), retryable: false }));
          if (!isConsistentTaskReceipt(stored.body, stored.resource, stored.resultHref, stored.responseHeaders, principal.organizationId, status === 201)) throw new ProblemError(buildProblem({ status: 500, code: 'INTERNAL_ERROR', title: 'Stored task receipt is inconsistent', requestId: requestId(request), retryable: false }));
          return { ...stored, body: await this.tasks.replayTask(principal, operationId, stored.resource.id, stored.body, this.pool) };
        }
        if (!isTaskCommentReceipt(stored.body) || !isConsistentTaskCommentReceipt(stored.body, stored.resource, stored.resultHref, stored.responseHeaders, status === 201)) throw new ProblemError(buildProblem({ status: 500, code: 'INTERNAL_ERROR', title: 'Stored task comment receipt is inconsistent', requestId: requestId(request), retryable: false }));
        return { ...stored, body: await this.tasks.replayComment(principal, stored.body.taskId, stored.body, this.pool) };
      });
    } catch (error) {
      if (error instanceof IdempotencyConflictError) {
        await this.authorizeTaskCommandDisclosure(principal, operationId, key, request);
        throw new ProblemError(buildProblem({ status: 409, code: 'IDEMPOTENCY_KEY_REUSED', title: 'Idempotency-Key was reused with a different request', requestId: requestId(request), retryable: false, meta: { kind: 'IDEMPOTENCY', operationId, commandStatusHref: '/api/v2/commands/status' } }));
      }
      if (error instanceof CommandFailureError) {
        if (TASK_SCOPED_COMMAND_OPERATION_IDS.has(operationId)) {
          await this.authorizeTaskCommandDisclosure(principal, operationId, key, request);
        } else {
          try {
            await this.tasks.authorizeCommandStatus(principal, operationId, { ...(authorizationResource === undefined ? {} : { authorizationResource }), problem: error.problem }, this.pool);
          } catch (authorizationError) {
            if (authorizationError instanceof DomainProblemError && (authorizationError.status === 403 || authorizationError.status === 404)) {
              throw new ProblemError(buildProblem({ status: authorizationError.status, code: authorizationError.status === 404 ? 'RESOURCE_NOT_FOUND' : 'PERMISSION_DENIED', title: authorizationError.status === 404 ? 'Resource not found' : 'Permission denied', requestId: requestId(request), retryable: false }));
            }
            throw authorizationError;
          }
        }
        if (error.replayed) reply.header('idempotent-replay', 'true');
        const projected = projectV2Problem(new ProblemError(error.problem), request);
        throw new ProblemError({ ...projected.problem, requestId: requestId(request) });
      }
      if (error instanceof RecoverableProblemError || error instanceof IdempotencyOwnershipLostError) {
        await this.authorizeTaskCommandDisclosure(principal, operationId, key, request);
        throw recoveryProblem(request, reply, operationId);
      }
      if (TASK_SCOPED_COMMAND_OPERATION_IDS.has(operationId) && isTaskCommandAuthorizationDenial(error)) {
        await this.authorizeTaskCommandDisclosure(principal, operationId, key, request);
      }
      throw error;
    }
    if (isCommandStatus(outcome)) {
      try {
        await this.tasks.authorizeCommandStatus(principal, operationId, outcome, this.pool);
      } catch (authorizationError) {
        if (authorizationError instanceof DomainProblemError && (authorizationError.status === 403 || authorizationError.status === 404)) {
          if (TASK_SCOPED_COMMAND_OPERATION_IDS.has(operationId)) throw problem(request, 404, 'COMMAND_NOT_FOUND', 'Command not found');
          if (authorizationError.status === 404) throw problem(request, 404, 'RESOURCE_NOT_FOUND', 'Resource not found');
        }
        throw authorizationError;
      }
      if (outcome.state === 'RECOVERY_REQUIRED') throw recoveryProblem(request, reply, operationId);
      reply.code(202).header('content-location', '/api/v2/commands/status').header('retry-after', String(Math.max(1, Math.ceil(outcome.retryAfterMs / 1000))));
      setMutationHeaders(reply, request);
      return publicCommandStatus(outcome);
    }
    for (const [name, value] of Object.entries(outcome.responseHeaders ?? {})) reply.header(name, value);
    if (outcome.replayed === true) reply.header('idempotent-replay', 'true');
    reply.code(outcome.status);
    setMutationHeaders(reply, request);
    return outcome.body;
  }

  private async authorizeTaskCommandDisclosure(principal: AuthorizationPrincipal, operationId: string, idempotencyKey: string, request: FastifyRequest): Promise<void> {
    if (!TASK_SCOPED_COMMAND_OPERATION_IDS.has(operationId)) return;
    const authorization = await this.idempotency.withTransaction((client) => this.idempotency.statusByKeyV2ForAuthorization(client, {
      actorId: principal.userId,
      organizationId: principal.organizationId,
      operationId,
      idempotencyKey,
    }));
    if (authorization === undefined) throw problem(request, 404, 'COMMAND_NOT_FOUND', 'Command not found');
    try {
      await this.tasks.authorizeCommandStatus(principal, operationId, { ...authorization.status, authorizationResource: authorization.authorizationResource }, this.pool);
    } catch (authorizationError) {
      if (authorizationError instanceof DomainProblemError && (authorizationError.status === 403 || authorizationError.status === 404)) {
        throw problem(request, 404, 'COMMAND_NOT_FOUND', 'Command not found');
      }
      throw authorizationError;
    }
  }
}

function mutationResult(task: { id: string; version: number }): { body: unknown; resource: { type: string; id: string; version: number; href: string }; headers: Record<string, string> } {
  const href = `/api/v2/tasks/${task.id}`;
  return { body: task, resource: { type: 'TASK', id: task.id, version: Number(task.version), href }, headers: { etag: formatEtag(Number(task.version)), location: href } };
}

function commentMutationResult(comment: TaskCommentApi): { body: TaskCommentApi; resource: { type: string; id: string; version: number; href: string }; headers: Record<string, string> } {
  const href = `/api/v2/tasks/${comment.taskId}/comments/${comment.id}`;
  return { body: comment, resource: { type: 'TASK_COMMENT', id: comment.id, version: Number(comment.version), href }, headers: { etag: formatEtag(Number(comment.version)), location: href } };
}

function principalOf(request: TaskRequest): AuthorizationPrincipal {
  if (request.user === undefined) throw problem(request, 401, 'AUTHENTICATION_REQUIRED', 'Authentication required');
  return request.user;
}

function assertMutationPermission(request: FastifyRequest, principal: AuthorizationPrincipal, operationId: string, hideEmptyTaskGroupSet: boolean): void {
  const permission = ({ createTaskV2: 'task.create', updateTaskV2: 'task.update', startTaskV2: 'task.start', completeTaskV2: 'task.complete', cancelTaskV2: 'task.cancel', reopenTaskV2: 'task.reopen', reassignTaskV2: 'task.reassign', addTaskDependencyV2: 'task.dependency', removeTaskDependencyV2: 'task.dependency', createTaskCommentV2: 'task.comment', detachTaskCommentAttachmentV2: 'task.comment' } as Record<string, string>)[operationId];
  const scope = principal.scopes.get('TASK');
  if (permission === undefined || principal.status !== 'ACTIVE' || !principal.permissions.has(permission) || scope === undefined) throw problem(request, 403, 'PERMISSION_DENIED', 'Permission denied');
  if (scope.scopeType === 'GROUP_SET' && scope.groupIds.length === 0) {
    if (hideEmptyTaskGroupSet) throw problem(request, 404, 'RESOURCE_NOT_FOUND', 'Resource not found');
    throw problem(request, 403, 'PERMISSION_DENIED', 'Permission denied');
  }
}

function etag(request: TaskRequest): number {
  const value = parseEtag(header(request, 'if-match'));
  if (value === undefined) throw problem(request, 428, 'PRECONDITION_REQUIRED', 'If-Match is required');
  return value;
}

function requestId(request: FastifyRequest): string { return normalizeRequestId(request.headers['x-request-id']); }
function header(request: FastifyRequest, name: string): string | undefined { const value = request.headers[name.toLowerCase()]; return Array.isArray(value) ? value[0] : value; }
function stringValue(value: unknown): string | undefined { return typeof value === 'string' ? value : undefined; }
function integerValue(value: unknown): number | undefined { return typeof value === 'string' && /^[0-9]+$/.test(value) ? Number(value) : typeof value === 'number' ? value : undefined; }
function canonicalQuery(request: FastifyRequest): Record<string, string | string[] | undefined> { return Object.fromEntries(Object.entries(typeof request.query === 'object' && request.query !== null ? request.query : {}).map(([key, value]) => [key, Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : typeof value === 'string' ? value : undefined])); }
function listQuery(query: JsonObject): TaskListQuery { const result: { -readonly [K in keyof TaskListQuery]?: TaskListQuery[K] } = {}; const after = stringValue(query['page[after]']); const size = integerValue(query['page[size]']); const origins = stringArray(query['filter[origin]']); const statuses = stringArray(query['filter[status]']); const priorities = stringArray(query['filter[priority]']); const taskTypes = stringArray(query['filter[taskType]']); const assigneeId = stringValue(query['filter[assigneeId]']); const groupIds = stringArray(query['filter[groupId]']); const sourceTypes = stringArray(query['filter[sourceType]']); const sourceId = stringValue(query['filter[sourceId]']); const dueBuckets = stringArray(query['filter[dueBucket]']); const sort = stringValue(query.sort); if (after !== undefined) result.after = after; if (size !== undefined) result.size = size; if (origins !== undefined) result.origins = origins; if (statuses !== undefined) result.statuses = statuses as NonNullable<TaskListQuery['statuses']>; if (priorities !== undefined) result.priorities = priorities as NonNullable<TaskListQuery['priorities']>; if (taskTypes !== undefined) result.taskTypes = taskTypes; if (assigneeId !== undefined) result.assigneeId = assigneeId; if (groupIds !== undefined) result.groupIds = groupIds; if (sourceTypes !== undefined) result.sourceTypes = sourceTypes; if (sourceId !== undefined) result.sourceId = sourceId; if (dueBuckets !== undefined) result.dueBuckets = dueBuckets; if (sort !== undefined) result.sort = sort; return result as TaskListQuery; }
function stringArray(value: unknown): string[] | undefined { if (value === undefined) return undefined; return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : typeof value === 'string' ? [value] : undefined; }
function setReadHeaders(reply: FastifyReply, request: FastifyRequest): void { reply.header('x-request-id', requestId(request)).header('cache-control', 'no-store'); }
function setMutationHeaders(reply: FastifyReply, request: FastifyRequest): void { reply.header('x-request-id', requestId(request)).header('cache-control', 'no-store'); }
function problem(request: FastifyRequest, status: number, code: string, title: string): ProblemError { return new ProblemError(buildProblem({ status, code, title, requestId: requestId(request), retryable: status >= 500 })); }
function isCommandStatus(value: unknown): value is CommandStatus { return typeof value === 'object' && value !== null && 'state' in value && 'commandId' in value; }
function isTaskCommandAuthorizationDenial(error: unknown): boolean {
  return (error instanceof DomainProblemError && (error.status === 403 || error.status === 404))
    || (error instanceof ProblemError && (error.problem.status === 403 || error.problem.status === 404));
}
function publicCommandStatus(value: CommandStatus): JsonObject { return { commandId: value.commandId, operationId: value.operationId, state: value.state, startedAt: value.startedAt, completedAt: value.completedAt, expiresAt: value.expiresAt, retryAfterMs: value.retryAfterMs, httpStatus: value.httpStatus, resource: null, resultHref: value.resultHref, problem: value.problem }; }
function recoveryProblem(request: TaskRequest, reply: FastifyReply, operationId: string): RecoverableProblemError { setMutationHeaders(reply, request); reply.header('content-location', '/api/v2/commands/status').header('retry-after', '1'); return new RecoverableProblemError(buildProblem({ status: 503, code: 'DEPENDENCY_UNAVAILABLE', title: 'Mutation recovery required', requestId: requestId(request), retryable: true, meta: { kind: 'IDEMPOTENCY', operationId, commandStatusHref: '/api/v2/commands/status' } })); }
function isRetryableTransactionError(value: unknown): boolean { return typeof value === 'object' && value !== null && 'code' in value && (((value as { code?: unknown }).code === '40P01') || ((value as { code?: unknown }).code === '40001')); }
function isTaskReceipt(value: unknown): value is TaskApi {
  if (typeof value !== 'object' || value === null) return false;
  const task = value as Record<string, unknown>;
  return typeof task.id === 'string' && typeof task.organizationId === 'string' && typeof task.status === 'string'
    && typeof task.version === 'number' && Array.isArray(task.capabilities) && Array.isArray(task.allowedTransitions)
    && Array.isArray(task.readonlyFields) && Array.isArray(task.dependencies) && typeof task.audit === 'object' && task.audit !== null;
}

function isDeclaredSuccessReceipt(
  request: TaskRequest,
  operationId: string,
  expectedStatus: 200 | 201,
  storedStatus: number,
  responseHeaders: Record<string, string> | undefined,
  schema: 'TaskV2' | 'TaskCommentV2',
): boolean {
  if (storedStatus !== expectedStatus) return false;
  const operation = v2OperationForRequest(request, 'JOYHO40_LOCAL');
  const response = operation?.operationId === operationId ? operation.responses[String(expectedStatus)] : undefined;
  if (response?.schema !== schema || response.headers === undefined) return false;
  const declaredHeaders = new Set(Object.keys(response.headers).map((name) => name.toLowerCase()));
  return Object.keys(responseHeaders ?? {}).every((name) => declaredHeaders.has(name.toLowerCase()));
}

function commentListQuery(query: JsonObject): { after?: string; size?: number; sort?: '-createdAt,-id' | 'createdAt,id' } {
  const allowed = new Set(['page[after]', 'page[size]', 'sort']);
  if (Object.keys(query).some((key) => !allowed.has(key)) || Object.values(query).some(Array.isArray)) throw new DomainProblemError('VALIDATION_FAILED', 400);
  const after = stringValue(query['page[after]']);
  const rawSize = query['page[size]'];
  const size = rawSize === undefined ? undefined : integerValue(rawSize);
  const rawSort = stringValue(query.sort);
  if ((rawSize !== undefined && (size === undefined || size < 1 || size > 100)) || (rawSort !== undefined && rawSort !== '-createdAt,-id' && rawSort !== 'createdAt,id')) throw new DomainProblemError('VALIDATION_FAILED', 400);
  return { ...(after === undefined ? {} : { after }), ...(size === undefined ? {} : { size }), ...(rawSort === undefined ? {} : { sort: rawSort }) };
}

function isTaskCommentReceipt(value: unknown): value is TaskCommentApi {
  if (typeof value !== 'object' || value === null) return false;
  const comment = value as Record<string, unknown>;
  return typeof comment.id === 'string' && typeof comment.taskId === 'string' && typeof comment.body === 'string' && typeof comment.version === 'number' && Array.isArray(comment.attachments);
}

function isConsistentTaskCommentReceipt(
  body: TaskCommentApi,
  resource: { readonly type: string; readonly id: string; readonly version?: number; readonly href: string },
  resultHref: string | undefined,
  responseHeaders: Record<string, string> | undefined,
  expectsLocation: boolean,
): boolean {
  const href = `/api/v2/tasks/${body.taskId}/comments/${body.id}`;
  return resource.type === 'TASK_COMMENT' && resource.id === body.id && resource.version === body.version
    && resource.href === href && resultHref === href
    && responseHeaders?.etag === formatEtag(body.version)
    && (expectsLocation ? responseHeaders?.location === href : responseHeaders?.location === undefined);
}

function isConsistentTaskReceipt(
  body: TaskApi,
  resource: { readonly type: string; readonly id: string; readonly version?: number; readonly href: string },
  resultHref: string | undefined,
  responseHeaders: Record<string, string> | undefined,
  organizationId: string,
  expectsLocation: boolean,
): boolean {
  if (resource.type !== 'TASK' || typeof resource.version !== 'number' || !Number.isInteger(resource.version) || resource.version < 1) return false;
  if (body.id !== resource.id || body.organizationId !== organizationId || body.version !== resource.version) return false;
  if (resource.href !== `/api/v2/tasks/${resource.id}` || resultHref !== resource.href) return false;
  if ((expectsLocation ? responseHeaders?.location !== resource.href : responseHeaders?.location !== undefined) || responseHeaders?.etag !== formatEtag(body.version)) return false;
  return true;
}

function withoutLocation(headers: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(headers).filter(([name]) => name.toLowerCase() !== 'location'));
}
