import { DomainProblemError } from '../../../../common/http/domain-error.js';
import type { AuthorizationPrincipal } from '../../../identity/domain/authz.js';
import { TaskDomainError } from '../domain/task.js';
import type {
  ActivityPageApi,
  ReassignInput,
  TaskApi,
  TaskCompleteInput,
  TaskCreateInput,
  TaskListQuery,
  TaskPageApi,
  TaskStore,
  TaskUpdateInput,
  OptionalNoteInput,
  ReasonInput,
  TaskCommentCreateInput,
  TaskCommentApi,
  TaskCommentListQuery,
  TaskCommentPageApi,
} from './tasks.ports.js';
import type { PoolClient, Pool } from 'pg';
import type { FilesService } from '../../../files/application/files.service.js';

const TASK_COMMAND_PERMISSIONS: Readonly<Record<string, string>> = {
  createTaskV2: 'task.create', updateTaskV2: 'task.update', startTaskV2: 'task.start', completeTaskV2: 'task.complete',
  cancelTaskV2: 'task.cancel', reopenTaskV2: 'task.reopen', reassignTaskV2: 'task.reassign',
  addTaskDependencyV2: 'task.dependency', removeTaskDependencyV2: 'task.dependency', createTaskCommentV2: 'task.comment', detachTaskCommentAttachmentV2: 'task.comment',
};

export class TasksService {
  constructor(private readonly store: TaskStore, private readonly files?: FilesService) {}

  async createTask(principal: AuthorizationPrincipal, input: TaskCreateInput, requestId: string, client: PoolClient, commandId: string): Promise<TaskApi> {
    this.require(principal, 'task.create');
    return this.callDomain(() => this.store.createTask(client, principal, input, requestId, commandId), undefined);
  }

  async getTask(principal: AuthorizationPrincipal, taskId: string, executor: Pool | PoolClient): Promise<TaskApi> {
    this.require(principal, 'task.read');
    const task = await this.store.getTask(executor, principal, taskId);
    if (task === undefined) throw new DomainProblemError('RESOURCE_NOT_FOUND', 404);
    return task;
  }

  async listTasks(principal: AuthorizationPrincipal, query: TaskListQuery): Promise<TaskPageApi> {
    this.require(principal, 'task.read', true);
    return this.store.listTasks(principal, query);
  }

  async listActivity(principal: AuthorizationPrincipal, taskId: string, query: { readonly after?: string; readonly size?: number; readonly sort?: string }, executor: Pool | PoolClient): Promise<ActivityPageApi> {
    this.require(principal, 'task.read');
    const page = await this.store.listActivity(executor, principal, taskId, query);
    if (page === undefined) throw new DomainProblemError('RESOURCE_NOT_FOUND', 404);
    return page;
  }

  async updateTask(principal: AuthorizationPrincipal, taskId: string, expectedVersion: number, input: TaskUpdateInput, requestId: string, client: PoolClient, commandId: string): Promise<TaskApi> {
    this.require(principal, 'task.update');
    return this.callDomain(() => this.store.updateTask(client, principal, taskId, expectedVersion, input, requestId, commandId), taskId);
  }

  async transitionTask(principal: AuthorizationPrincipal, taskId: string, expectedVersion: number, action: 'START' | 'COMPLETE' | 'CANCEL' | 'REOPEN', input: OptionalNoteInput | TaskCompleteInput | ReasonInput, requestId: string, client: PoolClient, commandId: string): Promise<TaskApi> {
    const permissions = { START: 'task.start', COMPLETE: 'task.complete', CANCEL: 'task.cancel', REOPEN: 'task.reopen' } as const;
    this.require(principal, permissions[action]);
    return this.callDomain(() => this.store.transitionTask(client, principal, taskId, expectedVersion, action, input, requestId, commandId), taskId);
  }

  async reassignTask(principal: AuthorizationPrincipal, taskId: string, expectedVersion: number, input: ReassignInput, requestId: string, client: PoolClient, commandId: string): Promise<TaskApi> {
    this.require(principal, 'task.reassign');
    return this.callDomain(() => this.store.reassignTask(client, principal, taskId, expectedVersion, input, requestId, commandId), taskId);
  }

  async addDependency(principal: AuthorizationPrincipal, taskId: string, dependsOnTaskId: string, expectedVersion: number, requestId: string, client: PoolClient, commandId: string): Promise<TaskApi> {
    this.require(principal, 'task.dependency');
    this.require(principal, 'task.read');
    return this.store.addDependency(client, principal, taskId, dependsOnTaskId, expectedVersion, requestId, commandId);
  }

  async removeDependency(principal: AuthorizationPrincipal, taskId: string, dependsOnTaskId: string, expectedVersion: number, reason: string, requestId: string, client: PoolClient, commandId: string): Promise<TaskApi> {
    this.require(principal, 'task.dependency');
    this.require(principal, 'task.read');
    return this.store.removeDependency(client, principal, taskId, dependsOnTaskId, expectedVersion, reason, requestId, commandId);
  }

