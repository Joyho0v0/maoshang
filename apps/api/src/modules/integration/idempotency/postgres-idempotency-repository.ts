import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { isRetryableTransactionError } from '../../../common/transaction-retry.js';
import { isRecord } from '../../../common/is-record.js';
import { isUuid } from '../../../common/is-uuid.js';
import type { Pool, PoolClient, QueryResultRow } from 'pg';
import {
  CommandFailureError,
  IdempotencyConflictError,
  type CommandResult,
  type CommandStatus,
  type InternalCommandStatus,
  type ResourceReference,
  isResourceReference,
  requireResourceReference,
} from './in-memory-idempotency-store.js';
import { buildProblem, ProblemError, type ProblemDocument } from '../../../common/http/problem.js';
import { extractHref } from './resource-href.js';

export { IdempotencyConflictError } from './in-memory-idempotency-store.js';

export const IDEMPOTENCY_CLAIM_SQL = `
INSERT INTO integration.idempotency_record
  (id, organization_id, actor_user_id, operation_id, key_hash, request_hash,
   state, owner_token, lease_expires_at, attempt_count, expires_at, resource_type, resource_id, resource_href)
VALUES ($1, $2, $3, $4, $5, $6, 'IN_PROGRESS', $7, clock_timestamp() + ($8::double precision * interval '1 millisecond'), 1, clock_timestamp() + interval '24 hours', $9, $10, $11)
ON CONFLICT (organization_id, actor_user_id, operation_id, key_hash)
DO NOTHING
RETURNING id, state, attempt_count, lease_expires_at;
`;

export const IDEMPOTENCY_READ_SQL = `
SELECT id, organization_id, actor_user_id, operation_id, key_hash, request_hash,
       state, owner_token, lease_expires_at, attempt_count, started_at,
       completed_at, expires_at, http_status, response_body, response_headers, resource_type, resource_id, resource_version, problem_body,
       resource_href, lease_expires_at <= db_clock.current_time AS lease_expired,
       GREATEST(0, (EXTRACT(EPOCH FROM (lease_expires_at - db_clock.current_time)) * 1000)::integer) AS lease_remaining_ms
FROM integration.idempotency_record
CROSS JOIN LATERAL (SELECT clock_timestamp() AS current_time) AS db_clock
WHERE organization_id = $1 AND actor_user_id = $2 AND operation_id = $3 AND key_hash = $4
`;

export const IDEMPOTENCY_FENCE_SQL = `
SELECT id, organization_id, actor_user_id, operation_id, key_hash, request_hash,
       state, owner_token, lease_expires_at, attempt_count, started_at,
       completed_at, expires_at, http_status, response_body, response_headers, resource_type, resource_id, resource_version, problem_body,
       resource_href, lease_expires_at <= db_clock.current_time AS lease_expired,
       GREATEST(0, (EXTRACT(EPOCH FROM (lease_expires_at - db_clock.current_time)) * 1000)::integer) AS lease_remaining_ms
FROM integration.idempotency_record
CROSS JOIN LATERAL (SELECT clock_timestamp() AS current_time) AS db_clock
WHERE id = $1
FOR UPDATE
`;

export const IDEMPOTENCY_SNAPSHOT_BY_ID_SQL = `
SELECT id, organization_id, actor_user_id, operation_id, key_hash, request_hash,
       state, owner_token, lease_expires_at, attempt_count, started_at,
       completed_at, expires_at, http_status, response_body, response_headers, resource_type, resource_id, resource_version, problem_body,
       resource_href, lease_expires_at <= db_clock.current_time AS lease_expired,
       GREATEST(0, (EXTRACT(EPOCH FROM (lease_expires_at - db_clock.current_time)) * 1000)::integer) AS lease_remaining_ms
FROM integration.idempotency_record
CROSS JOIN LATERAL (SELECT clock_timestamp() AS current_time) AS db_clock
WHERE id = $1
`;

export const IDEMPOTENCY_TAKEOVER_SQL = `
UPDATE integration.idempotency_record
SET owner_token = $2, lease_expires_at = clock_timestamp() + ($4::double precision * interval '1 millisecond'), attempt_count = attempt_count + 1
WHERE id = $1 AND owner_token = $3 AND state = 'IN_PROGRESS' AND lease_expires_at <= clock_timestamp()
RETURNING id, state, attempt_count, lease_expires_at;
`;

