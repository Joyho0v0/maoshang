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

  it('has an additive down script that does not modify historical migrations', async () => {
    const sql = await migration('017_documents_operations_expand.down.sql');
    expect(sql).toMatch(/DROP TABLE IF EXISTS operations\.task_activity/i);
    expect(sql).toMatch(/DROP TABLE IF EXISTS operations\.task_dependency/i);
    expect(sql).toMatch(/DROP TABLE IF EXISTS operations\.task/i);
    expect(sql).not.toMatch(/DROP TABLE.*files/i);
  });
});