  async listComments(principal: AuthorizationPrincipal, taskId: string, query: TaskCommentListQuery, executor: Pool | PoolClient): Promise<TaskCommentPageApi> {
    this.require(principal, 'task.read');
    const page = await this.store.listComments(executor, principal, taskId, query);
    if (page === undefined) throw new DomainProblemError('RESOURCE_NOT_FOUND', 404);
    return this.projectCommentAttachments(principal, page.data, executor, 'task.read').then((data) => ({ ...page, data }));
  }

  async createComment(principal: AuthorizationPrincipal, taskId: string, expectedVersion: number, input: TaskCommentCreateInput, requestId: string, client: PoolClient, commandId: string): Promise<TaskCommentApi> {
    this.require(principal, 'task.comment');
    const comment = await this.store.createComment(client, principal, taskId, expectedVersion, input, requestId, commandId);
    const fileIds = input?.fileIds ?? [];
    if (fileIds.length > 0) {
      if (this.files === undefined) throw new Error('FilesService is required for Task comment attachments.');
      await this.files.linkTaskCommentAttachments(client, { principal, taskId, commentId: comment.id, fileIds, requestId });
    }
    const [projected] = await this.projectCommentAttachments(principal, [comment], client, 'task.comment');
    return projected ?? comment;
  }

  async detachCommentAttachment(principal: AuthorizationPrincipal, taskId: string, commentId: string, fileId: string, expectedVersion: number, reason: string, requestId: string, client: PoolClient, commandId: string): Promise<TaskCommentApi> {
    this.require(principal, 'task.comment');
    if (this.files === undefined) throw new Error('FilesService is required for Task comment attachments.');
    const comment = await this.store.detachCommentAttachment(client, principal, taskId, commentId, fileId, expectedVersion, reason, requestId, commandId, () => this.files!.unlinkTaskCommentAttachment(client, { principal, taskId, commentId, fileId, requestId, reason }));
    const [projected] = await this.projectCommentAttachments(principal, [comment], client, 'task.comment');
    return projected ?? comment;
  }

  async replayComment(principal: AuthorizationPrincipal, taskId: string, stored: TaskCommentApi, executor: Pool | PoolClient): Promise<TaskCommentApi> {
    this.require(principal, 'task.comment');
    const currentTask = await this.store.getTaskForReplay(executor, principal, taskId);
    if (currentTask === undefined || stored.taskId !== taskId) throw new DomainProblemError('RESOURCE_NOT_FOUND', 404);
    const projected = await this.store.projectReplayComment(executor, principal, stored);
    if (projected === undefined) throw new DomainProblemError('RESOURCE_NOT_FOUND', 404);
    const [withAttachments] = await this.projectCommentAttachments(principal, [projected], executor, 'task.comment');
    return withAttachments ?? projected;
  }

  /** Re-checks the current command permission and live task scope before a terminal replay is exposed. */
  async authorizeReplay(principal: AuthorizationPrincipal, operationId: string, taskId: string, executor: Pool | PoolClient): Promise<TaskApi> {
    const permission = TASK_COMMAND_PERMISSIONS[operationId];
    if (permission === undefined) throw new DomainProblemError('PERMISSION_DENIED', 403);
    this.require(principal, permission);
    if (operationId === 'addTaskDependencyV2' || operationId === 'removeTaskDependencyV2') this.require(principal, 'task.read');
    const current = await this.store.getTaskForReplay(executor, principal, taskId);
    if (current === undefined) throw new DomainProblemError('RESOURCE_NOT_FOUND', 404);
    return current;
  }

  /**
   * Replays the immutable command receipt while applying only live authorization
   * and capability/reference narrowing. The stored business snapshot is never
   * replaced with the current task projection.
   */
  async replayTask(principal: AuthorizationPrincipal, operationId: string, taskId: string, storedTask: TaskApi, executor: Pool | PoolClient): Promise<TaskApi> {
    const current = await this.authorizeReplay(principal, operationId, taskId, executor);
    return this.store.projectReplayTask(executor, principal, storedTask, current);
  }

