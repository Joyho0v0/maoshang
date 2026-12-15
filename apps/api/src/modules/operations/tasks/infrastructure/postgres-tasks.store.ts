import { randomUUID } from 'node:crypto';
import { createHash, createHmac } from 'node:crypto';
import type { Pool, PoolClient, QueryResultRow } from 'pg';
import { DomainProblemError } from '../../../../common/http/domain-error.js';
import { buildScopePredicate, type AuthorizationPrincipal } from '../../../identity/domain/authz.js';
import { DEFAULT_TASK_EDIT_POLICY, Task, taskReadonlyFields, type TaskEditPolicy, type TaskSnapshot } from '../domain/task.js';
import type { ActivityPageApi, ReassignInput, TaskApi, TaskCreateInput, TaskListQuery, TaskPageApi, TaskReferencePolicy, TaskStore, TaskUpdateInput, OptionalNoteInput, TaskCompleteInput, ReasonInput, TaskTimePolicy, TaskCommentApi, TaskCommentCreateInput, TaskCommentListQuery, TaskCommentPageApi } from '../application/tasks.ports.js';

interface TaskRow extends QueryResultRow {
  id: string; organization_id: string; origin: 'MANUAL' | 'SYSTEM'; task_type: string; source_type: string | null; source_id: string | null;
  rule_key: string | null; occurrence_key: string | null; title: string; description: string | null; status: TaskSnapshot['status']; priority: TaskSnapshot['priority'];
  progress: number; completion_mode: TaskSnapshot['completionMode']; assignee_user_id: string | null; owner_group_id: string; due_at: Date | null; time_zone: string;
  version: number | string; created_by: string; updated_by: string; created_at: Date; updated_at: Date; owner_group_label: string; assignee_label: string | null;
  created_by_label: string; updated_by_label: string; comments_count: number | string;
}

interface ActivityRow extends QueryResultRow {
  id: string; action: string; actor_user_id: string | null; actor_label: string | null; reason: string | null; note: string | null; occurred_at: Date; request_id: string;
}

interface TaskCommentRow extends QueryResultRow {
  id: string;
  task_id: string;
  body: string;
  author_user_id: string;
  author_label: string | null;
  created_at: Date;
  cursor_created_at_utc: string;
  task_version: number | string;
}

interface TaskCommentPageRow extends QueryResultRow {
  id: string | null;
  task_id: string | null;
  body: string | null;
  author_user_id: string | null;
  author_label: string | null;
  created_at: Date | null;
  cursor_created_at_utc: string | null;
  task_version: number | string;
}

interface TaskKeysetRow extends TaskRow {
  cursor_updated_at_utc: string;
  cursor_due_at_utc: string | null;
}

interface ActivityKeysetRow extends ActivityRow {
  cursor_occurred_at_utc: string;
}

export class PostgresTasksStore implements TaskStore {
  constructor(
    private readonly pool: Pool,
    private readonly timePolicy: TaskTimePolicy = FAIL_CLOSED_TIME_POLICY,
    private readonly editPolicy: TaskEditPolicy = DEFAULT_TASK_EDIT_POLICY,
    private readonly referencePolicy: TaskReferencePolicy = DEFAULT_REFERENCE_POLICY,
  ) {}

  private async nowForOrganization(organizationId: string): Promise<string> {
    return currentTime(this.timePolicy, organizationId);
  }

  async withTransaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await work(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }

  async createTask(client: PoolClient, principal: AuthorizationPrincipal, input: TaskCreateInput, requestId: string, commandId: string): Promise<TaskApi> {
    if (input.completionMode !== 'MANUAL_ACTION') throw new DomainProblemError('VALIDATION_FAILED', 400);
    const id = randomUUID();
    const now = await this.nowForOrganization(principal.organizationId);
    await this.assertGroupWritable(client, principal, input.ownerGroupId, now);
    await this.assertAssigneeAssignable(client, principal, input.ownerGroupId, input.assigneeUserId ?? null, now);
    const timeZone = await this.timePolicy.timeZoneForOrganization(principal.organizationId);
    assertTimeZone(timeZone);
    const task = Task.createManual({
      id, organizationId: principal.organizationId, taskType: input.taskType, title: input.title,
      ...(input.description === undefined ? {} : { description: input.description }), priority: input.priority,
      ownerGroupId: input.ownerGroupId, ...(input.assigneeUserId === undefined ? {} : { assigneeUserId: input.assigneeUserId }),
      ...(input.dueAt === undefined ? {} : { dueAt: input.dueAt }), timeZone, createdBy: principal.userId, now,
    }).snapshot();
    await client.query(`INSERT INTO operations.task
      (id,organization_id,owner_group_id,origin,task_type,title,description,assignee_user_id,due_at,time_zone,priority,status,progress,completion_mode,version,created_by,updated_by)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$16)`,
      [task.id, task.organizationId, task.ownerGroupId, task.origin, task.taskType, task.title, task.description, task.assigneeUserId, task.dueAt, task.timeZone, task.priority, task.status, task.progress, task.completionMode, task.version, principal.userId]);
    await appendActivity(client, principal, id, 'TASK_CREATED', null, null, requestId);
    await appendAudit(client, principal, 'task.created', id, requestId, { commandId, status: task.status });
    await appendOutbox(client, principal.organizationId, id, 'task.created', { taskId: id, commandId, requestId });
    return this.project(client, principal, id);
  }

  async getTask(executor: Pool | PoolClient, principal: AuthorizationPrincipal, taskId: string): Promise<TaskApi | undefined> {
    const row = await this.load(executor, principal, taskId);
    if (row === undefined || !visible(principal, row)) return undefined;
    return this.projectRow(executor, principal, row);
  }

  async getTaskForReplay(executor: Pool | PoolClient, principal: AuthorizationPrincipal, taskId: string): Promise<TaskApi | undefined> {
    const row = await this.load(executor, principal, taskId);
    if (row === undefined || !visible(principal, row)) return undefined;
    return this.projectRow(executor, principal, row);
  }

  async projectReplayTask(executor: Pool | PoolClient, principal: AuthorizationPrincipal, storedTask: TaskApi, currentTask: TaskApi): Promise<TaskApi> {
    void executor;
    return {
      ...storedTask,
      source: await replaySource(principal, storedTask.source, this.referencePolicy),
      assignee: await replayUser(principal, storedTask.assignee, this.referencePolicy),
      ownerGroup: await replayGroup(principal, storedTask.ownerGroup, this.referencePolicy),
      dependencies: await Promise.all(storedTask.dependencies.map(async (dependency) => {
        if (dependency.visibility === 'REDACTED') return dependency;
        const allowed = await this.referencePolicy.canReadSource(principal, 'TASK', dependency.taskId);
        return allowed ? dependency : { visibility: 'REDACTED', blocking: dependency.blocking };
      })),
      capabilities: storedTask.capabilities.filter((capability) => currentTask.capabilities.includes(capability)),
      allowedTransitions: storedTask.allowedTransitions.filter((transition) => currentTask.allowedTransitions.some((current) => current.action === transition.action && current.operationId === transition.operationId && current.targetStatus === transition.targetStatus)),
      readonlyFields: [...new Set([...storedTask.readonlyFields, ...currentTask.readonlyFields])],
      audit: {
        ...storedTask.audit,
        createdBy: await replayUser(principal, storedTask.audit.createdBy, this.referencePolicy),
        updatedBy: await replayUser(principal, storedTask.audit.updatedBy, this.referencePolicy),
      },
    };
  }