export const IDEMPOTENCY_COMPLETE_SQL = `
UPDATE integration.idempotency_record
SET state = 'SUCCEEDED', completed_at = clock_timestamp(), http_status = $3,
    response_body = $4, response_headers = $5, resource_type = $6, resource_id = $7, resource_version = $8, resource_href = $9, lease_expires_at = clock_timestamp()
WHERE id = $1 AND owner_token = $2 AND state = 'IN_PROGRESS'
RETURNING id, state, attempt_count;
`;

export const IDEMPOTENCY_FAIL_SQL = `
UPDATE integration.idempotency_record
SET state = 'FAILED', completed_at = clock_timestamp(), http_status = $3,
    problem_body = $4, lease_expires_at = clock_timestamp()
WHERE id = $1 AND owner_token = $2 AND state = 'IN_PROGRESS'
RETURNING id, state, attempt_count;
`;

export interface PostgresIdempotencyInput {
  actorId: string;
  organizationId: string;
  operationId: string;
  idempotencyKey: string;
  requestHash: string;
  authorizationResource?: ResourceReference;
}

export interface V2CommandStatusAuthorization {
  status: CommandStatus;
  authorizationResource: ResourceReference | null;
}
export interface PostgresClaim extends InternalCommandStatus {
  ownerToken?: Buffer;
  claimRole: 'OWNER' | 'OBSERVER' | 'TERMINAL';
}

export type CommandOwnerState = 'OWNED' | 'TERMINAL' | 'STALE';

export const IDEMPOTENCY_REPOSITORY = 'IDEMPOTENCY_REPOSITORY';

interface StoredIdempotencyRow extends QueryResultRow {
  id: string;
  operation_id: string;
  key_hash: Buffer;
  request_hash: Buffer;
  state: 'IN_PROGRESS' | 'SUCCEEDED' | 'FAILED';
  owner_token: Buffer;
  lease_expires_at: Date;
  attempt_count: number;
  started_at: Date;
  completed_at: Date | null;
  expires_at: Date;
  http_status: number | null;
  response_body: unknown;
  response_headers: Record<string, string> | null;
  resource_type: string | null;
  resource_id: string | null;
  resource_version: number | null;
  problem_body: ProblemDocument | null;
  resource_href: string | null;
  lease_expired: boolean;
  lease_remaining_ms: number;
}

export interface PostgresIdempotencyOptions {
  leaseDurationMs?: number;
  lockTimeoutMs?: number;
  statementTimeoutMs?: number;
}

const DEFAULT_LEASE_DURATION_MS = 30_000;
const DEFAULT_LOCK_TIMEOUT_MS = 1_000;
const DEFAULT_STATEMENT_TIMEOUT_MS = 5_000;
const MAX_DEADLOCK_RETRIES = 2;
const TASK_SCOPED_COMMANDS = new Set(['addTaskDependencyV2', 'removeTaskDependencyV2', 'createTaskCommentV2', 'detachTaskCommentAttachmentV2']);
const DELIVERY_SCOPED_COMMANDS = new Set(['updateDeliveryV2', 'reportDeliveryExceptionV2', 'resolveDeliveryExceptionV2', 'startDeliveryV2', 'completeDeliveryMilestoneV2', 'skipDeliveryMilestoneV2']);

export class PostgresIdempotencyRepository {
  private readonly options: Required<PostgresIdempotencyOptions>;

  constructor(private readonly pool: Pool, options: PostgresIdempotencyOptions = {}) {
    this.options = {
      leaseDurationMs: positiveIntegerOption(options.leaseDurationMs, DEFAULT_LEASE_DURATION_MS, 'leaseDurationMs'),
      lockTimeoutMs: positiveIntegerOption(options.lockTimeoutMs, DEFAULT_LOCK_TIMEOUT_MS, 'lockTimeoutMs'),
      statementTimeoutMs: positiveIntegerOption(options.statementTimeoutMs, DEFAULT_STATEMENT_TIMEOUT_MS, 'statementTimeoutMs'),
    };
  }

