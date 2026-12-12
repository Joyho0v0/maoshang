import { createHmac } from 'node:crypto';
import { decodeTaskCursor, encodeTaskCursor } from '../../../apps/api/src/modules/operations/tasks/infrastructure/postgres-tasks.store.js';

describe('Tasks v2 cursors', () => {
  it('uses the v2 cursor secret to sign the opaque payload', () => {
    const binding = { operation: 'listTasksV2', resource: 'TASKS', pageSize: 20 };
    const id = '2f6a6a3d-90e4-4ff8-b0f3-8a8225e7f019';
    const cursor = encodeTaskCursor('dueAt,id', binding, '2026-11-23T00:00:00.000Z', id);
    const [, payload, signature] = cursor.split('.');

    expect(signature).toBe(createHmac('sha256', process.env.V2_CURSOR_SECRET ?? 'local-v2-cursor-secret').update(payload ?? '').digest('base64url'));
    expect(decodeTaskCursor(cursor, 'dueAt,id', binding)).toEqual({ value: '2026-11-23T00:00:00.000Z', id });
  });
});
