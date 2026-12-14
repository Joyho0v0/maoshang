import type { Pool, PoolClient } from 'pg';
import { vi } from 'vitest';
import { IdempotencyConflictError, PostgresIdempotencyRepository } from '../../apps/api/src/modules/integration/idempotency/postgres-idempotency-repository.js';
import { createHash } from 'node:crypto';

describe('Postgres idempotency transaction safety', () => {
  it('stores and privately returns the TASK authorization locator for an in-progress scoped command', async () => {
    const now = new Date('2026-12-14T00:00:00.000Z');
    const taskId = '00000000-0000-4000-8000-000000000003';
    const row = {
      id: '00000000-0000-4000-8000-000000000005',
      organization_id: '00000000-0000-4000-8000-000000000002',
      actor_user_id: '00000000-0000-4000-8000-000000000001',
      operation_id: 'createTaskCommentV2',
      key_hash: Buffer.alloc(32, 1),
      request_hash: Buffer.alloc(32, 2),
      state: 'IN_PROGRESS',
      owner_token: Buffer.alloc(32, 3),
      lease_expires_at: now,
      attempt_count: 1,
      started_at: now,
      completed_at: null,
      expires_at: new Date('2026-12-15T00:00:00.000Z'),
      http_status: null,
      response_body: null,
      response_headers: null,
      resource_type: 'TASK',
      resource_id: taskId,
      resource_version: null,
      problem_body: null,
      resource_href: `/api/v2/tasks/${taskId}`,
      lease_expired: false,
      lease_remaining_ms: 1000,
    };
    const client = { query: async () => ({ rows: [row], rowCount: 1 }) } as unknown as PoolClient;
    const repository = new PostgresIdempotencyRepository({ connect: async () => client } as unknown as Pool);

    const result = await repository.statusByKeyV2ForAuthorization(client, {
      actorId: row.actor_user_id,
      organizationId: row.organization_id,
      operationId: row.operation_id,
      idempotencyKey: 'pending-comment',
    });

    expect(result?.status).toMatchObject({ state: 'IN_PROGRESS', resource: null, resultHref: null });
    expect(result?.authorizationResource).toEqual({ type: 'TASK', id: taskId, href: `/api/v2/tasks/${taskId}` });
    expect(JSON.stringify(result?.status)).not.toContain(taskId);
  });

  it('preserves a valid non-v4 TASK authorization locator from the ledger', async () => {
    const now = new Date('2026-12-14T00:00:00.000Z');
    const taskId = '00000000-0000-1000-8000-000000000003';
    const row = {
      id: '00000000-0000-4000-8000-000000000005',
      organization_id: '00000000-0000-4000-8000-000000000002',
      actor_user_id: '00000000-0000-4000-8000-000000000001',
      operation_id: 'addTaskDependencyV2',
      key_hash: Buffer.alloc(32, 1),
      request_hash: Buffer.alloc(32, 2),
      state: 'IN_PROGRESS',
      owner_token: Buffer.alloc(32, 3),
      lease_expires_at: now,
      attempt_count: 1,
      started_at: now,
      completed_at: null,
      expires_at: new Date('2026-12-15T00:00:00.000Z'),
      http_status: null,
      response_body: null,
      response_headers: null,
      resource_type: 'TASK',
      resource_id: taskId,
      resource_version: null,
      problem_body: null,
      resource_href: `/api/v2/tasks/${taskId}`,
      lease_expired: false,
      lease_remaining_ms: 1000,
    };
    let locatorFields: { resource_type: string | null; resource_id: string | null; resource_href: string | null } = {
      resource_type: row.resource_type,
      resource_id: row.resource_id,
      resource_href: row.resource_href,
    };
    const client = { query: async () => ({ rows: [{ ...row, ...locatorFields }], rowCount: 1 }) } as unknown as PoolClient;
    const repository = new PostgresIdempotencyRepository({ connect: async () => client } as unknown as Pool);

    const result = await repository.statusByKeyV2ForAuthorization(client, {
      actorId: row.actor_user_id,
      organizationId: row.organization_id,
      operationId: row.operation_id,
      idempotencyKey: 'legacy-task-id',
    });

    expect(result?.authorizationResource).toEqual({ type: 'TASK', id: taskId, href: `/api/v2/tasks/${taskId}` });
    locatorFields = { resource_type: null, resource_id: null, resource_href: null };
    const legacyWithoutLocator = await repository.statusByKeyV2ForAuthorization(client, {
      actorId: row.actor_user_id,
      organizationId: row.organization_id,
      operationId: row.operation_id,
      idempotencyKey: 'legacy-without-locator',
    });
    expect(legacyWithoutLocator?.authorizationResource).toBeNull();
  });

  it('writes the trusted parent TASK locator into a new idempotency claim', async () => {
    const now = new Date('2026-12-14T00:00:00.000Z');
    const taskId = '00000000-0000-4000-8000-000000000003';
    const row = {
      id: '00000000-0000-4000-8000-000000000005',
      organization_id: '00000000-0000-4000-8000-000000000002',
      actor_user_id: '00000000-0000-4000-8000-000000000001',
      operation_id: 'addTaskDependencyV2',
      key_hash: Buffer.alloc(32, 1),
      request_hash: Buffer.alloc(32, 2),
      state: 'IN_PROGRESS',
      owner_token: Buffer.alloc(32, 3),
      lease_expires_at: new Date('2026-12-14T00:00:30.000Z'),
      attempt_count: 1,
      started_at: now,
      completed_at: null,
      expires_at: new Date('2026-12-15T00:00:00.000Z'),
      http_status: null,
      response_body: null,
      response_headers: null,
      resource_type: 'TASK',
      resource_id: taskId,
      resource_version: null,
      problem_body: null,
      resource_href: `/api/v2/tasks/${taskId}`,
      lease_expired: false,
      lease_remaining_ms: 30_000,
    };
    let insertValues: unknown[] | undefined;
    const client = {
      async query(text: string, values?: unknown[]) {
        if (text.includes('FROM integration.idempotency_record') && text.includes('WHERE organization_id = $1')) return { rows: [], rowCount: 0 };
        if (text.includes('INSERT INTO integration.idempotency_record')) {
          insertValues = values;
          return { rows: [{ id: row.id, state: row.state, attempt_count: row.attempt_count, lease_expires_at: row.lease_expires_at }], rowCount: 1 };
        }
        if (text.includes('FROM integration.idempotency_record') && text.includes('FOR UPDATE')) return { rows: [row], rowCount: 1 };
        throw new Error(`Unexpected idempotency claim query: ${text}`);
      },
    } as unknown as PoolClient;
    const repository = new PostgresIdempotencyRepository({ connect: async () => client } as unknown as Pool);

    const claim = await repository.claim(client, {
      actorId: row.actor_user_id,
      organizationId: row.organization_id,
      operationId: row.operation_id,
      idempotencyKey: 'new-dependency-command',
      requestHash: 'request-hash',
      authorizationResource: { type: 'TASK', id: taskId, href: `/api/v2/tasks/${taskId}` },
    });

    expect(insertValues?.slice(8)).toEqual(['TASK', taskId, `/api/v2/tasks/${taskId}`]);
    expect(claim.authorizationResource).toEqual({ type: 'TASK', id: taskId, href: `/api/v2/tasks/${taskId}` });
  });

  it('configures bounded lock and statement timeouts for every transaction', async () => {
    const queries: Array<{ text: string; values?: unknown[] }> = [];
    const client = {
      query: async (text: string, values?: unknown[]) => {
        queries.push(values === undefined ? { text } : { text, values });
        return { rows: [], rowCount: 0 };
      },
      release: () => undefined,
    } as unknown as PoolClient;
    const pool = { connect: async () => client } as unknown as Pool;
    const repository = new PostgresIdempotencyRepository(pool);

    await repository.withTransaction(async () => undefined);

    expect(queries).toContainEqual({
      text: "SELECT set_config('lock_timeout', $1, true), set_config('statement_timeout', $2, true)",
      values: ['1000ms', '5000ms'],
    });
  });

  it('persists only the explicit safe projection, never a signed transfer body', async () => {
    const queries: Array<{ text: string; values?: unknown[] }> = [];
    const client = {
      query: async (text: string, values?: unknown[]) => {
        queries.push(values === undefined ? { text } : { text, values });
        return { rows: [], rowCount: 1 };
      },
    } as unknown as PoolClient;
    const pool = { connect: async () => ({ query: async () => ({ rows: [] }), release: () => undefined }) } as unknown as Pool;
    const repository = new PostgresIdempotencyRepository(pool);
    const locator = 'https://controlled-object-storage.invalid/upload/secret';

    await repository.complete(client, 'command-1', Buffer.alloc(32, 1), {
      status: 201,
      body: { file: { id: '00000000-0000-4000-8000-000000000003' }, transfer: { locator, headers: { 'X-Controlled-Transfer': 'secret' } } },
      persistedBody: {},
      resource: { type: 'FILE', id: '00000000-0000-4000-8000-000000000003', href: '/api/v1/files/00000000-0000-4000-8000-000000000003' },
    });

    const complete = queries.find((query) => query.text.includes("state = 'SUCCEEDED'"));
    expect(complete?.values?.[3]).toBe('{}');
    expect(JSON.stringify(complete?.values)).not.toContain(locator);
    expect(JSON.stringify(complete?.values)).not.toContain('secret');
  });

  it('retries a deadlocked transaction a bounded number of times', async () => {
    const attempts: string[] = [];
    const client = {
      query: vi.fn(async (text: string) => {
        attempts.push(text);
        return { rows: [], rowCount: 0 };
      }),
      release: vi.fn(),
    } as unknown as PoolClient;
    const pool = { connect: async () => client } as unknown as Pool;
    const repository = new PostgresIdempotencyRepository(pool);
    const work = vi.fn()
      .mockRejectedValueOnce(Object.assign(new Error('deadlock detected'), { code: '40P01' }))
      .mockResolvedValueOnce('committed');

    await expect(repository.withTransaction(work)).resolves.toBe('committed');
    expect(work).toHaveBeenCalledTimes(2);
    expect(attempts.filter((text) => text === 'BEGIN')).toHaveLength(2);
  });

  it('does not expose a terminal outcome after a 55P03 wait when the request hash changed', async () => {
    const expectedRequestHash = 'canonical-request-hash-v1';
    const row = {
      id: '00000000-0000-4000-8000-000000000005',
      organization_id: '00000000-0000-4000-8000-000000000002',
      actor_user_id: '00000000-0000-4000-8000-000000000001',
      operation_id: 'updateTaskV2',
      key_hash: createHash('sha256').update('same-key').digest(),
      request_hash: createHash('sha256').update(expectedRequestHash).digest(),
      state: 'SUCCEEDED' as const,
      owner_token: Buffer.alloc(32, 3),
      lease_expires_at: new Date('2026-11-23T00:00:00.000Z'),
      attempt_count: 1,
      started_at: new Date('2026-11-23T00:00:00.000Z'),
      completed_at: new Date('2026-11-23T00:00:01.000Z'),
      expires_at: new Date('2026-11-24T00:00:00.000Z'),
      http_status: 200,
      response_body: { id: '00000000-0000-4000-8000-000000000003', version: 2 },
      response_headers: { etag: '"v2"', 'cache-control': 'no-store' },
      resource_type: 'TASK',
      resource_id: '00000000-0000-4000-8000-000000000003',
      resource_version: 2,
      problem_body: null,
      resource_href: '/api/v2/tasks/00000000-0000-4000-8000-000000000003',
      lease_expired: false,
      lease_remaining_ms: 1000,
    };
    let readAfterTimeout = false;
    let callbackCalls = 0;
    const client = {
      async query(text: string) {
        if (text === 'BEGIN' || text === 'COMMIT' || text === 'ROLLBACK' || text.includes('set_config')) return { rows: [], rowCount: 0 };
        if (text.includes('FROM integration.idempotency_record')) {
          if (!readAfterTimeout) {
            readAfterTimeout = true;
            throw Object.assign(new Error('lock timeout'), { code: '55P03' });
          }
          return { rows: [row], rowCount: 1 };
        }
        throw new Error(`Unexpected query: ${text}`);
      },
      release: () => undefined,
    } as unknown as PoolClient;
    const repository = new PostgresIdempotencyRepository({ connect: async () => client } as unknown as Pool);

    await expect(repository.execute({
      actorId: row.actor_user_id,
      organizationId: row.organization_id,
      operationId: row.operation_id,
      idempotencyKey: 'same-key',
      requestHash: 'different-request-hash-v2',
    }, async () => {
      callbackCalls += 1;
      throw new Error('business callback must not run');
    })).rejects.toBeInstanceOf(IdempotencyConflictError);
    expect(callbackCalls).toBe(0);
    expect(readAfterTimeout).toBe(true);
  });
});