  async withTransaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
    for (let attempt = 0; ; attempt += 1) {
      const client = await this.pool.connect();
      try {
        await client.query('BEGIN');
        await client.query(
          "SELECT set_config('lock_timeout', $1, true), set_config('statement_timeout', $2, true)",
          [String(this.options.lockTimeoutMs) + 'ms', String(this.options.statementTimeoutMs) + 'ms'],
        );
        const result = await work(client);
        await client.query('COMMIT');
        return result;
      } catch (error) {
        await client.query('ROLLBACK');
        if (isRetryableTransactionError(error) && attempt < MAX_DEADLOCK_RETRIES) continue;
        throw error;
      } finally {
        client.release();
      }
    }
  }

  async claim(client: PoolClient, input: PostgresIdempotencyInput): Promise<PostgresClaim> {
    const keyHash = hashBuffer(input.idempotencyKey);
    const requestHash = hashBuffer(input.requestHash);
    const existing = await client.query<StoredIdempotencyRow>(IDEMPOTENCY_READ_SQL, [input.organizationId, input.actorId, input.operationId, keyHash]);
    if (existing.rows[0] !== undefined) {
      let row = existing.rows[0];
      if (!row.request_hash.equals(requestHash)) throw new IdempotencyConflictError();
      row = await this.bindAuthorizationResource(client, row, input.authorizationResource);
      if (row.state === 'IN_PROGRESS' && row.lease_expired) {
        const ownerToken = randomBytes(32);
        const takeover = await client.query<StoredIdempotencyRow>(IDEMPOTENCY_TAKEOVER_SQL, [row.id, ownerToken, row.owner_token, this.options.leaseDurationMs]);
        if (takeover.rows[0] === undefined) {
          const current = await this.readSnapshotById(client, row.id);
          if (!current.request_hash.equals(requestHash)) throw new IdempotencyConflictError();
          return { ...toStatus(current), claimRole: current.state === 'IN_PROGRESS' ? 'OBSERVER' as const : 'TERMINAL' as const };
        }
        const refreshed = await this.readById(client, row.id);
        return { ...toStatus(refreshed), ownerToken, claimRole: 'OWNER' as const };
      }
      return { ...toStatus(row), claimRole: row.state === 'IN_PROGRESS' ? 'OBSERVER' as const : 'TERMINAL' as const };
    }

    const ownerToken = randomBytes(32);
    const inserted = await client.query<StoredIdempotencyRow>(IDEMPOTENCY_CLAIM_SQL, [randomUUID(), input.organizationId, input.actorId, input.operationId, keyHash, requestHash, ownerToken, this.options.leaseDurationMs, input.authorizationResource?.type ?? null, input.authorizationResource?.id ?? null, input.authorizationResource?.href ?? null]);
    if (inserted.rows[0] !== undefined) {
      const row = await this.readById(client, inserted.rows[0].id);
      return { ...toStatus(row), ownerToken, claimRole: 'OWNER' as const };
    }
    const raced = await client.query<StoredIdempotencyRow>(IDEMPOTENCY_READ_SQL, [input.organizationId, input.actorId, input.operationId, keyHash]);
    let row = raced.rows[0];
    if (row === undefined) throw new Error('Idempotency claim lost its concurrent row.');
    if (!row.request_hash.equals(requestHash)) throw new IdempotencyConflictError();
    row = await this.bindAuthorizationResource(client, row, input.authorizationResource);
    return { ...toStatus(row), claimRole: row.state === 'IN_PROGRESS' ? 'OBSERVER' as const : 'TERMINAL' as const };
  }

  async complete(client: PoolClient, commandId: string, ownerToken: Buffer, result: CommandResult<unknown>): Promise<void> {
    const resource = requireResourceReference(result);
    const responseHeaders = normalizeResponseHeaders(result.responseHeaders);
    const updated = await client.query(IDEMPOTENCY_COMPLETE_SQL, [commandId, ownerToken, result.status, JSON.stringify(result.persistedBody ?? result.body), responseHeaders === undefined ? null : JSON.stringify(responseHeaders), resource?.type ?? null, resource?.id ?? null, resource?.version ?? null, resource?.href ?? result.resultHref ?? extractHref(result.body)]);
    if (updated.rowCount !== 1) throw new IdempotencyOwnershipLostError();
  }

  async fail(client: PoolClient, commandId: string, ownerToken: Buffer, problem: ProblemDocument): Promise<void> {
    const updated = await client.query(IDEMPOTENCY_FAIL_SQL, [commandId, ownerToken, problem.status, JSON.stringify(problem)]);
    if (updated.rowCount !== 1) throw new Error('Idempotency failure completion lost ownership.');
  }

  /**
   * Fences an asynchronous command before its business mutation. The row lock
   * is held by the caller's transaction, so a duplicate event cannot apply a
   * second mutation after the first event reaches a terminal state. A stale
   * event is acknowledged by the worker without touching business data.
   */
  async checkCommandOwner(client: PoolClient, commandId: string, operationId: string, ownerToken: Buffer): Promise<CommandOwnerState> {
    const result = await client.query<{ operation_id: string; state: 'IN_PROGRESS' | 'SUCCEEDED' | 'FAILED'; owner_token: Buffer; lease_expired: boolean }>(
      `SELECT operation_id, state, owner_token, lease_expires_at <= clock_timestamp() AS lease_expired
         FROM integration.idempotency_record
        WHERE id = $1
        FOR UPDATE`,
      [commandId],
    );
    const row = result.rows[0];
    if (row === undefined) throw new Error('Identity command idempotency record is missing.');
    if (row.state !== 'IN_PROGRESS') return 'TERMINAL';
    if (row.operation_id !== operationId || !row.owner_token.equals(ownerToken)) return 'STALE';
    if (row.lease_expired) {
      const renewed = await client.query(
        `UPDATE integration.idempotency_record
            SET lease_expires_at = clock_timestamp() + ($4::double precision * interval '1 millisecond')
          WHERE id = $1 AND operation_id = $2 AND owner_token = $3
            AND state = 'IN_PROGRESS' AND lease_expires_at <= clock_timestamp()
          RETURNING id`,
        [commandId, operationId, ownerToken, this.options.leaseDurationMs],
      );
      if (renewed.rowCount !== 1) return 'STALE';
    }
    return 'OWNED';
  }

  async releaseForRecovery(client: PoolClient, commandId: string, ownerToken: Buffer, code: string): Promise<void> {
    await client.query('UPDATE integration.idempotency_record SET lease_expires_at = clock_timestamp(), last_internal_error_code = $3 WHERE id = $1 AND owner_token = $2 AND state = \'IN_PROGRESS\'', [commandId, ownerToken, code]);
  }

  async execute<T>(input: PostgresIdempotencyInput, work: (client: PoolClient, claim: PostgresClaim) => Promise<CommandResult<T>>, replay?: (stored: CommandResult<unknown>) => Promise<CommandResult<T> | undefined>): Promise<CommandResult<T> | InternalCommandStatus> {
    // Claim/observe/replay is deliberately a short transaction. Keeping the row
    // lock while the owner calls application code would make every observer wait
    // for the business transaction instead of receiving 202 immediately.
    let claim: PostgresClaim;
    try {
      claim = await this.withTransaction((client) => this.claim(client, input));
    } catch (error) {
      if (!isPostgresTimeoutError(error)) throw error;
      try {
        return await this.readCurrentOutcome<T>(input, replay);
      } catch (outcomeError) {
        if (isPostgresTimeoutError(outcomeError) || outcomeError instanceof IdempotencyOutcomeUnavailableError) {
          throw new IdempotencyOutcomeUnavailableError();
        }
        throw outcomeError;
      }
    }
    if (claim.state === 'SUCCEEDED') {
      try {
        const stored = await this.withTransaction((client) => this.readById(client, claim.commandId));
        return await this.replayStored<T>(stored, replay);
      } catch (error) {
        if (isPostgresTimeoutError(error)) throw new IdempotencyOutcomeUnavailableError();
        throw error;
      }
    }
    if (claim.state === 'FAILED') throw new CommandFailureError(claim.problem ?? storedFailure(), true);
    if (claim.claimRole !== 'OWNER') return claim;
    if (claim.ownerToken === undefined) throw new Error('Idempotency owner token is missing.');

    let outcome: { kind: 'result'; value: CommandResult<T> } | { kind: 'failure' | 'transient' | 'ownership-lost'; error: Error };
    try {
      outcome = await this.withTransaction(async (client) => {
        let savepointActive = false;
        try {
          const fencedClaim = await this.fenceOwner(client, claim);
          await client.query('SAVEPOINT idempotency_command');
          savepointActive = true;
          const result = await work(client, fencedClaim);
          if (result.status === 202) {
            if (!isInProgressCommandStatus(result.body, fencedClaim)) throw new Error('CommandStatusInProgress result is invalid.');
            await client.query('RELEASE SAVEPOINT idempotency_command');
            savepointActive = false;
            return { kind: 'result' as const, value: result };
          }
          await this.complete(client, fencedClaim.commandId, fencedClaim.ownerToken as Buffer, result);
          await client.query('RELEASE SAVEPOINT idempotency_command');
          savepointActive = false;
          return { kind: 'result' as const, value: result };
        } catch (error) {
          if (isPostgresTimeoutError(error)) throw error;
          if (savepointActive) {
            await client.query('ROLLBACK TO SAVEPOINT idempotency_command');
            savepointActive = false;
          }
          if (error instanceof IdempotencyOwnershipLostError) {
            await this.releaseForRecovery(client, claim.commandId, claim.ownerToken as Buffer, error.name);
            return { kind: 'ownership-lost' as const, error };
          }
          if (error instanceof CommandFailureError) {
            await this.fail(client, claim.commandId, claim.ownerToken as Buffer, error.problem);
            return { kind: 'failure' as const, error };
          }
          if (error instanceof ProblemError) {
            if (error.disposition === 'TERMINAL') {
              // Deterministic client-observable outcomes are terminal. The
              // savepoint has already rolled back business writes; persist the
              // exact problem so the same key/body replays it.
              await this.fail(client, claim.commandId, claim.ownerToken as Buffer, error.problem);
              return { kind: 'failure' as const, error };
            }
            await this.releaseForRecovery(client, claim.commandId, claim.ownerToken as Buffer, error.problem.code);
            return { kind: 'transient' as const, error };
          }
          await this.releaseForRecovery(client, claim.commandId, claim.ownerToken as Buffer, error instanceof Error ? error.name : 'UNKNOWN_FAILURE');
          return { kind: 'transient' as const, error: error instanceof Error ? error : new Error('Unknown idempotency failure') };
        }
      });
    } catch (error) {
      if (isRetryableTransactionError(error) || isPostgresTimeoutError(error)) {
        try {
          const recovery = await this.markRecoveryRequired(claim);
          if (recovery.state === 'SUCCEEDED') return this.readCurrentOutcome<T>(input, replay);
          if (recovery.state === 'FAILED') throw new CommandFailureError(recovery.problem ?? storedFailure(), true);
          return recovery;
        } catch (recoveryError) {
          if (isPostgresTimeoutError(recoveryError)) throw new IdempotencyOutcomeUnavailableError();
          throw recoveryError;
        }
      }
      throw error;
    }
    if (outcome.kind === 'result') return outcome.value;
    throw outcome.error;
  }

  async statusByKey(client: PoolClient, input: Omit<PostgresIdempotencyInput, 'requestHash'>): Promise<CommandStatus | undefined> {
    const row = await client.query<StoredIdempotencyRow>(IDEMPOTENCY_READ_SQL, [input.organizationId, input.actorId, input.operationId, hashBuffer(input.idempotencyKey)]);
    return row.rows[0] === undefined ? undefined : publicStatus(toStatus(row.rows[0]));
  }

  /**
   * V2 has a closed resource-reference shape.  Keep the legacy status
   * methods byte-compatible for the v1 command-status endpoint while making
   * the versioned boundary explicit at the call site.
   */
  async statusByKeyV2(client: PoolClient, input: Omit<PostgresIdempotencyInput, 'requestHash'>): Promise<CommandStatus | undefined> {
    const row = await client.query<StoredIdempotencyRow>(IDEMPOTENCY_READ_SQL, [input.organizationId, input.actorId, input.operationId, hashBuffer(input.idempotencyKey)]);
    return row.rows[0] === undefined ? undefined : publicStatus(toStatus(row.rows[0]), true);
  }

  async statusByKeyV2ForAuthorization(client: PoolClient, input: Omit<PostgresIdempotencyInput, 'requestHash'>): Promise<V2CommandStatusAuthorization | undefined> {
    const row = await client.query<StoredIdempotencyRow>(IDEMPOTENCY_READ_SQL, [input.organizationId, input.actorId, input.operationId, hashBuffer(input.idempotencyKey)]);
    if (row.rows[0] === undefined) return undefined;
    const status = toStatus(row.rows[0]);
    return { status: publicStatus(status, true), authorizationResource: status.authorizationResource ?? null };
  }

  async statusById(client: PoolClient, commandId: string): Promise<CommandStatus | undefined> {
    const row = await client.query<StoredIdempotencyRow>(IDEMPOTENCY_SNAPSHOT_BY_ID_SQL, [commandId]);
    return row.rows[0] === undefined ? undefined : publicStatus(toStatus(row.rows[0]));
  }

  private async readById(client: PoolClient, id: string): Promise<StoredIdempotencyRow> {
    const result = await client.query<StoredIdempotencyRow>(IDEMPOTENCY_FENCE_SQL, [id]);
    const row = result.rows[0];
    if (row === undefined) throw new Error('Idempotency row disappeared during takeover.');
    return row;
  }

  private async readSnapshotById(client: PoolClient, id: string): Promise<StoredIdempotencyRow> {
    const result = await client.query<StoredIdempotencyRow>(IDEMPOTENCY_SNAPSHOT_BY_ID_SQL, [id]);
    const row = result.rows[0];
    if (row === undefined) throw new Error('Idempotency row disappeared during takeover.');
    return row;
  }

  private async bindAuthorizationResource(client: PoolClient, row: StoredIdempotencyRow, resource: ResourceReference | undefined): Promise<StoredIdempotencyRow> {
    if (row.state !== 'IN_PROGRESS' || resource === undefined || row.resource_type !== null || row.resource_id !== null || row.resource_href !== null) return row;
    await client.query(
      `UPDATE integration.idempotency_record SET resource_type=$2,resource_id=$3,resource_href=$4
        WHERE id=$1 AND state='IN_PROGRESS' AND resource_type IS NULL AND resource_id IS NULL AND resource_href IS NULL`,
      [row.id, resource.type, resource.id, resource.href],
    );
    return this.readSnapshotById(client, row.id);
  }

  private async readCurrentOutcome<T>(input: PostgresIdempotencyInput, replay?: (stored: CommandResult<unknown>) => Promise<CommandResult<T> | undefined>): Promise<CommandResult<T> | InternalCommandStatus> {
    const row = await this.withTransaction(async (client) => {
      const result = await client.query<StoredIdempotencyRow>(IDEMPOTENCY_READ_SQL, [
        input.organizationId,
        input.actorId,
        input.operationId,
        hashBuffer(input.idempotencyKey),
      ]);
      const current = result.rows[0];
      if (current === undefined) throw new IdempotencyOutcomeUnavailableError();
      if (!current.request_hash.equals(hashBuffer(input.requestHash))) throw new IdempotencyConflictError();
      return current;
    });
    const status = toStatus(row);
    if (status.state === 'SUCCEEDED') return this.replayStored<T>(row, replay);
    if (status.state === 'FAILED') throw new CommandFailureError(status.problem ?? storedFailure(), true);
    return status;
  }

  private async markRecoveryRequired(claim: PostgresClaim): Promise<InternalCommandStatus> {
    return this.withTransaction(async (client) => {
      if (claim.ownerToken === undefined) throw new IdempotencyOwnershipLostError();
      await this.releaseForRecovery(client, claim.commandId, claim.ownerToken, 'TRANSACTION_RETRY_EXHAUSTED');
      return toStatus(await this.readSnapshotById(client, claim.commandId));
    });
  }

  private async replayStored<T>(row: StoredIdempotencyRow, replay?: (stored: CommandResult<unknown>) => Promise<CommandResult<T> | undefined>): Promise<CommandResult<T>> {
    const stored = replayStoredResult<unknown>(row);
    const reconstructed = await replay?.(stored);
    return reconstructed === undefined ? stored as CommandResult<T> : { ...reconstructed, replayed: true };
  }

  private async fenceOwner(client: PoolClient, claim: PostgresClaim): Promise<PostgresClaim> {
    if (claim.ownerToken === undefined) throw new IdempotencyOwnershipLostError();
    const row = await this.readById(client, claim.commandId);
    if (row.operation_id !== claim.operationId || row.state !== 'IN_PROGRESS' || !row.owner_token.equals(claim.ownerToken) || row.lease_expired) {
      throw new IdempotencyOwnershipLostError();
    }
    return { ...toStatus(row), ownerToken: claim.ownerToken, claimRole: 'OWNER' as const };
  }
}