  async listTasks(principal: AuthorizationPrincipal, query: TaskListQuery): Promise<TaskPageApi> {
    const size = query.size ?? 20;
    if (!Number.isInteger(size) || size < 1 || size > 100) throw new DomainProblemError('VALIDATION_FAILED', 400);
    const sort = query.sort ?? 'dueAt,id';
    if (!['dueAt,id', '-dueAt,-id', '-updatedAt,-id', 'updatedAt,id', '-priority,-id', 'priority,id'].includes(sort)) throw new DomainProblemError('VALIDATION_FAILED', 400);
    const scope = buildScopePredicate(principal, { organizationColumn: 't.organization_id', ownerColumn: 't.assignee_user_id', groupColumn: 't.owner_group_id' }, 'TASK');
    const values: unknown[] = [...scope.params];
    const conditions = [scope.sql];
    addArrayFilter(conditions, values, 't.origin', query.origins);
    addArrayFilter(conditions, values, 't.status', query.statuses);
    addArrayFilter(conditions, values, 't.priority', query.priorities);
    addArrayFilter(conditions, values, 't.task_type', query.taskTypes);
    if (query.assigneeId !== undefined) { values.push(query.assigneeId); conditions.push(`t.assignee_user_id = $${values.length}`); }
    addArrayFilter(conditions, values, 't.owner_group_id', query.groupIds, 'uuid');
    addArrayFilter(conditions, values, 't.source_type', query.sourceTypes);
    if (query.sourceId !== undefined) { values.push(query.sourceId); conditions.push(`t.source_id = $${values.length}`); }
    const timeZone = await this.timePolicy.timeZoneForOrganization(principal.organizationId);
    assertTimeZone(timeZone);
    const recoveredAsOf = query.after === undefined ? undefined : decodeTaskCursorAsOf(query.after);
    const asOf = recoveredAsOf ?? await this.nowForOrganization(principal.organizationId);
    if (query.dueBuckets !== undefined && query.dueBuckets.length > 0) {
      if (query.dueBuckets.some((bucket) => !['OVERDUE', 'TODAY', 'UPCOMING', 'NO_DUE'].includes(bucket))) throw new DomainProblemError('VALIDATION_FAILED', 400);
      const dueConditions: string[] = query.dueBuckets.includes('NO_DUE') ? ['t.due_at IS NULL'] : [];
      const calendarBuckets = query.dueBuckets.filter((bucket) => bucket !== 'NO_DUE');
      if (calendarBuckets.length > 0) {
        values.push(timeZone);
        const timeZoneParam = `$${values.length}`;
        values.push(asOf);
        const asOfParam = `$${values.length}`;
        const localDate = `((${asOfParam}::timestamptz AT TIME ZONE ${timeZoneParam})::date)`;
        // A rollback across midnight can split one local date into separate UTC ranges.
        const dueLocalDate = `(t.due_at AT TIME ZONE ${timeZoneParam})::date`;
        dueConditions.push(...calendarBuckets.map((bucket) => bucket === 'OVERDUE' ? `${dueLocalDate} < ${localDate}` : bucket === 'TODAY' ? `${dueLocalDate} = ${localDate}` : `${dueLocalDate} > ${localDate}`));
      }
      conditions.push(`(${dueConditions.join(' OR ')})`);
    }
    const effectiveQuery = normalizeTaskListQuery(query, size, sort);
    const cursorFilters = cursorBinding(effectiveQuery, principal, timeZone, asOf);
    const cursor = query.after === undefined ? undefined : decodeTaskCursor(query.after, sort, cursorFilters);
    if (cursor !== undefined) appendKeysetCondition(conditions, values, sort, cursor);
    const priorityExpression = `(CASE t.priority WHEN 'LOW' THEN 1 WHEN 'MEDIUM' THEN 2 WHEN 'HIGH' THEN 3 WHEN 'URGENT' THEN 4 END)`;
    const order = sort.includes('dueAt') ? `t.due_at ${sort.startsWith('-') ? 'DESC NULLS LAST' : 'ASC NULLS LAST'}, t.id ${sort.startsWith('-') ? 'DESC' : 'ASC'}` : sort.includes('priority') ? `${priorityExpression} ${sort.startsWith('-') ? 'DESC' : 'ASC'}, t.id ${sort.startsWith('-') ? 'DESC' : 'ASC'}` : `t.updated_at ${sort.startsWith('-') ? 'DESC' : 'ASC'}, t.id ${sort.startsWith('-') ? 'DESC' : 'ASC'}`;
    values.push(size + 1);
    const result = await this.pool.query<TaskKeysetRow>(`${taskSelect(true)} WHERE ${conditions.join(' AND ')} ORDER BY ${order} LIMIT $${values.length}`, values);
    const rows = result.rows.slice(0, size);
    const data = await Promise.all(rows.map((row) => this.projectRow(this.pool, principal, row)));
    const last = rows.at(-1);
    const hasNext = result.rows.length > size;
    return { data, page: { hasNext, nextCursor: hasNext && last !== undefined ? encodeTaskCursor(sort, cursorFilters, cursorValue(last, sort), last.id) : null } } as TaskPageApi;
  }

  async listActivity(executor: Pool | PoolClient, principal: AuthorizationPrincipal, taskId: string, query: { readonly after?: string; readonly size?: number; readonly sort?: string }): Promise<ActivityPageApi | undefined> {
    const task = await this.load(executor, principal, taskId);
    if (task === undefined || !visible(principal, task)) return undefined;
    const size = query.size ?? 20;
    if (!Number.isInteger(size) || size < 1 || size > 100) throw new DomainProblemError('VALIDATION_FAILED', 400);
    const sort = query.sort ?? '-occurredAt,-id';
    if (!['-occurredAt,-id', 'occurredAt,id'].includes(sort)) throw new DomainProblemError('VALIDATION_FAILED', 400);
    const binding = activityCursorBinding(principal, taskId, sort, size);
    const cursor = query.after === undefined ? undefined : decodeTaskCursor(query.after, sort, binding);
    const values: unknown[] = [principal.organizationId, taskId];
    const conditions = ['a.organization_id=$1', 'a.task_id=$2'];
    if (cursor !== undefined) appendActivityCursorCondition(conditions, values, sort, cursor);
    const result = await executor.query<ActivityKeysetRow>(`SELECT a.id,a.action,a.actor_user_id,u.display_name AS actor_label,a.reason,a.note,a.occurred_at,a.request_id,
      to_char(a.occurred_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS cursor_occurred_at_utc
      FROM operations.task_activity a LEFT JOIN iam.user_account u ON u.organization_id=a.organization_id AND u.id=a.actor_user_id
      WHERE ${conditions.join(' AND ')} ORDER BY a.occurred_at ${sort.startsWith('-') ? 'DESC' : 'ASC'},a.id ${sort.startsWith('-') ? 'DESC' : 'ASC'} LIMIT $${values.length + 1}`, [...values, size + 1]);
    const rows = result.rows.slice(0, size);
    const hasNext = result.rows.length > size;
    const last = rows.at(-1);
    const data = await Promise.all(rows.map(async (row) => {
      const actorVisible = row.actor_user_id !== null && await this.referencePolicy.canReadUser(principal, row.actor_user_id);
      return {
        id: row.id,
        action: row.action,
        actor: row.actor_user_id === null || !actorVisible
          ? { visibility: 'REDACTED', id: null, label: null }
          : { visibility: 'VISIBLE', id: row.actor_user_id, label: row.actor_label ?? row.actor_user_id },
        reason: row.reason,
        note: row.note,
        occurredAt: row.occurred_at.toISOString(),
        requestId: row.request_id,
      };
    }));
    return { data, page: { hasNext, nextCursor: hasNext && last !== undefined ? encodeTaskCursor(sort, binding, requireUtcMicrosecondCursor(last.cursor_occurred_at_utc, 'cursor_occurred_at_utc'), last.id) : null } } as ActivityPageApi;
  }

  async updateTask(client: PoolClient, principal: AuthorizationPrincipal, taskId: string, expectedVersion: number, input: TaskUpdateInput, requestId: string, commandId: string): Promise<TaskApi> {
    const row = await this.lockVisible(client, principal, taskId, expectedVersion);
    const task = Task.from(toSnapshot(row));
    const next = task.update(input as Record<string, unknown>, this.editPolicy);
    await client.query(`UPDATE operations.task SET title=$3,description=$4,priority=$5,progress=$6, due_at=$7,version=$8,updated_by=$9,updated_at=clock_timestamp() WHERE organization_id=$1 AND id=$2 AND version=$10`, [principal.organizationId, taskId, next.title, next.description, next.priority, next.progress, next.dueAt, next.version, principal.userId, expectedVersion]);
    await appendActivity(client, principal, taskId, 'TASK_UPDATED', null, null, requestId);
    await appendAudit(client, principal, 'task.updated', taskId, requestId, { commandId, version: next.version });
    await appendOutbox(client, principal.organizationId, taskId, 'task.updated', { taskId, commandId, requestId });
    return this.project(client, principal, taskId);
  }

