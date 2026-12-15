import { describe, expect, it } from 'vitest';
import { Task, TaskDomainError } from '../../../apps/api/src/modules/operations/tasks/domain/task.js';

const base = {
  id: '00000000-0000-4000-8000-000000000001',
  organizationId: '00000000-0000-4000-8000-000000000002',
  taskType: 'MANUAL_ACTION',
  title: 'Prepare handoff',
  description: null,
  priority: 'MEDIUM' as const,
  ownerGroupId: '00000000-0000-4000-8000-000000000003',
  assigneeUserId: null,
  dueAt: null,
  timeZone: 'Asia/Shanghai',
  createdBy: '00000000-0000-4000-8000-000000000004',
  now: '2026-11-23T08:00:00.000Z',
};

describe('Task domain invariants', () => {
  it('keeps TODO/0, IN_PROGRESS/1..99 and COMPLETED/100 transitions', () => {
    const task = Task.createManual(base);

    expect(task.snapshot()).toMatchObject({ status: 'TODO', progress: 0, completionMode: 'MANUAL_ACTION' });
    task.start();
    expect(task.snapshot()).toMatchObject({ status: 'IN_PROGRESS', progress: 1 });
    task.update({ progress: 42 });
    expect(task.snapshot().progress).toBe(42);
    task.complete();
    expect(task.snapshot()).toMatchObject({ status: 'COMPLETED', progress: 100 });
  });

  it('cancels below 100 and reopens to TODO/0', () => {
    const task = Task.createManual(base);
    task.start();
    task.update({ progress: 80 });
    task.cancel();
    expect(task.snapshot()).toMatchObject({ status: 'CANCELLED', progress: 80 });
    task.reopen();
    expect(task.snapshot()).toMatchObject({ status: 'TODO', progress: 0 });
  });

  it('rejects source-event completion and readonly field updates', () => {
    const task = Task.from({
      ...base,
      sourceType: null,
      sourceId: null,
      ruleKey: null,
      occurrenceKey: null,
      origin: 'SYSTEM',
      completionMode: 'SOURCE_EVENT',
      status: 'IN_PROGRESS',
      progress: 20,
      version: 3,
      createdAt: base.now,
      updatedAt: base.now,
    });

    expect(() => task.complete()).toThrowError(new TaskDomainError('SOURCE_EVENT_COMPLETION_REQUIRED'));
    expect(() => task.update({ taskType: 'other' } as never)).toThrowError(new TaskDomainError('READONLY_FIELD'));
  });

  it('enforces the SYSTEM editable policy for title, description, dueAt and priority', () => {
    const task = Task.from({
      ...base,
      origin: 'SYSTEM',
      sourceType: 'ORDER',
      sourceId: '00000000-0000-4000-8000-000000000010',
      ruleKey: 'order.follow_up',
      occurrenceKey: '2026-11-23',
      completionMode: 'SOURCE_EVENT',
      status: 'TODO',
      progress: 0,
      version: 1,
      createdAt: base.now,
      updatedAt: base.now,
    });

    for (const patch of [{ title: 'Changed' }, { description: 'Changed' }, { dueAt: base.now }, { priority: 'URGENT' as const }]) {
      expect(() => task.update(patch)).toThrowError(new TaskDomainError('READONLY_FIELD'));
    }
  });

  it('does not expose update or reassign mutation semantics for terminal tasks', () => {
    const task = Task.from({
      ...base,
      origin: 'MANUAL', sourceType: null, sourceId: null, ruleKey: null, occurrenceKey: null,
      completionMode: 'MANUAL_ACTION', status: 'COMPLETED', progress: 100, version: 2,
      createdAt: base.now, updatedAt: base.now,
    });
    expect(() => task.update({ title: 'late edit' })).toThrowError(new TaskDomainError('INVALID_STATE', { currentState: 'COMPLETED' }));
  });
});
