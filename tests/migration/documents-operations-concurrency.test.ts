import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import pg from 'pg';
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
    expect(liveSuite).toMatch(/new TasksService\(new PostgresTasksStore/);
    expect(liveSuite).toMatch(/service\.addDependency/);
    expect(liveSuite).toMatch(/service\.transitionTask/);
    expect(liveSuite).not.toMatch(/INSERT INTO operations\.task_dependency/);
    expect(liveSuite).not.toMatch(/hashtextextended\('TASK_GRAPH:/);
  });

  it('provides a pre-data-only integrity down script', async () => {
    const sql = await readFile(resolve(root, 'packages/database/migrations/018_documents_operations_integrity.down.sql'), 'utf8');
    expect(sql).toMatch(/DROP TRIGGER/i);
    expect(sql).toMatch(/DROP FUNCTION/i);
  });

  it.skipIf(process.env.DATABASE_URL === undefined)('reads the installed catalog and trigger definitions instead of treating SQL text as concurrency evidence', async () => {
    const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
    await client.connect();
    try {
      const triggers = await client.query<{ trigger_name: string; event_object_table: string }>(`SELECT trigger_name,event_object_table FROM information_schema.triggers WHERE event_object_schema='operations' AND trigger_name IN ('task_dependency_cycle_guard','task_progress_status_guard','task_activity_immutable')`);
      expect(triggers.rows.map((row) => row.trigger_name)).toEqual(expect.arrayContaining(['task_dependency_cycle_guard', 'task_progress_status_guard', 'task_activity_immutable']));
      const indexes = await client.query<{ indexname: string }>(`SELECT indexname FROM pg_indexes WHERE schemaname='operations' AND tablename='task_dependency'`);
      expect(indexes.rows.map((row) => row.indexname)).toEqual(expect.arrayContaining(['task_dependency_task_idx', 'task_dependency_target_idx']));
      const functions = await client.query<{ proname: string; proconfig: string[] | null }>(`SELECT p.proname,p.proconfig FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='operations' AND p.proname='prevent_task_dependency_cycle'`);
      expect(functions.rows[0]?.proconfig?.join(',')).toContain('search_path=operations, pg_catalog');
    } finally {
      await client.end();
    }
  });
});
