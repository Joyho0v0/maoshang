import { expect, it } from 'vitest';
import { taskDetailFixture } from '../core/task-read-fixtures';
import { taskUpdateDraftFromTask, taskUpdatePatchFor } from './task-update-draft';

const task = { ...taskDetailFixture, readonlyFields: [] };
const draft = taskUpdateDraftFromTask(task);

it('submits only editable fields deliberately changed from the latest task', () => {
  const changes = { ...draft, title: '  Revised  ', description: 'ignored', progress: '73' };
  expect(taskUpdatePatchFor({ ...task, readonlyFields: ['progress'] }, new Set(['title', 'progress']), changes))
    .toEqual({ title: 'Revised' });
  expect(taskUpdatePatchFor(task, new Set(['description']), { ...draft, description: '  ' }))
    .toEqual({ description: null });
  expect(taskUpdatePatchFor(task, new Set(['dueAt']), draft)).toBeUndefined();
});

it('rejects an invalid progress change without submitting a partial edit', () => {
  expect(taskUpdatePatchFor(task, new Set(['title', 'progress']), { ...draft, title: 'New', progress: '100' }))
    .toBeUndefined();
});