  async transitionTask(client: PoolClient, principal: AuthorizationPrincipal, taskId: string, expectedVersion: number, action: 'START' | 'COMPLETE' | 'CANCEL' | 'REOPEN', input: OptionalNoteInput | TaskCompleteInput | ReasonInput, requestId: string, commandId: string): Promise<TaskApi> {
    await lockTaskGraph(client, principal.organizationId);
    const row = await this.lockVisible(client, principal, taskId, expectedVersion);
    const task = Task.from(toSnapshot(row));
    const blocking = await this.hasBlockingDependency(client, principal.organizationId, taskId);
    let next: TaskSnapshot;
    if (action === 'START') next = task.start(blocking);
    else if (action === 'COMPLETE') next = task.complete(blocking);
    else if (action === 'CANCEL') next = task.cancel();
    else next = task.reopen(await this.hasConsumedDependent(client, principal.organizationId, taskId));
    await client.query(`UPDATE operations.task SET status=$3,progress=$4,version=$5,updated_by=$6,updated_at=clock_timestamp() WHERE organization_id=$1 AND id=$2 AND version=$7`, [principal.organizationId, taskId, next.status, next.progress, next.version, principal.userId, expectedVersion]);
    const reason = typeof input === 'object' && input !== null && 'reason' in input && typeof input.reason === 'string' ? input.reason : null;
    const note = typeof input === 'object' && input !== null && 'note' in input && typeof input.note === 'string' ? input.note : null;
    await appendActivity(client, principal, taskId, `TASK_${action}`, reason, note, requestId);
    await appendAudit(client, principal, `task.${action.toLowerCase()}`, taskId, requestId, { commandId, status: next.status });
    await appendOutbox(client, principal.organizationId, taskId, `task.${action.toLowerCase()}`, { taskId, commandId, requestId });
    return this.project(client, principal, taskId);
  }

  async reassignTask(client: PoolClient, principal: AuthorizationPrincipal, taskId: string, expectedVersion: number, input: ReassignInput, requestId: string, commandId: string): Promise<TaskApi> {
    const row = await this.lockVisible(client, principal, taskId, expectedVersion);
    if (row.status === 'COMPLETED' || row.status === 'CANCELLED') throw new DomainProblemError('STATE_CONFLICT', 409, { kind: 'STATE_CONFLICT', resourceType: 'TASK', resourceId: taskId, reasonCode: 'INVALID_STATE', currentState: row.status });
    const now = await this.nowForOrganization(principal.organizationId);
    if (input.assigneeUserId !== null) {
      await this.assertAssigneeAssignable(client, principal, row.owner_group_id, input.assigneeUserId, now);
    }
    const version = Number(row.version) + 1;
    await client.query(`UPDATE operations.task SET assignee_user_id=$3,version=$4,updated_by=$5,updated_at=clock_timestamp() WHERE organization_id=$1 AND id=$2 AND version=$6`, [principal.organizationId, taskId, input.assigneeUserId, version, principal.userId, expectedVersion]);
    await appendActivity(client, principal, taskId, 'TASK_REASSIGNED', input.reason, null, requestId);
    await appendAudit(client, principal, 'task.reassigned', taskId, requestId, { commandId, assigneeUserId: input.assigneeUserId });
    await appendOutbox(client, principal.organizationId, taskId, 'task.reassigned', { taskId, commandId, requestId });
    return this.projectReassignmentReceipt(client, principal, taskId);
  }

  async addDependency(client: PoolClient, principal: AuthorizationPrincipal, taskId: string, dependsOnTaskId: string, expectedVersion: number, requestId: string, commandId: string): Promise<TaskApi> {
    await lockTaskGraph(client, principal.organizationId);
    const source = await this.lockVisible(client, principal, taskId, expectedVersion, true);
    const target = await this.load(client, principal, dependsOnTaskId, true);
    if (target === undefined || !visible(principal, target)) throw taskNotFound(taskId);
    this.assertDependencyEditable(source);
    if (taskId === dependsOnTaskId) throw taskStateConflict(taskId, source.status, 'DEPENDENCY_CYCLE');
    const edgeState = await client.query<{ dependency_count: number; already_exists: boolean }>(
      `SELECT count(*)::int AS dependency_count,
              COALESCE(bool_or(depends_on_task_id=$3::uuid),false) AS already_exists
         FROM operations.task_dependency
        WHERE organization_id=$1 AND task_id=$2`,
      [principal.organizationId, taskId, dependsOnTaskId],
    );
    if (edgeState.rows[0]?.already_exists === true) throw taskStateConflict(taskId, source.status, 'DEPENDENCY_ALREADY_EXISTS');
    if ((edgeState.rows[0]?.dependency_count ?? 0) >= 100) throw taskStateConflict(taskId, source.status, 'DEPENDENCY_LIMIT_REACHED');
    try {
      await client.query(`INSERT INTO operations.task_dependency (organization_id,task_id,depends_on_task_id,created_by) VALUES ($1,$2,$3,$4)`, [principal.organizationId, taskId, dependsOnTaskId, principal.userId]);
    } catch (error) {
      throw dependencyWriteError(error, taskId, source.status);
    }
    await this.writeDependencyMutation(client, principal, source, taskId, 'TASK_DEPENDENCY_ADDED', null, requestId, commandId, 'task.dependency.added', 'task.dependency.added', { dependsOnTaskId });
    return this.project(client, principal, taskId);
  }

  async removeDependency(client: PoolClient, principal: AuthorizationPrincipal, taskId: string, dependsOnTaskId: string, expectedVersion: number, reason: string, requestId: string, commandId: string): Promise<TaskApi> {
    await lockTaskGraph(client, principal.organizationId);
    const source = await this.lockVisible(client, principal, taskId, expectedVersion, true);
    const target = await this.load(client, principal, dependsOnTaskId, true);
    if (target === undefined || !visible(principal, target)) throw taskNotFound(taskId);
    this.assertDependencyEditable(source);
    if (typeof reason !== 'string' || reason.trim().length === 0 || Array.from(reason).length > 2048) throw taskValidationError(taskId, 'reason', 'INVALID_REASON');
    const removed = await client.query(`DELETE FROM operations.task_dependency WHERE organization_id=$1 AND task_id=$2 AND depends_on_task_id=$3`, [principal.organizationId, taskId, dependsOnTaskId]);
    if (removed.rowCount !== 1) throw taskNotFound(taskId);
    await this.writeDependencyMutation(client, principal, source, taskId, 'TASK_DEPENDENCY_REMOVED', reason, requestId, commandId, 'task.dependency.removed', 'task.dependency.removed', { dependsOnTaskId, reason });
    return this.project(client, principal, taskId);
  }

  private assertDependencyEditable(source: TaskRow): void {
    if (source.status !== 'TODO') throw taskStateConflict(source.id, source.status, 'DEPENDENCY_TASK_NOT_EDITABLE');
  }

  private async writeDependencyMutation(client: PoolClient, principal: AuthorizationPrincipal, source: TaskRow, taskId: string, activityAction: string, reason: string | null, requestId: string, commandId: string, auditAction: string, eventType: string, payload: Record<string, unknown>): Promise<void> {
    const version = Number(source.version) + 1;
    await client.query(`UPDATE operations.task SET version=$3,updated_by=$4,updated_at=clock_timestamp() WHERE organization_id=$1 AND id=$2 AND version=$5`, [principal.organizationId, taskId, version, principal.userId, source.version]);
    await appendActivity(client, principal, taskId, activityAction, reason, null, requestId);
    await appendAudit(client, principal, auditAction, taskId, requestId, { commandId, version, ...payload });
    const eventPayload = Object.fromEntries(Object.entries(payload).filter(([key]) => key !== 'reason'));
    await appendOutbox(client, principal.organizationId, taskId, eventType, { taskId, commandId, requestId, version, ...eventPayload });
  }