export class IdempotencyOwnershipLostError extends Error {
  constructor() {
    super('Idempotency command ownership was lost before completion.');
    this.name = 'IdempotencyOwnershipLostError';
  }
}

export class IdempotencyOutcomeUnavailableError extends Error {
  constructor() {
    super('The idempotency outcome could not be observed within the bounded wait.');
    this.name = 'IdempotencyOutcomeUnavailableError';
  }
}

function storedFailure(): ProblemDocument {
  return buildProblem({ status: 500, code: 'INTERNAL_ERROR', title: 'Stored command failure', requestId: randomUUID(), retryable: false });
}

function replayStoredResult<T>(row: StoredIdempotencyRow): CommandResult<T> {
  const resource = toResourceReference(row);
  const responseHeaders = normalizeResponseHeaders(row.response_headers);
  const resultHref = resultHrefFor(row);
  return {
    status: row.http_status ?? 200,
    body: row.response_body as T,
    ...(resultHref === null ? {} : { resultHref }),
    ...(resource === null ? {} : { resource }),
    ...(responseHeaders === undefined ? {} : { responseHeaders }),
    replayed: true,
  };
}

export function isPostgresTimeoutError(error: unknown): boolean {
  return typeof error === 'object'
    && error !== null
    && 'code' in error
    && ((error as { code?: unknown }).code === '40P01' || (error as { code?: unknown }).code === '40001' || (error as { code?: unknown }).code === '55P03' || (error as { code?: unknown }).code === '57014');
}

