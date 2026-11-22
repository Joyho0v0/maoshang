import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(new URL('../..', import.meta.url).pathname);
const migrations = resolve(root, 'packages/database/migrations');

async function migration(name: string): Promise<string> {
  return readFile(resolve(migrations, name), 'utf8');
}

describe('Documents/Operations expansion migrations', () => {
  it('defines the task aggregate, append-only facts, dependencies and local permission catalog', async () => {
    const sql = await migration('017_documents_operations_expand.sql');
    expect(sql).toMatch(/CREATE SCHEMA IF NOT EXISTS operations/i);
    expect(sql).toMatch(/CREATE TABLE IF NOT EXISTS operations\.task\b/i);
    expect(sql).toMatch(/CREATE TABLE IF NOT EXISTS operations\.task_dependency\b/i);
    expect(sql).toMatch(/CREATE TABLE IF NOT EXISTS operations\.task_activity\b/i);
    expect(sql).toMatch(/CREATE TABLE IF NOT EXISTS operations\.task_comment\b/i);
    expect(sql).toMatch(/task\.create/);
    expect(sql).toMatch(/task\.read/);
    expect(sql).toMatch(/delivery\.progress/);
    expect(sql).toMatch(/delivery\.evidence/);
    expect(sql).toMatch(/task\.start/);
    expect(sql).toMatch(/task\.dependency/);
    expect(sql).toMatch(/organization\.tree\.read/);
    expect(sql).toMatch(/user\.list/);
    expect(sql).toMatch(/access\.grantable\.read/);
    expect(sql).toMatch(/DELIVERY/);
  });

  it('declares the complete accepted Documents/Delivery/Operations catalog with ownership indexes', async () => {
    const sql = await migration('017_documents_operations_expand.sql');
    for (const table of [
      'documents.document', 'documents.document_version', 'documents.document_line', 'documents.document_relation',
      'documents.document_review', 'documents.document_transition', 'documents.template_definition', 'documents.number_series',
      'documents.render_attempt', 'documents.issue_attempt', 'operations.delivery', 'operations.delivery_milestone',
      'operations.delivery_exception', 'operations.delivery_event', 'operations.reminder_rule', 'operations.scheduled_job',
    ]) expect(sql).toMatch(new RegExp(`CREATE TABLE IF NOT EXISTS ${table.replace('.', '\\.')}`));
    for (const index of [
      'document_number_uq', 'document_order_updated_idx', 'document_version_render_pending_idx', 'document_relation_from_idx',
      'document_relation_to_idx', 'render_attempt_pending_idx', 'issue_attempt_pending_idx', 'delivery_status_idx',
      'delivery_milestone_pending_idx', 'delivery_exception_open_severity_idx', 'delivery_event_source_unique_idx',
      'task_overdue_idx', 'reminder_rule_active_uq', 'scheduled_job_ready_idx', 'scheduled_job_lease_idx',
    ]) expect(sql).toContain(index);
    expect(sql).toMatch(/FOREIGN KEY \(organization_id, file_id\) REFERENCES files\.file_object/);
    expect(sql).toMatch(/CREATE TEMP TABLE joyho40_super_admin_scope_backfill/);
    expect(sql).toMatch(/authz_version = user_account\.authz_version/);
    expect(sql).toMatch(/session_epoch = user_account\.session_epoch/);
    expect(sql).not.toMatch(/CREATE TABLE IF NOT EXISTS .*file_link/i);
  });

  it('keeps the SQL smoke guard separate from the executable isolated-PostgreSQL rehearsal suite', async () => {
    const up = await migration('017_documents_operations_expand.sql');
    const integrity = await migration('018_documents_operations_integrity.sql');
    const down = await migration('017_documents_operations_expand.down.sql');
    const integrityDown = await migration('018_documents_operations_integrity.down.sql');
    const liveSuite = await readFile(resolve(root, 'tests/integration/tasks-migrations-live-postgres.test.ts'), 'utf8');
    expect(liveSuite).toMatch(/applyMigrations\(db, migrationFiles\)/);
    expect(liveSuite).toMatch(/information_schema\.tables/);
    expect(liveSuite).toMatch(/pg_indexes/);
    expect(liveSuite).toMatch(/INSERT INTO operations\.task_dependency/);
    expect(liveSuite).toMatch(/concurrentTransitions/);
    expect(up).toMatch(/BEGIN;[\s\S]*COMMIT;/);
    expect(integrity).toMatch(/BEGIN;[\s\S]*COMMIT;/);
    expect(down).toMatch(/017 down refuses to delete/);
    expect(integrityDown).toMatch(/DROP FUNCTION IF EXISTS operations\.prevent_task_dependency_cycle/);
    expect(down).not.toMatch(/DROP TABLE IF EXISTS files\./i);
    expect(down).not.toMatch(/CASCADE/i);
  });

  it('has an additive down script that does not modify historical migrations', async () => {
    const sql = await migration('017_documents_operations_expand.down.sql');
    expect(sql).toMatch(/DROP TABLE IF EXISTS operations\.task_activity/i);
    expect(sql).toMatch(/DROP TABLE IF EXISTS operations\.task_dependency/i);
    expect(sql).toMatch(/DROP TABLE IF EXISTS operations\.task/i);
    expect(sql).not.toMatch(/DROP TABLE.*files/i);
  });
});