  async listComments(executor: Pool | PoolClient, principal: AuthorizationPrincipal, taskId: string, query: TaskCommentListQuery): Promise<TaskCommentPageApi | undefined> {
    const sort = query.sort ?? '-createdAt,-id';
    if (sort !== '-createdAt,-id' && sort !== 'createdAt,id') throw new DomainProblemError('VALIDATION_FAILED', 400);
    const pageSize = query.size ?? 20;
    if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100) throw new DomainProblemError('VALIDATION_FAILED', 400);
    const binding = taskCommentCursorBinding(principal, taskId, sort, pageSize);
    const cursor = query.after === undefined ? undefined : decodeTaskCursor(query.after, sort, binding);
    if (cursor !== undefined && typeof cursor.value !== 'string') throw new DomainProblemError('VALIDATION_FAILED', 400);
    const scope = buildScopePredicate(principal, { organizationColumn: 'p.organization_id', ownerColumn: 'p.assignee_user_id', groupColumn: 'p.owner_group_id' }, 'TASK');
    const values: unknown[] = [...scope.params, taskId];
    const parentIdParam = `$${values.length}`;
    const commentConditions: string[] = [];
    if (cursor !== undefined) {
      const comparator = sort.startsWith('-') ? '<' : '>';
      values.push(cursor.value, cursor.id);
      commentConditions.push(`(c.created_at ${comparator} $${values.length - 1}::timestamptz OR (c.created_at=$${values.length - 1}::timestamptz AND c.id ${comparator} $${values.length}::uuid))`);
    }
    values.push(pageSize + 1);
    const direction = sort.startsWith('-') ? 'DESC' : 'ASC';
    const rows = await executor.query<TaskCommentPageRow>(
      `SELECT c.id,c.task_id,c.body,c.author_user_id,c.author_label,c.created_at,p.version AS task_version,c.cursor_created_at_utc
         FROM operations.task p
         LEFT JOIN LATERAL (
           SELECT c.id,c.task_id,c.body,c.author_user_id,u.display_name AS author_label,c.created_at,
                  to_char(c.created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS cursor_created_at_utc
             FROM operations.task_comment c
             LEFT JOIN iam.user_account u ON u.organization_id=c.organization_id AND u.id=c.author_user_id
            WHERE c.organization_id=p.organization_id AND c.task_id=p.id${commentConditions.length === 0 ? '' : ` AND ${commentConditions.join(' AND ')}`}
            ORDER BY c.created_at ${direction},c.id ${direction}
            LIMIT $${values.length}
         ) c ON true
        WHERE ${scope.sql} AND p.id=${parentIdParam}
        ORDER BY c.created_at ${direction},c.id ${direction}`,
      values,
    );
    if (rows.rows.length === 0) return undefined;
    const pageRows = rows.rows.filter((row): row is TaskCommentPageRow & TaskCommentRow => row.id !== null);
    const hasNext = pageRows.length > pageSize;
    const returnedRows = pageRows.slice(0, pageSize);
    const last = returnedRows.at(-1);
    const data = await Promise.all(returnedRows.map((row) => this.commentApi(principal, row)));
    return { data, page: { hasNext, nextCursor: hasNext && last !== undefined ? encodeTaskCursor(sort, binding, requireUtcMicrosecondCursor(last.cursor_created_at_utc, 'cursor_created_at_utc'), last.id) : null } };
  }

  async createComment(client: PoolClient, principal: AuthorizationPrincipal, taskId: string, expectedVersion: number, input: TaskCommentCreateInput, requestId: string, commandId: string): Promise<TaskCommentApi> {
    const parent = await this.lockVisible(client, principal, taskId, expectedVersion, true);
    const body = input?.body;
    const fileIds = input?.fileIds ?? [];
    if (!isValidTaskCommentBody(body) || !Array.isArray(fileIds) || fileIds.length > 20 || fileIds.some((fileId) => typeof fileId !== 'string') || new Set(fileIds).size !== fileIds.length) {
      throw taskValidationError(taskId, 'body', 'INVALID_COMMENT_BODY');
    }
    const commentId = randomUUID();
    const version = Number(parent.version) + 1;
    const inserted = await client.query<{ id: string; created_at: Date }>(`INSERT INTO operations.task_comment (id,organization_id,task_id,author_user_id,body) VALUES ($1,$2,$3,$4,$5) RETURNING id,created_at`, [commentId, principal.organizationId, taskId, principal.userId, body]);
    await client.query(`UPDATE operations.task SET version=$3,updated_by=$4,updated_at=clock_timestamp() WHERE organization_id=$1 AND id=$2 AND version=$5`, [principal.organizationId, taskId, version, principal.userId, parent.version]);
    await appendActivity(client, principal, taskId, 'TASK_COMMENTED', null, null, requestId);
    await appendAudit(client, principal, 'task.commented', taskId, requestId, { commandId, commentId, version });
    await appendOutbox(client, principal.organizationId, taskId, 'task.comment.created', { taskId, commentId, commandId, requestId, version });
    const row: TaskCommentRow = { id: commentId, task_id: taskId, body, author_user_id: principal.userId, author_label: null, created_at: inserted.rows[0]!.created_at, cursor_created_at_utc: '', task_version: version };
    return this.commentApi(principal, row);
  }

  async detachCommentAttachment(client: PoolClient, principal: AuthorizationPrincipal, taskId: string, commentId: string, fileId: string, expectedVersion: number, reason: string, requestId: string, commandId: string, unlinkAttachment: () => Promise<void>): Promise<TaskCommentApi> {
    const parent = await this.lockVisible(client, principal, taskId, expectedVersion, true);
    if (typeof reason !== 'string' || reason.trim().length === 0 || Array.from(reason).length > 2048) throw taskValidationError(taskId, 'reason', 'INVALID_REASON');
    const found = await client.query<Omit<TaskCommentRow, 'task_version' | 'cursor_created_at_utc'>>(
      `SELECT c.id,c.task_id,c.body,c.author_user_id,u.display_name AS author_label,c.created_at
         FROM operations.task_comment c
         LEFT JOIN iam.user_account u ON u.organization_id=c.organization_id AND u.id=c.author_user_id
        WHERE c.organization_id=$1 AND c.task_id=$2 AND c.id=$3
        FOR UPDATE OF c`,
      [principal.organizationId, taskId, commentId],
    );
    const row = found.rows[0];
    if (row === undefined) throw new DomainProblemError('RESOURCE_NOT_FOUND', 404);
    await unlinkAttachment();
    const version = Number(parent.version) + 1;
    const updated = await client.query(
      `UPDATE operations.task SET version=$3,updated_by=$4,updated_at=clock_timestamp()
        WHERE organization_id=$1 AND id=$2 AND version=$5`,
      [principal.organizationId, taskId, version, principal.userId, parent.version],
    );
    if (updated.rowCount !== 1) throw new DomainProblemError('PRECONDITION_FAILED', 412, { kind: 'VERSION_CONFLICT', resourceHref: `/api/v2/tasks/${taskId}` });
    await appendActivity(client, principal, taskId, 'TASK_COMMENT_ATTACHMENT_DETACHED', reason, null, requestId);
    await appendAudit(client, principal, 'task.comment.attachment.detached', taskId, requestId, { commandId, commentId, fileId, reason, version });
    await appendOutbox(client, principal.organizationId, taskId, 'task.comment.attachment.detached', { taskId, commentId, fileId, commandId, requestId, reason, version });
    return this.commentApi(principal, {
      id: row.id,
      task_id: row.task_id,
      body: row.body,
      author_user_id: row.author_user_id,
      author_label: row.author_label,
      created_at: row.created_at,
      cursor_created_at_utc: '',
      task_version: version,
    });
  }

  async projectReplayComment(executor: Pool | PoolClient, principal: AuthorizationPrincipal, stored: TaskCommentApi): Promise<TaskCommentApi | undefined> {
    const parent = await this.load(executor, principal, stored.taskId);
    if (parent === undefined || !visible(principal, parent)) return undefined;
    if (stored.author.visibility === 'REDACTED' || !await this.referencePolicy.canReadUser(principal, stored.author.id)) return { ...stored, author: { visibility: 'REDACTED', id: null, label: null } };
    return stored;
  }

  private async commentApi(principal: AuthorizationPrincipal, row: TaskCommentRow): Promise<TaskCommentApi> {
    const authorVisible = await this.referencePolicy.canReadUser(principal, row.author_user_id);
    return {
      id: row.id,
      taskId: row.task_id,
      body: row.body,
      author: authorVisible ? { visibility: 'VISIBLE', id: row.author_user_id, label: row.author_label ?? row.author_user_id } : { visibility: 'REDACTED', id: null, label: null },
      attachments: [],
      createdAt: row.created_at.toISOString(),
      version: Number(row.task_version),
    } as TaskCommentApi;
  }

  private async lockVisible(client: PoolClient, principal: AuthorizationPrincipal, taskId: string, expectedVersion: number, includeResourceLocator = false): Promise<TaskRow> {
    const row = await this.load(client, principal, taskId, true);
    if (row === undefined || !visible(principal, row)) throw includeResourceLocator ? taskNotFound(taskId) : new DomainProblemError('RESOURCE_NOT_FOUND', 404);
    if (Number(row.version) !== expectedVersion) throw new DomainProblemError('PRECONDITION_FAILED', 412, { kind: 'VERSION_CONFLICT', currentVersion: Number(row.version), currentEtag: `"v${row.version}"`, resourceHref: `/api/v2/tasks/${taskId}` });
    return row;
  }

  private async assertGroupWritable(client: PoolClient, principal: AuthorizationPrincipal, groupId: string, at: string): Promise<void> {
    const scope = principal.scopes.get('TASK');
    if (scope?.scopeType === 'GROUP_SET' && !scope.groupIds.includes(groupId)) throw new DomainProblemError('PERMISSION_DENIED', 403);
    if (scope?.scopeType === 'OWN') {
      const membership = await client.query(`SELECT 1 FROM org.membership WHERE organization_id=$1 AND user_id=$2 AND business_group_id=$3 AND status='ACTIVE' AND valid_from <= $4::timestamptz AND (valid_to IS NULL OR valid_to > $4::timestamptz)`, [principal.organizationId, principal.userId, groupId, at]);
      if (membership.rowCount !== 1) throw new DomainProblemError('PERMISSION_DENIED', 403);
    }
  }

  private async assertAssigneeAssignable(client: PoolClient, principal: AuthorizationPrincipal, groupId: string, assigneeUserId: string | null, at: string): Promise<void> {
    if (assigneeUserId === null) return;
    const target = await client.query(`SELECT 1 FROM iam.user_account u JOIN org.membership m ON m.organization_id=u.organization_id AND m.user_id=u.id AND m.business_group_id=$3 AND m.status='ACTIVE' AND m.valid_from <= $4::timestamptz AND (m.valid_to IS NULL OR m.valid_to > $4::timestamptz) WHERE u.organization_id=$1 AND u.id=$2 AND u.status='ACTIVE'`, [principal.organizationId, assigneeUserId, groupId, at]);
    if (target.rowCount !== 1) throw new DomainProblemError('VALIDATION_FAILED', 400);
  }

  private async load(executor: Pool | PoolClient, principal: AuthorizationPrincipal, taskId: string, lock = false): Promise<TaskRow | undefined> {
    const scope = buildScopePredicate(principal, { organizationColumn: 't.organization_id', ownerColumn: 't.assignee_user_id', groupColumn: 't.owner_group_id' }, 'TASK');
    const taskParam = `$${scope.params.length + 1}`;
    const result = await executor.query<TaskRow>(`${taskSelect()} WHERE ${scope.sql} AND t.id=${taskParam} ${lock ? 'FOR UPDATE OF t' : ''}`, [...scope.params, taskId]);
    return result.rows[0];
  }

  private async project(executor: Pool | PoolClient, principal: AuthorizationPrincipal, taskId: string): Promise<TaskApi> {
    const row = await this.load(executor, principal, taskId);
    if (row === undefined) throw new Error('Task disappeared after mutation.');
    return this.projectRow(executor, principal, row);
  }

  private async projectReassignmentReceipt(executor: PoolClient, principal: AuthorizationPrincipal, taskId: string): Promise<TaskApi> {
    const result = await executor.query<TaskRow>(`${taskSelect()} WHERE t.organization_id=$1 AND t.id=$2`, [principal.organizationId, taskId]);
    const row = result.rows[0];
    if (row === undefined) throw new Error('Task disappeared after reassignment.');
    const projected = await this.projectRow(executor, principal, row);
    if (visible(principal, row)) return projected;
    return { ...projected, capabilities: [], allowedTransitions: [] };
  }

  private async projectRow(executor: Pool | PoolClient, principal: AuthorizationPrincipal, row: TaskRow): Promise<TaskApi> {
    const dependencies = await executor.query<{ task_id: string; title: string; status: TaskSnapshot['status']; assignee_user_id: string | null; owner_group_id: string }>(`SELECT d.depends_on_task_id AS task_id,t.title,t.status,t.assignee_user_id,t.owner_group_id FROM operations.task_dependency d JOIN operations.task t ON t.organization_id=d.organization_id AND t.id=d.depends_on_task_id WHERE d.organization_id=$1 AND d.task_id=$2 ORDER BY d.created_at,d.depends_on_task_id`, [row.organization_id, row.id]);
    const dependents = await executor.query<{ status: TaskSnapshot['status'] }>(`SELECT t.status FROM operations.task_dependency d JOIN operations.task t ON t.organization_id=d.organization_id AND t.id=d.task_id WHERE d.organization_id=$1 AND d.depends_on_task_id=$2`, [row.organization_id, row.id]);
    const dependencyApi = dependencies.rows.map((dependency) => visible(principal, { organization_id: row.organization_id, assignee_user_id: dependency.assignee_user_id, owner_group_id: dependency.owner_group_id }) ? { visibility: 'VISIBLE', taskId: dependency.task_id, title: dependency.title, status: dependency.status, blocking: dependency.status !== 'COMPLETED' } : { visibility: 'REDACTED', blocking: dependency.status !== 'COMPLETED' });
    const sourceVisible = row.source_type !== null && row.source_id !== null && await this.referencePolicy.canReadSource(principal, row.source_type, row.source_id);
    const assigneeVisible = row.assignee_user_id !== null && await this.referencePolicy.canReadUser(principal, row.assignee_user_id);
    const groupVisible = await this.referencePolicy.canReadGroup(principal, row.owner_group_id);
    const createdByVisible = await this.referencePolicy.canReadUser(principal, row.created_by);
    const updatedByVisible = await this.referencePolicy.canReadUser(principal, row.updated_by);
    const snapshot = toSnapshot(row);
    const blocking = dependencies.rows.some((dependency) => dependency.status !== 'COMPLETED');
    const dependentConsumed = dependents.rows.some((dependent) => dependent.status === 'IN_PROGRESS' || dependent.status === 'COMPLETED');
    const visibleDependencyCount = dependencyApi.filter((dependency) => dependency.visibility === 'VISIBLE').length;
    const task = { id: row.id, organizationId: row.organization_id, origin: row.origin, taskType: row.task_type, source: row.source_type === null ? null : sourceVisible ? { visibility: 'VISIBLE', type: row.source_type, id: row.source_id, label: row.source_type, href: `/api/v2/${row.source_type.toLowerCase()}s/${row.source_id}` } : { visibility: 'REDACTED', type: row.source_type, id: null, label: null, href: null }, title: row.title, description: row.description, status: row.status, priority: row.priority, progress: row.progress, completionMode: row.completion_mode, assignee: row.assignee_user_id === null ? null : assigneeVisible ? { visibility: 'VISIBLE', id: row.assignee_user_id, label: row.assignee_label ?? row.assignee_user_id } : { visibility: 'REDACTED', id: null, label: null }, ownerGroup: groupVisible ? { visibility: 'VISIBLE', id: row.owner_group_id, label: row.owner_group_label } : { visibility: 'REDACTED', id: null, label: null }, dueAt: row.due_at?.toISOString() ?? null, timeZone: row.time_zone, dependencies: dependencyApi, commentsCount: Number(row.comments_count), capabilities: capabilities(principal, snapshot, blocking, dependentConsumed, this.editPolicy, visibleDependencyCount, dependencies.rows.length), allowedTransitions: transitions(principal, snapshot, blocking, dependentConsumed, this.editPolicy), readonlyFields: taskReadonlyFields(snapshot, this.editPolicy), audit: { createdBy: createdByVisible ? { visibility: 'VISIBLE', id: row.created_by, label: row.created_by_label } : { visibility: 'REDACTED', id: null, label: null }, createdAt: row.created_at.toISOString(), updatedBy: updatedByVisible ? { visibility: 'VISIBLE', id: row.updated_by, label: row.updated_by_label } : { visibility: 'REDACTED', id: null, label: null }, updatedAt: row.updated_at.toISOString() }, version: Number(row.version) };
    return task as unknown as TaskApi;
  }

  private async hasBlockingDependency(client: PoolClient, organizationId: string, taskId: string): Promise<boolean> {
    const result = await client.query<{ blocking: boolean }>(`SELECT COALESCE(bool_or(t.status <> 'COMPLETED'),false) AS blocking FROM operations.task_dependency d JOIN operations.task t ON t.organization_id=d.organization_id AND t.id=d.depends_on_task_id WHERE d.organization_id=$1 AND d.task_id=$2`, [organizationId, taskId]);
    return result.rows[0]?.blocking === true;
  }

  private async hasConsumedDependent(client: PoolClient, organizationId: string, taskId: string): Promise<boolean> {
    const result = await client.query(`SELECT 1 FROM operations.task_dependency d JOIN operations.task t ON t.organization_id=d.organization_id AND t.id=d.task_id WHERE d.organization_id=$1 AND d.depends_on_task_id=$2 AND t.status IN ('IN_PROGRESS','COMPLETED') LIMIT 1`, [organizationId, taskId]);
    return result.rowCount === 1;
  }
}

