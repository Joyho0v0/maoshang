import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(new URL('../..', import.meta.url).pathname);

describe('Documents/Operations integrity migration', () => {
  it('protects task progress/status, dependency uniqueness and concurrent cycle checks in the database', async () => {
    const sql = [
      await readFile(resolve(root, 'packages/database/migrations/017_documents_operations_expand.sql'), 'utf8'),
      await readFile(resolve(root, 'packages/database/migrations/018_documents_operations_integrity.sql'), 'utf8'),
    ].join('\n');
    expect(sql).toMatch(/task_progress_status/i);
    expect(sql).toMatch(/UNIQUE\s*\(task_id, depends_on_task_id\)/i);
    expect(sql).toMatch(/WITH RECURSIVE/i);
    expect(sql).toMatch(/pg_advisory_xact_lock/i);
    expect(sql).toMatch(/TASK_GRAPH:/i);
    expect(sql).toMatch(/NEW\.organization_id/i);
    expect(sql).not.toMatch(/unnest\(ARRAY\[NEW\.task_id/i);
    expect(sql).toMatch(/search_path/i);
    expect(sql).toMatch(/CREATE TRIGGER/i);
    const liveSuite = await readFile(resolve(root, 'tests/integration/tasks-migrations-live-postgres.test.ts'), 'utf8');
    expect(liveSuite).toMatch(/concurrentEdges/);
    expect(liveSuite).toMatch(/Promise\.all\(work\)/);
    expect(liveSuite).toMatch(/hashtextextended\('TASK_GRAPH:/);
  });

  it('provides a pre-data-only integrity down script', async () => {
    const sql = await readFile(resolve(root, 'packages/database/migrations/018_documents_operations_integrity.down.sql'), 'utf8');
    expect(sql).toMatch(/DROP TRIGGER/i);
    expect(sql).toMatch(/DROP FUNCTION/i);
  });
});
