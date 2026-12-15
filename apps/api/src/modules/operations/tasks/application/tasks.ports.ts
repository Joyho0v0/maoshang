import type { Pool, PoolClient } from 'pg';
import type { components } from '../../../../../../../packages/contracts/openapi/v2/review/2.2.4-review/types.js';
import type { AuthorizationPrincipal } from '../../../identity/domain/authz.js';
import type { TaskEditPolicy, TaskPriority, TaskStatus } from '../domain/task.js';

export type TaskApi = components['schemas']['TaskV2'];
export type TaskPageApi = components['schemas']['TaskPageV2'];
export type ActivityPageApi = components['schemas']['ActivityPageV2'];
export type TaskCreateInput = components['schemas']['TaskCreateRequestV2'];
export type TaskUpdateInput = components['schemas']['TaskUpdateRequestV2'];
export type TaskCompleteInput = components['schemas']['TaskCompleteRequestV2'];
export type ReassignInput = components['schemas']['ReassignRequestV2'];
export type OptionalNoteInput = components['schemas']['OptionalNoteRequestV2'];
export type ReasonInput = components['schemas']['ReasonRequestV2'];
export type TaskCommentApi = components['schemas']['TaskCommentV2'];
export type TaskCommentCreateInput = components['schemas']['TaskCommentCreateRequestV2'];

export interface TaskCommentPageApi {
  readonly data: readonly TaskCommentApi[];
  readonly page: { readonly hasNext: boolean; readonly nextCursor: string | null };
}

export interface TaskCommentListQuery {
  readonly after?: string;
  readonly size?: number;
  readonly sort?: '-createdAt,-id' | 'createdAt,id';
}

export interface TaskListQuery {
  readonly after?: string;
  readonly size?: number;
  readonly origins?: readonly string[];
  readonly statuses?: readonly TaskStatus[];
  readonly priorities?: readonly TaskPriority[];
  readonly taskTypes?: readonly string[];
  readonly assigneeId?: string;
  readonly groupIds?: readonly string[];
  readonly sourceTypes?: readonly string[];
  readonly sourceId?: string;
  readonly dueBuckets?: readonly string[];
  readonly sort?: string;
}

export interface TaskStore {
  withTransaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T>;
  createTask(client: PoolClient, principal: AuthorizationPrincipal, input: TaskCreateInput, requestId: string, commandId: string): Promise<TaskApi>;
  getTask(executor: Pool | PoolClient, principal: AuthorizationPrincipal, taskId: string): Promise<TaskApi | undefined>;
  /** Reads the current task only for replay authorization; it must not require task.read. */
  getTaskForReplay(executor: Pool | PoolClient, principal: AuthorizationPrincipal, taskId: string): Promise<TaskApi | undefined>;
  /** Projects stored receipt references against live authorization without replacing receipt facts. */
  projectReplayTask(executor: Pool | PoolClient, principal: AuthorizationPrincipal, storedTask: TaskApi, currentTask: TaskApi): Promise<TaskApi>;
  listTasks(principal: AuthorizationPrincipal, query: TaskListQuery): Promise<TaskPageApi>;
  listActivity(executor: Pool | PoolClient, principal: AuthorizationPrincipal, taskId: string, query: { readonly after?: string; readonly size?: number; readonly sort?: string }): Promise<ActivityPageApi | undefined>;
  addDependency(client: PoolClient, principal: AuthorizationPrincipal, taskId: string, dependsOnTaskId: string, expectedVersion: number, requestId: string, commandId: string): Promise<TaskApi>;
  removeDependency(client: PoolClient, principal: AuthorizationPrincipal, taskId: string, dependsOnTaskId: string, expectedVersion: number, reason: string, requestId: string, commandId: string): Promise<TaskApi>;
  listComments(executor: Pool | PoolClient, principal: AuthorizationPrincipal, taskId: string, query: TaskCommentListQuery): Promise<TaskCommentPageApi | undefined>;
  createComment(client: PoolClient, principal: AuthorizationPrincipal, taskId: string, expectedVersion: number, input: TaskCommentCreateInput, requestId: string, commandId: string): Promise<TaskCommentApi>;
  detachCommentAttachment(client: PoolClient, principal: AuthorizationPrincipal, taskId: string, commentId: string, fileId: string, expectedVersion: number, reason: string, requestId: string, commandId: string, unlinkAttachment: () => Promise<void>): Promise<TaskCommentApi>;
  projectReplayComment(executor: Pool | PoolClient, principal: AuthorizationPrincipal, stored: TaskCommentApi): Promise<TaskCommentApi | undefined>;
  updateTask(client: PoolClient, principal: AuthorizationPrincipal, taskId: string, expectedVersion: number, input: TaskUpdateInput, requestId: string, commandId: string): Promise<TaskApi>;
  transitionTask(client: PoolClient, principal: AuthorizationPrincipal, taskId: string, expectedVersion: number, action: 'START' | 'COMPLETE' | 'CANCEL' | 'REOPEN', input: OptionalNoteInput | TaskCompleteInput | ReasonInput, requestId: string, commandId: string): Promise<TaskApi>;
  reassignTask(client: PoolClient, principal: AuthorizationPrincipal, taskId: string, expectedVersion: number, input: ReassignInput, requestId: string, commandId: string): Promise<TaskApi>;
}

export interface TaskTimePolicy {
  timeZoneForOrganization(organizationId: string): Promise<string>;
  nowForOrganization?(organizationId: string): Promise<string>;
}

export interface TaskReferencePolicy {
  canReadSource(principal: AuthorizationPrincipal, sourceType: string, sourceId: string): Promise<boolean>;
  canReadUser(principal: AuthorizationPrincipal, userId: string): Promise<boolean>;
  canReadGroup(principal: AuthorizationPrincipal, groupId: string): Promise<boolean>;
}

export type { TaskEditPolicy };