export function isValidTaskCommentBody(body: unknown): body is string {
  return typeof body === 'string' && body.trim().length > 0 && Array.from(body).length <= 10_000;
}

const FAIL_CLOSED_TIME_POLICY: TaskTimePolicy = {
  timeZoneForOrganization: async () => { throw new DomainProblemError('VALIDATION_FAILED', 400); },
  nowForOrganization: async () => new Date().toISOString(),
};

const DEFAULT_REFERENCE_POLICY: TaskReferencePolicy = {
  canReadSource: async () => false,
  canReadUser: async (principal, userId) => userId === principal.userId,
  // The fallback store has no live membership query. Never infer that a
  // historical group is still active or belongs to the actor's organization.
  canReadGroup: async () => false,
};

export class PostgresTaskReferencePolicy implements TaskReferencePolicy {
  constructor(private readonly pool: Pool) {}

  async canReadSource(principal: AuthorizationPrincipal, sourceType: string, sourceId: string): Promise<boolean> {
    const source = {
      ORDER: { table: 'orders.order_header', resource: 'ORDER', permission: 'order.read', owner: 'owner_user_id', group: 'business_group_id' },
      DOCUMENT: { table: 'documents.document', resource: 'DOCUMENT', permission: 'document.read', owner: 'owner_user_id', group: 'owner_group_id' },
      DELIVERY: { table: 'operations.delivery', resource: 'DELIVERY', permission: 'delivery.read', owner: 'owner_user_id', group: 'owner_group_id' },
      TASK: { table: 'operations.task', resource: 'TASK', permission: 'task.read', owner: 'assignee_user_id', group: 'owner_group_id' },
    }[sourceType.toUpperCase() as 'ORDER' | 'DOCUMENT' | 'DELIVERY' | 'TASK'];
    if (source === undefined || !principal.permissions.has(source.permission)) return false;
    const scope = buildScopePredicate(principal, { organizationColumn: 'resource.organization_id', ownerColumn: `resource.${source.owner}`, groupColumn: `resource.${source.group}` }, source.resource);
    const idParam = `$${scope.params.length + 1}`;
    const result = await this.pool.query(`SELECT 1 FROM ${source.table} resource WHERE ${scope.sql} AND resource.id=${idParam} LIMIT 1`, [...scope.params, sourceId]);
    return result.rowCount === 1;
  }