function positiveIntegerOption(value: number | undefined, fallback: number, name: string): number {
  if (value === undefined) return fallback;
  if (!Number.isInteger(value) || value < 1) throw new Error(`${name} must be a positive integer.`);
  return value;
}

function toStatus(row: StoredIdempotencyRow): InternalCommandStatus {
  const recovery = row.state === 'IN_PROGRESS' && row.lease_expired;
  const storedResource = toResourceReference(row);
  const resource = row.state === 'SUCCEEDED' ? storedResource : null;
  const authorizationResource = taskCommandAuthorizationResource(row, storedResource)
    ?? deliveryCommandAuthorizationResource(row, storedResource);
  if (row.state === 'SUCCEEDED' && (row.completed_at === null || row.http_status === null || row.http_status < 200 || row.http_status >= 300 || resource === null || row.problem_body !== null)) throw new Error('Persisted SUCCEEDED command has an invalid ResourceReference or terminal shape.');
  if (row.state === 'FAILED' && (row.completed_at === null || row.http_status === null || row.http_status < 400 || row.problem_body === null)) throw new Error('Persisted FAILED command has an invalid terminal shape.');
  if (row.state === 'IN_PROGRESS' && (row.completed_at !== null || row.http_status !== null || row.problem_body !== null)) throw new Error('Persisted IN_PROGRESS command has an invalid terminal shape.');
  return {
    commandId: row.id,
    operationId: row.operation_id,
    state: recovery ? 'RECOVERY_REQUIRED' : row.state,
    startedAt: row.started_at.toISOString(),
    completedAt: row.completed_at?.toISOString() ?? null,
    expiresAt: row.expires_at.toISOString(),
    retryAfterMs: recovery ? 0 : row.state === 'IN_PROGRESS' ? Math.max(1, row.lease_remaining_ms) : 0,
    httpStatus: row.http_status,
    resource,
    authorizationResource,
    resultHref: row.state === 'SUCCEEDED' ? resultHrefFor(row) : null,
    problem: row.problem_body,
    attemptCount: row.attempt_count,
  };
}