  async authorizeCommandStatus(principal: AuthorizationPrincipal, operationId: string, status: { readonly authorizationResource?: unknown; readonly resource?: unknown; readonly resultHref?: string | null; readonly problem?: { readonly code?: string; readonly instance?: string; readonly meta?: Record<string, unknown> } | null }, executor: Pool | PoolClient): Promise<void> {
    const permission = TASK_COMMAND_PERMISSIONS[operationId];
    if (permission === undefined) return;
    // Permission and TASK scope are checked even when a failed create has no
    // resource locator. A missing target is not permission to read a known
    // command; conversely, an authorized locator-less create failure must not
    // be turned into a fabricated Task.
    this.require(principal, permission);
    const authorizationResource = status.authorizationResource as { readonly type?: unknown; readonly id?: unknown; readonly href?: unknown } | null | undefined;
    const resource = status.resource as { readonly resourceType?: unknown; readonly resourceId?: unknown; readonly type?: unknown; readonly id?: unknown; readonly href?: unknown } | null | undefined;
    const meta = status.problem?.meta;
    const resourceType = authorizationResource?.type ?? resource?.resourceType ?? resource?.type ?? meta?.resourceType;
    const resourceId = authorizationResource?.id ?? resource?.resourceId ?? resource?.id ?? meta?.resourceId;
    const resourceHref = typeof authorizationResource?.href === 'string'
      ? authorizationResource.href
      : typeof resource?.href === 'string' ? resource.href : typeof meta?.resourceHref === 'string' ? meta.resourceHref : status.problem?.instance ?? status.resultHref ?? undefined;
    const hrefTaskId = resourceHref === undefined ? undefined : taskIdFromCanonicalHref(resourceHref, resourceType);
    const targetId = resourceType === 'TASK' && typeof resourceId === 'string' ? resourceId : hrefTaskId;
    if (targetId === undefined) {
      if (operationId === 'addTaskDependencyV2' || operationId === 'removeTaskDependencyV2' || operationId === 'createTaskCommentV2' || operationId === 'detachTaskCommentAttachmentV2') {
        throw new DomainProblemError('RESOURCE_NOT_FOUND', 404);
      }
      return;
    }
    if (operationId === 'createTaskCommentV2' || operationId === 'detachTaskCommentAttachmentV2') {
      this.require(principal, 'task.comment');
      const current = await this.store.getTaskForReplay(executor, principal, targetId);
      if (current === undefined) throw new DomainProblemError('RESOURCE_NOT_FOUND', 404);
      if (operationId === 'createTaskCommentV2' && status.problem?.code === 'FILE_NOT_READY') {
        const fileId = status.problem.meta?.fileId;
        if (typeof fileId !== 'string' || this.files === undefined || !(await this.files.canReadFileStatus(principal, fileId, executor))) {
          throw new DomainProblemError('RESOURCE_NOT_FOUND', 404);
        }
      }
      return;
    }
    await this.authorizeReplay(principal, operationId, targetId, executor);
  }

  private require(principal: AuthorizationPrincipal, permission: string, allowEmptyGroupSet = false): void {
    const scope = principal.scopes.get('TASK');
    if (principal.status !== 'ACTIVE' || !principal.permissions.has(permission) || scope === undefined || (!allowEmptyGroupSet && scope.scopeType === 'GROUP_SET' && scope.groupIds.length === 0)) {
      throw new DomainProblemError('PERMISSION_DENIED', 403);
    }
  }

  private async projectCommentAttachments(principal: AuthorizationPrincipal, comments: readonly TaskCommentApi[], executor: Pool | PoolClient, taskPermission: 'task.read' | 'task.comment'): Promise<TaskCommentApi[]> {
    if (this.files === undefined) return comments.map((comment) => ({ ...comment, attachments: [] }));
    const attachments = await this.files.listTaskCommentAttachments(principal, comments.map((comment) => comment.id), executor, taskPermission);
    return comments.map((comment) => ({ ...comment, attachments: [...(attachments.get(comment.id) ?? [])] }));
  }

  private async callDomain<T>(work: () => Promise<T>, taskId: string | undefined): Promise<T> {
    try {
      return await work();
    } catch (error) {
      if (!(error instanceof TaskDomainError)) throw error;
      if (error.code === 'READONLY_FIELD' || error.code === 'INVALID_PROGRESS') throw new DomainProblemError('VALIDATION_FAILED', 400);
      if (error.code === 'SOURCE_EVENT_COMPLETION_REQUIRED' || error.code === 'DEPENDENCY_BLOCKED') throw new DomainProblemError('BUSINESS_RULE_VIOLATION', 422, { kind: 'BUSINESS_RULE', violations: [{ field: 'task', code: error.code, message: 'The requested task transition is not allowed.' }] });
      const meta = {
        kind: 'STATE_CONFLICT',
        resourceType: 'TASK',
        resourceId: taskId ?? 'unknown',
        reasonCode: error.code,
        currentState: typeof error.details.currentState === 'string' ? error.details.currentState : error.code,
      };
      throw new DomainProblemError('STATE_CONFLICT', 409, meta);
    }
  }
}

function taskIdFromCanonicalHref(value: string, resourceType: unknown): string | undefined {
  if (resourceType === 'TASK_COMMENT') {
    const commentMatch = /^\/api\/v2\/tasks\/([0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})\/comments\/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.exec(value);
    if (commentMatch !== null) return commentMatch[1];
    const taskMatch = /^\/api\/v2\/tasks\/([0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/i.exec(value);
    return taskMatch?.[1];
  }
  if (resourceType !== undefined && resourceType !== 'TASK') return undefined;
  const match = /^\/api\/v2\/tasks\/([0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/i.exec(value);
  return match?.[1];
}