  async canReadUser(principal: AuthorizationPrincipal, userId: string): Promise<boolean> {
    if (principal.status !== 'ACTIVE') return false;
    if (userId === principal.userId) return true;
    if (!principal.permissions.has('user.list')) return false;
    const scope = principal.scopes.get('USER');
    if (scope === undefined || scope.scopeType === 'OWN' || (scope.scopeType === 'GROUP_SET' && scope.groupIds.length === 0)) return false;
    if (scope.scopeType === 'ALL_ORG') {
      const result = await this.pool.query(`SELECT 1 FROM iam.user_account WHERE organization_id=$1 AND id=$2 AND status='ACTIVE' LIMIT 1`, [principal.organizationId, userId]);
      return result.rowCount === 1;
    }
    const result = await this.pool.query(`SELECT 1 FROM iam.user_account u JOIN org.membership m ON m.organization_id=u.organization_id AND m.user_id=u.id WHERE u.organization_id=$1 AND u.id=$2 AND u.status='ACTIVE' AND m.business_group_id=ANY($3::uuid[]) AND m.status='ACTIVE' AND m.valid_from <= clock_timestamp() AND (m.valid_to IS NULL OR m.valid_to > clock_timestamp()) LIMIT 1`, [principal.organizationId, userId, scope.groupIds]);
    return result.rowCount === 1;
  }

  async canReadGroup(principal: AuthorizationPrincipal, groupId: string): Promise<boolean> {
    if (principal.status !== 'ACTIVE' || !principal.permissions.has('organization.tree.read')) return false;
    const scope = principal.scopes.get('ORGANIZATION');
    if (scope === undefined || scope.resourceType !== 'ORGANIZATION' || scope.scopeType === 'OWN' || (scope.scopeType === 'GROUP_SET' && !scope.groupIds.includes(groupId))) return false;
    const result = await this.pool.query(
      `SELECT 1 FROM org.business_group WHERE organization_id=$1 AND id=$2 AND status='ACTIVE' AND ($3::text='ALL_ORG' OR id=ANY($4::uuid[])) LIMIT 1`,
      [principal.organizationId, groupId, scope.scopeType, scope.groupIds],
    );
    return result.rowCount === 1;
  }
}

type PrincipalReference = { readonly visibility: 'VISIBLE' | 'REDACTED'; readonly id: string | null; readonly label: string | null };

async function replaySource(principal: AuthorizationPrincipal, source: TaskApi['source'], policy: TaskReferencePolicy): Promise<TaskApi['source']> {
  if (source === null || source.visibility === 'REDACTED') return source;
  if (await policy.canReadSource(principal, source.type, source.id)) return source;
  return { visibility: 'REDACTED', type: source.type, id: null, label: null, href: null };
}

async function replayUser<T extends PrincipalReference | null>(principal: AuthorizationPrincipal, reference: T, policy: TaskReferencePolicy): Promise<T> {
  if (reference === null || reference.visibility === 'REDACTED' || reference.id === null) return reference;
  if (await policy.canReadUser(principal, reference.id)) return reference;
  return { visibility: 'REDACTED', id: null, label: null } as T;
}

async function replayGroup<T extends PrincipalReference>(principal: AuthorizationPrincipal, reference: T, policy: TaskReferencePolicy): Promise<T> {
  if (reference.visibility === 'REDACTED' || reference.id === null) return reference;
  if (await policy.canReadGroup(principal, reference.id)) return reference;
  return { visibility: 'REDACTED', id: null, label: null } as T;
}

function assertTimeZone(timeZone: string): void {
  if (typeof timeZone !== 'string' || timeZone.length === 0) throw new DomainProblemError('VALIDATION_FAILED', 400);
  try {
    new Intl.DateTimeFormat('en-US', { timeZone }).format();
  } catch {
    throw new DomainProblemError('VALIDATION_FAILED', 400);
  }
}

async function currentTime(policy: TaskTimePolicy, organizationId: string): Promise<string> {
  const value = policy.nowForOrganization === undefined ? new Date().toISOString() : await policy.nowForOrganization(organizationId);
  if (typeof value !== 'string' || Number.isNaN(Date.parse(value))) throw new DomainProblemError('VALIDATION_FAILED', 400);
  return value;
}

async function lockTaskGraph(client: PoolClient, organizationId: string): Promise<void> {
  await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1::text, 0))', [`TASK_GRAPH:${organizationId}`]);
}

function taskSelect(includeCursorKeys = false): string {
  const cursorColumns = includeCursorKeys
    ? `,to_char(t.updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS cursor_updated_at_utc,CASE WHEN t.due_at IS NULL THEN NULL ELSE to_char(t.due_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') END AS cursor_due_at_utc`
    : '';
  return `SELECT t.*,g.name AS owner_group_label,au.display_name AS assignee_label,cu.display_name AS created_by_label,uu.display_name AS updated_by_label,(SELECT count(*)::int FROM operations.task_comment c WHERE c.organization_id=t.organization_id AND c.task_id=t.id) AS comments_count${cursorColumns} FROM operations.task t JOIN org.business_group g ON g.organization_id=t.organization_id AND g.id=t.owner_group_id LEFT JOIN iam.user_account au ON au.organization_id=t.organization_id AND au.id=t.assignee_user_id JOIN iam.user_account cu ON cu.organization_id=t.organization_id AND cu.id=t.created_by JOIN iam.user_account uu ON uu.organization_id=t.organization_id AND uu.id=t.updated_by`;
}

