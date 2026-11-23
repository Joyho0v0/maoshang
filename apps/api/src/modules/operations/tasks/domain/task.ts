export type TaskOrigin = 'MANUAL' | 'SYSTEM';
export type TaskStatus = 'TODO' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
export type TaskPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
export type TaskCompletionMode = 'MANUAL_ACTION' | 'SOURCE_EVENT';

export type TaskEditableField = 'title' | 'description' | 'priority' | 'dueAt' | 'progress';

export interface TaskEditPolicy {
  editableFields(snapshot: TaskSnapshot): ReadonlySet<TaskEditableField>;
}

export type TaskMutationErrorCode =
  | 'INVALID_PROGRESS'
  | 'INVALID_STATE'
  | 'READONLY_FIELD'
  | 'SOURCE_EVENT_COMPLETION_REQUIRED'
  | 'DEPENDENCY_BLOCKED'
  | 'DEPENDENT_CONSUMED';

export class TaskDomainError extends Error {
  constructor(readonly code: TaskMutationErrorCode, readonly details: Readonly<Record<string, unknown>> = {}) {
    super(code);
    this.name = 'TaskDomainError';
  }
}

export interface TaskSnapshot {
  readonly id: string;
  readonly organizationId: string;
  readonly origin: TaskOrigin;
  readonly taskType: string;
  readonly sourceType: string | null;
  readonly sourceId: string | null;
  readonly ruleKey: string | null;
  readonly occurrenceKey: string | null;
  readonly title: string;
  readonly description: string | null;
  readonly status: TaskStatus;
  readonly priority: TaskPriority;
  readonly progress: number;
  readonly completionMode: TaskCompletionMode;
  readonly assigneeUserId: string | null;
  readonly ownerGroupId: string;
  readonly dueAt: string | null;
  readonly timeZone: string;
  readonly version: number;
  readonly createdBy: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface ManualTaskInput {
  readonly id: string;
  readonly organizationId: string;
  readonly taskType: string;
  readonly title: string;
  readonly description?: string | null;
  readonly priority: TaskPriority;
  readonly ownerGroupId: string;
  readonly assigneeUserId?: string | null;
  readonly dueAt?: string | null;
  readonly timeZone: string;
  readonly createdBy: string;
  readonly now: string;
}

export interface TaskUpdatePatch {
  readonly title?: string;
  readonly description?: string | null;
  readonly priority?: TaskPriority;
  readonly dueAt?: string | null;
  readonly progress?: number;
  readonly [key: string]: unknown;
}

const MANUAL_EDITABLE_FIELDS: ReadonlySet<TaskEditableField> = new Set(['title', 'description', 'priority', 'dueAt', 'progress']);

/**
 * The local profile has no enabled SYSTEM rule manifest.  A system task is
 * therefore immutable by default; a future rule owner must inject an explicit
 * policy rather than making SYSTEM fields writable as a side effect.
 */
export const DEFAULT_TASK_EDIT_POLICY: TaskEditPolicy = Object.freeze({
  editableFields: (snapshot: TaskSnapshot): ReadonlySet<TaskEditableField> => snapshot.origin === 'MANUAL' ? MANUAL_EDITABLE_FIELDS : new Set<TaskEditableField>(),
});

const READONLY_FIELDS: readonly string[] = ['title', 'description', 'taskType', 'source', 'ownerGroup', 'dueAt', 'priority', 'assignee', 'dependencies', 'progress'];

export class Task {
  private constructor(private state: TaskSnapshot) {
    assertProgress(state.status, state.progress);
  }

  static createManual(input: ManualTaskInput): Task {
    const now = input.now;
    return new Task({
      id: input.id,
      organizationId: input.organizationId,
      origin: 'MANUAL',
      taskType: input.taskType,
      sourceType: null,
      sourceId: null,
      ruleKey: null,
      occurrenceKey: null,
      title: input.title,
      description: input.description ?? null,
      status: 'TODO',
      priority: input.priority,
      progress: 0,
      completionMode: 'MANUAL_ACTION',
      assigneeUserId: input.assigneeUserId ?? null,
      ownerGroupId: input.ownerGroupId,
      dueAt: input.dueAt ?? null,
      timeZone: input.timeZone,
      version: 1,
      createdBy: input.createdBy,
      createdAt: now,
      updatedAt: now,
    });
  }

  static from(snapshot: TaskSnapshot): Task {
    return new Task({ ...snapshot });
  }

  snapshot(): TaskSnapshot {
    return { ...this.state };
  }