function taskCommandAuthorizationResource(row: StoredIdempotencyRow, storedResource: ResourceReference | null): ResourceReference | null {
  if (!TASK_SCOPED_COMMANDS.has(row.operation_id)) return null;
  if (storedResource?.type === 'TASK' && isUuid(storedResource.id)) return storedResource;
  if (row.state === 'SUCCEEDED' && storedResource?.type === 'TASK_COMMENT' && isRecord(row.response_body) && typeof row.response_body.taskId === 'string' && isUuid(row.response_body.taskId)) {
    const id = row.response_body.taskId;
    return { type: 'TASK', id, href: `/api/v2/tasks/${id}` };
  }
  return null;
}

function deliveryCommandAuthorizationResource(row: StoredIdempotencyRow, storedResource: ResourceReference | null): ResourceReference | null {
  if (!DELIVERY_SCOPED_COMMANDS.has(row.operation_id) || storedResource?.type !== 'DELIVERY' || !isUuid(storedResource.id)) return null;
  const id = storedResource.id.toLowerCase();
  const href = `/api/v2/deliveries/${id}`;
  return storedResource.href === href ? { type: 'DELIVERY', id, href } : null;
}

function publicStatus(status: InternalCommandStatus, v2 = false): CommandStatus {
  const resource = status.resource;
  const publicResource = v2 && resource !== null && typeof resource === 'object' && !Array.isArray(resource)
    ? (() => {
      const candidate = resource as Record<string, unknown>;
      if (typeof candidate.type !== 'string' || typeof candidate.id !== 'string' || typeof candidate.href !== 'string') return resource;
      return { resourceType: candidate.type, resourceId: candidate.id, href: candidate.href };
    })()
    : resource;
  return {
    commandId: status.commandId,
    operationId: status.operationId,
    state: status.state,
    startedAt: status.startedAt,
    completedAt: status.completedAt,
    expiresAt: status.expiresAt,
    retryAfterMs: status.retryAfterMs,
    httpStatus: status.httpStatus,
    resource: publicResource,
    // The legacy v1 CommandStatus contract deliberately keeps resultHref null
    // for terminal success.  The v2 status endpoint opts into the newer
    // operation locator through the explicit v2 mapper above.
    resultHref: v2 ? status.resultHref : null,
    problem: status.problem,
  };
}