function toSnapshot(row: TaskRow): TaskSnapshot {
  return { id: row.id, organizationId: row.organization_id, origin: row.origin, taskType: row.task_type, sourceType: row.source_type, sourceId: row.source_id, ruleKey: row.rule_key, occurrenceKey: row.occurrence_key, title: row.title, description: row.description, status: row.status, priority: row.priority, progress: row.progress, completionMode: row.completion_mode, assigneeUserId: row.assignee_user_id, ownerGroupId: row.owner_group_id, dueAt: row.due_at?.toISOString() ?? null, timeZone: row.time_zone, version: Number(row.version), createdBy: row.created_by, createdAt: row.created_at.toISOString(), updatedAt: row.updated_at.toISOString() };
}

function visible(principal: AuthorizationPrincipal, row: Pick<TaskRow, 'organization_id' | 'assignee_user_id' | 'owner_group_id'>): boolean {
  if (row.organization_id !== principal.organizationId || principal.status !== 'ACTIVE') return false;
  const scope = principal.scopes.get('TASK');
  if (scope === undefined) return false;
  if (scope.scopeType === 'ALL_ORG') return true;
  if (scope.scopeType === 'OWN') return row.assignee_user_id === principal.userId;
  return scope.groupIds.includes(row.owner_group_id);
}

function capabilities(principal: AuthorizationPrincipal, snapshot: TaskSnapshot, blocking: boolean, dependentConsumed: boolean, editPolicy: TaskEditPolicy, visibleDependencyCount: number, totalDependencyCount: number): string[] {
  const result: string[] = [];
  const editable = editPolicy.editableFields(snapshot);
  if (principal.permissions.has('task.read')) result.push('task.readActivity');
  if (principal.permissions.has('task.comment')) result.push('task.comment');
  const fileScope = principal.scopes.get('FILE');
  const hasUsableFileScope = fileScope?.resourceType === 'FILE' && (fileScope.scopeType !== 'GROUP_SET' || fileScope.groupIds.length > 0);
  if (principal.permissions.has('task.comment') && principal.permissions.has('file.read') && hasUsableFileScope) result.push('task.detachCommentAttachment');
  if (snapshot.status !== 'COMPLETED' && snapshot.status !== 'CANCELLED') {
    if (principal.permissions.has('task.update') && editable.size > 0) result.push('task.update');
    if (principal.permissions.has('task.reassign')) result.push('task.reassign');
    if (principal.permissions.has('task.cancel')) result.push('task.cancel');
    if (snapshot.status === 'TODO' && principal.permissions.has('task.read') && principal.permissions.has('task.dependency')) {
      if (totalDependencyCount < 100) result.push('task.addDependency');
      if (visibleDependencyCount > 0) result.push('task.removeDependency');
    }
    if (!blocking && principal.permissions.has('task.start') && snapshot.status === 'TODO' && snapshot.completionMode === 'MANUAL_ACTION') result.push('task.start');
    if (!blocking && principal.permissions.has('task.complete') && snapshot.completionMode === 'MANUAL_ACTION' && (snapshot.status === 'TODO' || snapshot.status === 'IN_PROGRESS')) result.push('task.complete');
  } else if (!dependentConsumed && principal.permissions.has('task.reopen')) {
    result.push('task.reopen');
  }
  return result;
}

function transitions(principal: AuthorizationPrincipal, snapshot: TaskSnapshot, blocking: boolean, dependentConsumed: boolean, editPolicy: TaskEditPolicy): unknown[] {
  const result: unknown[] = [];
  const requirements = { reason: false, note: false, evidence: false };
  if (snapshot.status === 'TODO' && !blocking && snapshot.completionMode === 'MANUAL_ACTION' && principal.permissions.has('task.start')) result.push({ action: 'START', operationId: 'startTaskV2', targetStatus: 'IN_PROGRESS', requirements });
  if ((snapshot.status === 'TODO' || snapshot.status === 'IN_PROGRESS') && !blocking && snapshot.completionMode === 'MANUAL_ACTION' && principal.permissions.has('task.complete')) result.push({ action: 'COMPLETE', operationId: 'completeTaskV2', targetStatus: 'COMPLETED', requirements });
  if ((snapshot.status === 'TODO' || snapshot.status === 'IN_PROGRESS') && principal.permissions.has('task.cancel')) result.push({ action: 'CANCEL', operationId: 'cancelTaskV2', targetStatus: 'CANCELLED', requirements: { reason: true, note: false, evidence: false } });
  if ((snapshot.status === 'COMPLETED' || snapshot.status === 'CANCELLED') && !dependentConsumed && principal.permissions.has('task.reopen')) result.push({ action: 'REOPEN', operationId: 'reopenTaskV2', targetStatus: 'TODO', requirements: { reason: true, note: false, evidence: false } });
  // Keep the policy argument in this function so projections and commands use
  // the same source of truth for rule-specific editability.
  void editPolicy;
  return result;
}

function addArrayFilter(conditions: string[], values: unknown[], column: string, items: readonly string[] | undefined, type: 'text' | 'uuid' = 'text'): void {
  if (items === undefined || items.length === 0) return;
  values.push(items);
  conditions.push(`${column} = ANY($${values.length}::${type}[])`);
}

interface TaskCursor {
  readonly value: string | number | null;
  readonly id: string;
}

function normalizeTaskListQuery(query: TaskListQuery, size: number, sort: string): TaskListQuery {
  const array = <T extends string>(values: readonly T[] | undefined): readonly T[] | undefined => values === undefined ? undefined : [...new Set(values)].sort() as T[];
  return {
    size,
    sort,
    ...(array(query.origins) === undefined ? {} : { origins: array(query.origins) }),
    ...(array(query.statuses) === undefined ? {} : { statuses: array(query.statuses) }),
    ...(array(query.priorities) === undefined ? {} : { priorities: array(query.priorities) }),
    ...(array(query.taskTypes) === undefined ? {} : { taskTypes: array(query.taskTypes) }),
    ...(query.assigneeId === undefined ? {} : { assigneeId: query.assigneeId }),
    ...(array(query.groupIds) === undefined ? {} : { groupIds: array(query.groupIds) }),
    ...(array(query.sourceTypes) === undefined ? {} : { sourceTypes: array(query.sourceTypes) }),
    ...(query.sourceId === undefined ? {} : { sourceId: query.sourceId }),
    ...(array(query.dueBuckets) === undefined ? {} : { dueBuckets: array(query.dueBuckets) }),
  } as TaskListQuery;
}

function cursorBinding(query: TaskListQuery, principal: AuthorizationPrincipal, timeZone: string, asOf: string): Record<string, unknown> {
  return { operation: 'listTasksV2', resource: 'TASKS', organization: principal.organizationId, actor: principal.userId, authzVersion: principal.authzVersion, scope: normalizedScopes(principal), timeZone, asOf, query };
}

function activityCursorBinding(principal: AuthorizationPrincipal, taskId: string, sort: string, pageSize: number): Record<string, unknown> {
  return { operation: 'listTaskActivityV2', resource: 'TASK_ACTIVITY', organization: principal.organizationId, actor: principal.userId, taskId, authzVersion: principal.authzVersion, scope: normalizedScopes(principal), sort, pageSize };
}

function taskCommentCursorBinding(principal: AuthorizationPrincipal, taskId: string, sort: string, pageSize: number): Record<string, unknown> {
  const scopeFingerprint = createHash('sha256').update(JSON.stringify(normalizedScopes(principal))).digest('hex');
  return { version: 2, operation: 'listTaskCommentsV2', resource: 'TASKS', organization: principal.organizationId, actor: principal.userId, taskId, scopeFingerprint, authzVersion: principal.authzVersion, sort, filters: {}, pageSize };
}

function normalizedScopes(principal: AuthorizationPrincipal): readonly unknown[] {
  return [...principal.scopes.entries()].sort(([left], [right]) => left.localeCompare(right)).map(([key, value]) => [key, value.resourceType, value.scopeType, [...value.groupIds].sort()]);
}

