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
} from './tasks.ports.js';
import type { PoolClient, Pool } from 'pg';

export class TasksService {
  constructor(private readonly store: TaskStore) {}

  async createTask(principal: AuthorizationPrincipal, input: TaskCreateInput, requestId: string, client: PoolClient, commandId: string): Promise<TaskApi> {
    this.require(principal, 'task.create');
    return this.callDomain(() => this.store.createTask(client, principal, input, requestId, commandId));
  }

  async getTask(principal: AuthorizationPrincipal, taskId: string, executor: Pool | PoolClient): Promise<TaskApi> {
    this.require(principal, 'task.read');
    const task = await this.store.getTask(executor, principal, taskId);
    if (task === undefined) throw new DomainProblemError('RESOURCE_NOT_FOUND', 404);
    return task;
  }

  async listTasks(principal: AuthorizationPrincipal, query: TaskListQuery): Promise<TaskPageApi> {
    this.require(principal, 'task.read');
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
    return this.callDomain(() => this.store.updateTask(client, principal, taskId, expectedVersion, input, requestId, commandId));
  }

  async transitionTask(principal: AuthorizationPrincipal, taskId: string, expectedVersion: number, action: 'START' | 'COMPLETE' | 'CANCEL' | 'REOPEN', input: OptionalNoteInput | TaskCompleteInput | ReasonInput, requestId: string, client: PoolClient, commandId: string): Promise<TaskApi> {
    const permissions = { START: 'task.start', COMPLETE: 'task.complete', CANCEL: 'task.cancel', REOPEN: 'task.reopen' } as const;
    this.require(principal, permissions[action]);
    return this.callDomain(() => this.store.transitionTask(client, principal, taskId, expectedVersion, action, input, requestId, commandId));
  }

  async reassignTask(principal: AuthorizationPrincipal, taskId: string, expectedVersion: number, input: ReassignInput, requestId: string, client: PoolClient, commandId: string): Promise<TaskApi> {
    this.require(principal, 'task.reassign');
    return this.callDomain(() => this.store.reassignTask(client, principal, taskId, expectedVersion, input, requestId, commandId));
  }

  private require(principal: AuthorizationPrincipal, permission: string): void {
    const scope = principal.scopes.get('TASK');
    if (principal.status !== 'ACTIVE' || !principal.permissions.has(permission) || scope === undefined || (scope.scopeType === 'GROUP_SET' && scope.groupIds.length === 0)) {
      throw new DomainProblemError('PERMISSION_DENIED', 403);
    }
  }

  private async callDomain<T>(work: () => Promise<T>): Promise<T> {
    try {
      return await work();
    } catch (error) {
      if (!(error instanceof TaskDomainError)) throw error;
      if (error.code === 'READONLY_FIELD' || error.code === 'INVALID_PROGRESS') throw new DomainProblemError('VALIDATION_FAILED', 400);
      if (error.code === 'SOURCE_EVENT_COMPLETION_REQUIRED' || error.code === 'DEPENDENCY_BLOCKED' || error.code === 'DEPENDENT_CONSUMED') throw new DomainProblemError('BUSINESS_RULE_VIOLATION', 422, { kind: 'BUSINESS_RULE', violations: [{ field: 'task', code: error.code, message: 'The requested task transition is not allowed.' }] });
      throw new DomainProblemError('STATE_CONFLICT', 409);
    }
  }
}