  start(hasBlockingDependency = false): TaskSnapshot {
    if (hasBlockingDependency) throw new TaskDomainError('DEPENDENCY_BLOCKED');
    if (this.state.completionMode === 'SOURCE_EVENT') throw new TaskDomainError('SOURCE_EVENT_COMPLETION_REQUIRED');
    if (this.state.status !== 'TODO') throw new TaskDomainError('INVALID_STATE', { currentState: this.state.status });
    this.replace({ status: 'IN_PROGRESS', progress: 1 });
    return this.snapshot();
  }

  complete(hasBlockingDependency = false): TaskSnapshot {
    if (this.state.completionMode === 'SOURCE_EVENT') throw new TaskDomainError('SOURCE_EVENT_COMPLETION_REQUIRED');
    if (hasBlockingDependency) throw new TaskDomainError('DEPENDENCY_BLOCKED');
    if (this.state.status !== 'TODO' && this.state.status !== 'IN_PROGRESS') throw new TaskDomainError('INVALID_STATE', { currentState: this.state.status });
    this.replace({ status: 'COMPLETED', progress: 100 });
    return this.snapshot();
  }

  completeFromSourceEvent(): TaskSnapshot {
    if (this.state.completionMode !== 'SOURCE_EVENT' || this.state.origin !== 'SYSTEM') throw new TaskDomainError('SOURCE_EVENT_COMPLETION_REQUIRED');
    if (this.state.status !== 'TODO' && this.state.status !== 'IN_PROGRESS') throw new TaskDomainError('INVALID_STATE', { currentState: this.state.status });
    this.replace({ status: 'COMPLETED', progress: 100 });
    return this.snapshot();
  }

  cancel(): TaskSnapshot {
    if (this.state.status !== 'TODO' && this.state.status !== 'IN_PROGRESS') throw new TaskDomainError('INVALID_STATE', { currentState: this.state.status });
    const progress = this.state.progress >= 100 ? 99 : this.state.progress;
    this.replace({ status: 'CANCELLED', progress });
    return this.snapshot();
  }

  reopen(dependentConsumed = false): TaskSnapshot {
    if (dependentConsumed) throw new TaskDomainError('DEPENDENT_CONSUMED', { currentState: this.state.status });
    if (this.state.status !== 'COMPLETED' && this.state.status !== 'CANCELLED') throw new TaskDomainError('INVALID_STATE', { currentState: this.state.status });
    this.replace({ status: 'TODO', progress: 0 });
    return this.snapshot();
  }

  update(patch: TaskUpdatePatch, policy: TaskEditPolicy = DEFAULT_TASK_EDIT_POLICY): TaskSnapshot {
    if (this.state.status === 'COMPLETED' || this.state.status === 'CANCELLED') throw new TaskDomainError('INVALID_STATE', { currentState: this.state.status });
    const editableFields = policy.editableFields(this.state);
    for (const key of Object.keys(patch)) {
      if (!editableFields.has(key as TaskEditableField)) throw new TaskDomainError('READONLY_FIELD');
    }
    const next = { ...this.state, ...patch } as TaskSnapshot;
    assertProgress(next.status, next.progress);
    this.replace({
      ...(patch.title === undefined ? {} : { title: patch.title }),
      ...(patch.description === undefined ? {} : { description: patch.description }),
      ...(patch.priority === undefined ? {} : { priority: patch.priority }),
      ...(patch.dueAt === undefined ? {} : { dueAt: patch.dueAt }),
      ...(patch.progress === undefined ? {} : { progress: patch.progress }),
    });
    return this.snapshot();
  }

  private replace(patch: Partial<TaskSnapshot>): void {
    this.state = {
      ...this.state,
      ...patch,
      version: this.state.version + 1,
      updatedAt: new Date().toISOString(),
    };
  }
}

export function taskReadonlyFields(snapshot: TaskSnapshot, policy: TaskEditPolicy = DEFAULT_TASK_EDIT_POLICY): readonly string[] {
  if (snapshot.status === 'COMPLETED' || snapshot.status === 'CANCELLED') return READONLY_FIELDS;
  const editable = policy.editableFields(snapshot);
  return READONLY_FIELDS.filter((field) => !editable.has(field as TaskEditableField));
}

function assertProgress(status: TaskStatus, progress: number): void {
  if (!Number.isInteger(progress) || progress < 0 || progress > 100) throw new TaskDomainError('INVALID_PROGRESS');
  if (status === 'TODO' && progress !== 0) throw new TaskDomainError('INVALID_PROGRESS');
  if (status === 'IN_PROGRESS' && (progress < 1 || progress > 99)) throw new TaskDomainError('INVALID_PROGRESS');
  if (status === 'COMPLETED' && progress !== 100) throw new TaskDomainError('INVALID_PROGRESS');
  if (status === 'CANCELLED' && progress >= 100) throw new TaskDomainError('INVALID_PROGRESS');
}