export function encodeTaskCursor(sort: string, binding: Record<string, unknown>, value: string | number | null, id: string): string {
  const payload = JSON.stringify({ version: 2, sort, bindingHash: createHash('sha256').update(JSON.stringify(binding)).digest('hex'), ...(typeof binding.asOf === 'string' ? { asOf: binding.asOf } : {}), value, id });
  const encoded = Buffer.from(payload, 'utf8').toString('base64url');
  const signature = createHmac('sha256', cursorSecret()).update(encoded).digest('base64url');
  return `v2.${encoded}.${signature}`;
}

export function decodeTaskCursor(cursor: string, sort: string, binding: Record<string, unknown>): TaskCursor {
  const match = /^v2\.([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)$/.exec(cursor);
  if (match === null) throw new DomainProblemError('VALIDATION_FAILED', 400);
  const encoded = match[1]!;
  if (createHmac('sha256', cursorSecret()).update(encoded).digest('base64url') !== match[2]) throw new DomainProblemError('VALIDATION_FAILED', 400);
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as Partial<TaskCursor> & { sort?: unknown; bindingHash?: unknown; version?: unknown };
    if (parsed.version !== 2 || parsed.sort !== sort || parsed.bindingHash !== createHash('sha256').update(JSON.stringify(binding)).digest('hex') || typeof parsed.id !== 'string' || !(typeof parsed.value === 'string' || typeof parsed.value === 'number' || parsed.value === null)) throw new Error('invalid');
    return { value: parsed.value, id: parsed.id };
  } catch {
    throw new DomainProblemError('VALIDATION_FAILED', 400);
  }
}

function decodeTaskCursorAsOf(cursor: string): string {
  const match = /^v2\.([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)$/.exec(cursor);
  if (match === null) throw new DomainProblemError('VALIDATION_FAILED', 400);
  const encoded = match[1]!;
  if (createHmac('sha256', cursorSecret()).update(encoded).digest('base64url') !== match[2]) throw new DomainProblemError('VALIDATION_FAILED', 400);
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as { version?: unknown; asOf?: unknown };
    if (parsed.version !== 2 || typeof parsed.asOf !== 'string' || Number.isNaN(Date.parse(parsed.asOf))) throw new Error('invalid');
    return parsed.asOf;
  } catch {
    throw new DomainProblemError('VALIDATION_FAILED', 400);
  }
}

function cursorSecret(): string {
  return process.env.V2_CURSOR_SECRET ?? 'local-v2-cursor-secret';
}

function cursorValue(row: TaskKeysetRow, sort: string): string | number | null {
  if (sort.includes('dueAt')) {
    if (row.due_at === null) {
      if (row.cursor_due_at_utc !== null) throw new Error('Expected a null cursor_due_at_utc for a task without due_at.');
      return null;
    }
    return requireUtcMicrosecondCursor(row.cursor_due_at_utc, 'cursor_due_at_utc');
  }
  if (sort.includes('priority')) return ({ LOW: 1, MEDIUM: 2, HIGH: 3, URGENT: 4 } as Record<string, number>)[row.priority] ?? null;
  return requireUtcMicrosecondCursor(row.cursor_updated_at_utc, 'cursor_updated_at_utc');
}

function requireUtcMicrosecondCursor(value: unknown, field: string): string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/.test(value)) {
    throw new Error(`Invalid ${field} returned for a keyset cursor.`);
  }
  return value;
}

function appendKeysetCondition(conditions: string[], values: unknown[], sort: string, cursor: TaskCursor): void {
  const descending = sort.startsWith('-');
  const operator = descending ? '<' : '>';
  const idOperator = descending ? '<' : '>';
  if (sort.includes('dueAt')) {
    if (cursor.value !== null) values.push(cursor.value);
    values.push(cursor.id);
    const idParam = `$${values.length}`;
    if (cursor.value === null) { conditions.push(`t.due_at IS NULL AND t.id ${idOperator} ${idParam}::uuid`); return; }
    const valueParam = '$' + (values.length - 1);
    conditions.push(`(t.due_at ${operator} ${valueParam}::timestamptz OR (t.due_at = ${valueParam}::timestamptz AND t.id ${idOperator} ${idParam}::uuid) OR t.due_at IS NULL)`);
    return;
  }
  if (sort.includes('priority')) {
    values.push(cursor.value, cursor.id);
    const rank = `(CASE t.priority WHEN 'LOW' THEN 1 WHEN 'MEDIUM' THEN 2 WHEN 'HIGH' THEN 3 WHEN 'URGENT' THEN 4 END)`;
    conditions.push(`(${rank} ${operator} $${values.length - 1}::integer OR (${rank} = $${values.length - 1}::integer AND t.id ${idOperator} $${values.length}::uuid))`);
    return;
  }
  values.push(cursor.value, cursor.id);
  conditions.push(`(t.updated_at ${operator} $${values.length - 1}::timestamptz OR (t.updated_at = $${values.length - 1}::timestamptz AND t.id ${idOperator} $${values.length}::uuid))`);
}

function appendActivityCursorCondition(conditions: string[], values: unknown[], sort: string, cursor: TaskCursor): void {
  if (typeof cursor.value !== 'string') throw new DomainProblemError('VALIDATION_FAILED', 400);
  const descending = sort.startsWith('-');
  const operator = descending ? '<' : '>';
  values.push(cursor.value, cursor.id);
  conditions.push(`(a.occurred_at ${operator} $${values.length - 1}::timestamptz OR (a.occurred_at = $${values.length - 1}::timestamptz AND a.id ${operator} $${values.length}::uuid))`);
}

async function appendActivity(client: PoolClient, principal: AuthorizationPrincipal, taskId: string, action: string, reason: string | null, note: string | null, requestId: string): Promise<void> {
  await client.query(`INSERT INTO operations.task_activity (id,organization_id,task_id,action,actor_user_id,reason,note,request_id) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`, [randomUUID(), principal.organizationId, taskId, action, principal.userId, reason, note, requestId]);
}

async function appendAudit(client: PoolClient, principal: AuthorizationPrincipal, action: string, taskId: string, requestId: string, afterSummary: Record<string, unknown>): Promise<void> {
  await client.query(`INSERT INTO audit.audit_event (id,organization_id,actor_user_id,action,resource_type,resource_id,outcome,request_id,after_summary) VALUES ($1,$2,$3,$4,'TASK',$5,'SUCCEEDED',$6,$7::jsonb)`, [randomUUID(), principal.organizationId, principal.userId, action, taskId, requestId, JSON.stringify(afterSummary)]);
}

async function appendOutbox(client: PoolClient, organizationId: string, taskId: string, eventType: string, payload: Record<string, unknown>): Promise<void> {
  await client.query(`INSERT INTO integration.outbox_event (id,organization_id,aggregate_type,aggregate_id,event_type,payload) VALUES ($1,$2,'TASK',$3,$4,$5::jsonb)`, [randomUUID(), organizationId, taskId, eventType, JSON.stringify(payload)]);
}

function taskStateConflict(taskId: string, currentState: string, reasonCode: string): DomainProblemError {
  return new DomainProblemError('STATE_CONFLICT', 409, { kind: 'STATE_CONFLICT', resourceType: 'TASK', resourceId: taskId, reasonCode, currentState, resourceHref: `/api/v2/tasks/${taskId}` });
}

function taskNotFound(taskId: string): DomainProblemError {
  return new DomainProblemError('RESOURCE_NOT_FOUND', 404, { resourceType: 'TASK', resourceId: taskId, resourceHref: `/api/v2/tasks/${taskId}` });
}

function taskValidationError(taskId: string, field: string, code: string): DomainProblemError {
  return new DomainProblemError('VALIDATION_FAILED', 400, {
    violations: [{ field, code, message: 'The request is invalid.' }],
    resourceType: 'TASK',
    resourceId: taskId,
    resourceHref: `/api/v2/tasks/${taskId}`,
  });
}

function dependencyWriteError(error: unknown, taskId: string, currentState: string): unknown {
  if (typeof error !== 'object' || error === null || !('code' in error)) return error;
  const code = (error as { code?: unknown }).code;
  if (code === '23505') return taskStateConflict(taskId, currentState, 'DEPENDENCY_ALREADY_EXISTS');
  if (code === '23514') return taskStateConflict(taskId, currentState, 'DEPENDENCY_CYCLE');
  return error;
}