function resultHrefFor(row: Pick<StoredIdempotencyRow, 'response_body' | 'resource_href'>): string | null {
  const body = row.response_body;
  if (body !== null && typeof body === 'object' && !Array.isArray(body)) {
    const operation = (body as Record<string, unknown>).operation;
    if (operation !== null && typeof operation === 'object' && !Array.isArray(operation)) {
      const operationId = (operation as Record<string, unknown>).id;
      if (typeof operationId === 'string') return `/api/v2/inventory/operations/${operationId}`;
    }
  }
  return row.resource_href;
}

function toResourceReference(row: Pick<StoredIdempotencyRow, 'resource_type' | 'resource_id' | 'resource_version' | 'resource_href'>): ResourceReference | null {
  const hasResourcePart = row.resource_type !== null || row.resource_id !== null || row.resource_version !== null || row.resource_href !== null;
  if (!hasResourcePart) return null;
  if (row.resource_type === null || row.resource_id === null || row.resource_href === null) throw new Error('Persisted ResourceReference is incomplete.');
  const resource = { type: row.resource_type, id: row.resource_id, ...(row.resource_version === null ? {} : { version: row.resource_version }), href: row.resource_href };
  if (!isResourceReference(resource)) throw new Error('Persisted ResourceReference is invalid.');
  return resource;
}

