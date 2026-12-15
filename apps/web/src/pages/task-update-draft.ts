import type { TaskV2 } from '../core/task-read-api';
import type { TaskUpdateRequest } from '../core/task-update-api';

export type TaskUpdateDraft = {
  title: string;
  description: string;
  priority: NonNullable<TaskUpdateRequest['priority']> | '';
  dueAt: string;
  progress: string;
};

export function taskUpdatePatchFor(
  currentTask: TaskV2 | null,
  edited: ReadonlySet<keyof TaskUpdateRequest>,
  draft: TaskUpdateDraft,
): TaskUpdateRequest | undefined {
  if (currentTask === null) return undefined;
  const editable = new Set(updateFieldsFor(currentTask));
  const patch: Partial<TaskUpdateRequest> = {};

  if (editable.has('title') && edited.has('title')) {
    const title = draft.title.trim();
    if (title.length === 0 || title.length > 256) return undefined;
    if (title !== currentTask.title) patch.title = title;
  }
  if (editable.has('description') && edited.has('description')) {
    const description = draft.description.trim();
    if (description.length > 4096) return undefined;
    const nextDescription = description.length === 0 ? null : description;
    if (nextDescription !== currentTask.description) patch.description = nextDescription;
  }
  if (editable.has('priority') && edited.has('priority')) {
    const priority = draft.priority;
    if (priority !== 'LOW' && priority !== 'MEDIUM' && priority !== 'HIGH' && priority !== 'URGENT') return undefined;
    if (priority !== currentTask.priority) patch.priority = priority;
  }
  if (editable.has('dueAt') && edited.has('dueAt')) {
    const dueAt = draft.dueAt.trim().length === 0 ? null : parseLocalDateTime(draft.dueAt);
    if (dueAt === undefined) return undefined;
    if (!sameOptionalInstant(dueAt, currentTask.dueAt)) patch.dueAt = dueAt;
  }
  if (editable.has('progress') && edited.has('progress')) {
    if (!/^(0|[1-9]\d?)$/.test(draft.progress)) return undefined;
    const progress = Number(draft.progress);
    if (!Number.isInteger(progress) || progress < 0 || progress > 99) return undefined;
    if (progress !== currentTask.progress) patch.progress = progress;
  }
  return Object.keys(patch).length === 0 ? undefined : patch as TaskUpdateRequest;
}

export function updateFieldsFor(currentTask: TaskV2): (keyof TaskUpdateRequest)[] {
  const readonlyFields = new Set(currentTask.readonlyFields);
  return (['title', 'description', 'priority', 'dueAt', 'progress'] as const)
    .filter((field) => !readonlyFields.has(field));
}

function formatLocalDateTime(value: string | null | undefined): string {
  if (value === null || value === undefined) return '';
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '';
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

function parseLocalDateTime(value: string): string | undefined {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return undefined;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toISOString() : undefined;
}

function sameOptionalInstant(left: string | null, right: string | null | undefined): boolean {
  if (left === null || right === null || right === undefined) return left === (right ?? null);
  return Date.parse(left) === Date.parse(right);
}

export function taskUpdateDraftFromTask(currentTask: TaskV2): TaskUpdateDraft {
  return {
    title: currentTask.title,
    description: currentTask.description ?? '',
    priority: currentTask.priority,
    dueAt: formatLocalDateTime(currentTask.dueAt),
    progress: String(currentTask.progress),
  };
}

function normalizeTaskDescriptionDraft(value: string): string {
  return value.replace(/\r\n?/g, '\n');
}

export function isUpdateDraftFieldChanged(
  field: keyof TaskUpdateRequest,
  value: string,
  baseline: TaskUpdateDraft,
): boolean {
  switch (field) {
    case 'title': return value.trim() !== baseline.title.trim();
    case 'description': return normalizeTaskDescriptionDraft(value) !== normalizeTaskDescriptionDraft(baseline.description);
    case 'priority': return value !== baseline.priority;
    case 'dueAt': return value !== baseline.dueAt;
    case 'progress': return value !== baseline.progress;
  }
}