function hashBuffer(value: string): Buffer {
  return createHash('sha256').update(value, 'utf8').digest();
}

function isInProgressCommandStatus(value: unknown, claim: PostgresClaim): boolean {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const candidate = value as Record<string, unknown>;
  const required = ['commandId', 'operationId', 'state', 'startedAt', 'completedAt', 'expiresAt', 'retryAfterMs', 'httpStatus', 'resource', 'resultHref', 'problem'];
  if (Object.keys(candidate).some((key) => !required.includes(key)) || required.some((key) => !(key in candidate))) return false;
  return candidate.commandId === claim.commandId
    && candidate.operationId === claim.operationId
    && candidate.state === 'IN_PROGRESS'
    && typeof candidate.startedAt === 'string' && !Number.isNaN(Date.parse(candidate.startedAt))
    && candidate.completedAt === null
    && typeof candidate.expiresAt === 'string' && !Number.isNaN(Date.parse(candidate.expiresAt))
    && typeof candidate.retryAfterMs === 'number' && Number.isInteger(candidate.retryAfterMs) && candidate.retryAfterMs >= 1
    && candidate.httpStatus === null && candidate.resource === null && candidate.resultHref === null && candidate.problem === null;
}

function normalizeResponseHeaders(value: Record<string, string> | null | undefined): Record<string, string> | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'object' || Array.isArray(value)) throw new Error('Persisted response headers are invalid.');
  const allowed = new Set(['location', 'content-location', 'etag', 'retry-after', 'cache-control']);
  const normalized: Record<string, string> = {};
  for (const [name, headerValue] of Object.entries(value)) {
    const lowerName = name.toLowerCase();
    if (!allowed.has(lowerName) || typeof headerValue !== 'string' || headerValue.length === 0) throw new Error('Persisted response headers are invalid.');
    if ((lowerName === 'location' || lowerName === 'content-location') && !/^\/api\/v[12]\//.test(headerValue)) throw new Error('Persisted response headers are invalid.');
    if (lowerName === 'etag' && !/^"v[1-9][0-9]*"$/.test(headerValue)) throw new Error('Persisted response headers are invalid.');
    if (lowerName === 'retry-after' && !/^[0-9]+$/.test(headerValue)) throw new Error('Persisted response headers are invalid.');
    if (lowerName === 'cache-control' && headerValue !== 'no-store') throw new Error('Persisted response headers are invalid.');
    normalized[lowerName] = headerValue;
  }
  return normalized;
}
