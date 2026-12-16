import { randomUUID } from 'node:crypto';
import type { Pool, PoolClient, QueryResultRow } from 'pg';
import { DomainProblemError, internalError } from '../../../../common/http/domain-error.js';
import { isRetryableTransactionError } from '../../../../common/transaction-retry.js';
import { authorize, type AuthorizationPrincipal } from '../../../identity/domain/authz.js';
import { hashToken } from '../../../identity/application/session.service.js';
import type { IdentityUser, StoredSession } from '../../../identity/application/types.js';
import { PostgresIdentityStore } from '../../../identity/infrastructure/postgres-identity.store.js';
import type { FilesService } from '../../../files/application/files.service.js';
import { PostgresDeliveryReadStore, visibleUserIds } from './postgres-delivery-read.store.js';
import type { DeliveryPlanUpdateInput, DeliveryPlanUpdateStore, DeliveryReplayAuthorization } from '../application/delivery-plan.service.js';
import type {
  DeliveryExceptionCreateInput,
  DeliveryExceptionResolveInput,
  DeliveryExceptionReplayAuthorization,
  DeliveryExceptionStore,
} from '../application/delivery-exception.service.js';
import type { DeliveryDetailApi } from '../application/delivery-read.ports.js';
import { Delivery, DeliveryDomainError, type DeliveryMilestoneCode, type DeliveryTransition } from '../domain/delivery.js';
import { PostgresDeliverySnapshotReader } from './postgres-delivery-snapshot.reader.js';
import type { DeliveryProgressStore, DeliveryStartBody, DeliveryCompleteBody, DeliverySkipBody } from '../application/delivery-progress.service.js';
import { isPostgresTimeoutError } from '../../../integration/idempotency/postgres-idempotency-repository.js';

interface DeliveryRow extends QueryResultRow {
  readonly organization_id: string;
  readonly owner_user_id: string | null;
  readonly owner_group_id: string | null;
  readonly status: string;
  readonly version: string;
}

interface DeliveryAuthorizationRow extends QueryResultRow {
  readonly organization_id: string;
  readonly owner_user_id: string | null;
  readonly owner_group_id: string | null;
}

interface MilestoneRow extends QueryResultRow {
  readonly id: string;
  readonly code: string;
  readonly planned_at: Date | null;
  readonly location: string | null;
  readonly note: string | null;
}

const EDITABLE_DELIVERY_STATUSES = new Set(['PLANNED', 'IN_PROGRESS', 'BLOCKED']);
const EXCEPTION_MUTABLE_DELIVERY_STATUSES = new Set(['IN_PROGRESS', 'BLOCKED']);
const BLOCKING_EXCEPTION_SEVERITIES = ['HIGH', 'CRITICAL'] as const;
/** Performs Delivery mutations and their live authorized response projection on the idempotency transaction client. */
export class PostgresDeliveryCommandStore implements DeliveryPlanUpdateStore, DeliveryExceptionStore, DeliveryProgressStore {
  private readonly reads: PostgresDeliveryReadStore;
  private readonly identity: PostgresIdentityStore;

  constructor(pool: Pool, files: FilesService) {
    if (pool === null || typeof pool !== 'object' || typeof pool.connect !== 'function') throw internalError();
    this.reads = new PostgresDeliveryReadStore(pool, files);
    this.identity = new PostgresIdentityStore(pool);
  }

  async updatePlan(input: {
    readonly client: PoolClient;
    readonly principal: AuthorizationPrincipal;
    readonly sessionToken: string;
    readonly deliveryId: string;
    readonly expectedVersion: number;
    readonly body: DeliveryPlanUpdateInput;
    readonly requestId: string;
    readonly commandId: string;
  }): Promise<DeliveryDetailApi | undefined> {
    const live = await this.revalidateSession(input.client, input.sessionToken, input.principal);
    const principal = live.principal;

    // Lock order is identity org → account → session → Delivery parent → target milestone.
    const deliveryResult = await input.client.query<DeliveryRow>(
      `SELECT organization_id::text AS organization_id,owner_user_id::text AS owner_user_id,
              owner_group_id::text AS owner_group_id,status,version::text AS version
         FROM operations.delivery
        WHERE organization_id=$1::uuid AND id=$2::uuid
        FOR UPDATE`,
      [principal.organizationId, input.deliveryId],
    );
    await this.assertSessionLive(input.client, live.session.expiresAt);
    const delivery = deliveryResult.rows[0];
    if (delivery === undefined) return undefined;
    if (!authorize(principal, 'delivery.update', {
      organizationId: delivery.organization_id,
      resourceType: 'DELIVERY',
      ...(delivery.owner_user_id === null ? {} : { ownerUserId: delivery.owner_user_id }),
      ...(delivery.owner_group_id === null ? {} : { businessGroupId: delivery.owner_group_id }),
    })) return undefined;

    const currentVersion = Number(delivery.version);
    if (!Number.isSafeInteger(currentVersion) || currentVersion < 1) throw internalError();
    if (currentVersion !== input.expectedVersion) throw versionConflict(input.deliveryId, currentVersion);
    if (!EDITABLE_DELIVERY_STATUSES.has(delivery.status)) throw stateConflict(input.deliveryId, delivery.status, 'DELIVERY_PLAN_NOT_EDITABLE');

    const targetResult = await input.client.query<MilestoneRow>(
      `SELECT id::text AS id,code,planned_at,location,note
         FROM operations.delivery_milestone
        WHERE organization_id=$1::uuid AND delivery_id=$2::uuid AND status='PENDING'
        ORDER BY sequence_no,id
        LIMIT 1
        FOR UPDATE`,
      [principal.organizationId, input.deliveryId],
    );
    const target = targetResult.rows[0];
    if (target === undefined) throw stateConflict(input.deliveryId, 'NO_PENDING_MILESTONE', 'NO_PENDING_MILESTONE');

    const hasPlannedAt = Object.prototype.hasOwnProperty.call(input.body, 'plannedAt');
    const hasLocation = Object.prototype.hasOwnProperty.call(input.body, 'location');
    const hasNote = Object.prototype.hasOwnProperty.call(input.body, 'note');
    const changedFields = [
      ...(hasPlannedAt ? ['plannedAt'] : []),
      ...(hasLocation ? ['location'] : []),
      ...(hasNote ? ['note'] : []),
    ];
    if (changedFields.length === 0) throw new DomainProblemError('VALIDATION_FAILED', 400);

    const updatedMilestone = await input.client.query<MilestoneRow>(
      `UPDATE operations.delivery_milestone
          SET planned_at=CASE WHEN $4::boolean THEN $5::timestamptz ELSE planned_at END,
              location=CASE WHEN $6::boolean THEN $7::text ELSE location END,
              note=CASE WHEN $8::boolean THEN $9::text ELSE note END
        WHERE organization_id=$1::uuid AND delivery_id=$2::uuid AND id=$3::uuid AND status='PENDING'
      RETURNING id::text AS id,code,planned_at,location,note`,
      [principal.organizationId, input.deliveryId, target.id, hasPlannedAt, input.body.plannedAt ?? null, hasLocation, input.body.location ?? null, hasNote, input.body.note ?? null],
    );
    const updated = updatedMilestone.rows[0];
    if (updated === undefined) throw stateConflict(input.deliveryId, delivery.status);

    const deliveryUpdate = await input.client.query<{ version: string }>(
      `UPDATE operations.delivery
          SET version=version+1,updated_by=$3::uuid,updated_at=clock_timestamp()
        WHERE organization_id=$1::uuid AND id=$2::uuid AND version=$4::bigint
      RETURNING version::text AS version`,
      [principal.organizationId, input.deliveryId, principal.userId, input.expectedVersion],
    );
    const nextVersion = Number(deliveryUpdate.rows[0]?.version);
    if (!Number.isSafeInteger(nextVersion) || nextVersion !== currentVersion + 1) throw internalError();

    const summary = JSON.stringify({ milestoneId: updated.id, milestoneCode: updated.code, changedFields, version: nextVersion });
    await input.client.query(
      `INSERT INTO audit.audit_event
        (id,organization_id,actor_user_id,action,resource_type,resource_id,outcome,request_id,trace_id,before_summary,after_summary)
       VALUES ($1,$2,$3,'delivery.plan.updated','DELIVERY',$4,'SUCCEEDED',$5,$6,'{}'::jsonb,$7::jsonb)`,
      [randomUUID(), principal.organizationId, principal.userId, input.deliveryId, input.requestId, input.commandId, summary],
    );
    await input.client.query(
      `INSERT INTO integration.outbox_event (id,organization_id,aggregate_type,aggregate_id,event_type,payload)
       VALUES ($1,$2,'DELIVERY',$3,'delivery.plan.updated',$4::jsonb)`,
      [randomUUID(), principal.organizationId, input.deliveryId, JSON.stringify({ requestId: input.requestId, traceId: input.commandId, version: nextVersion })],
    );

    return this.reads.getDeliveryForUpdate(input.client, principal, input.deliveryId);
  }

  async reportException(input: {
    readonly client: PoolClient;
    readonly principal: AuthorizationPrincipal;
    readonly sessionToken: string;
    readonly deliveryId: string;
    readonly expectedVersion: number;
    readonly body: DeliveryExceptionCreateInput;
    readonly requestId: string;
    readonly commandId: string;
  }): Promise<DeliveryDetailApi | undefined> {
    const live = await this.revalidateSession(input.client, input.sessionToken, input.principal);
    const principal = live.principal;
    const deliveryResult = await input.client.query<DeliveryRow>(
      `SELECT organization_id::text AS organization_id,owner_user_id::text AS owner_user_id,
              owner_group_id::text AS owner_group_id,status,version::text AS version
         FROM operations.delivery
        WHERE organization_id=$1::uuid AND id=$2::uuid
        FOR UPDATE`,
      [principal.organizationId, input.deliveryId],
    );
    await this.assertSessionLive(input.client, live.session.expiresAt);
    const delivery = deliveryResult.rows[0];
    if (delivery === undefined || !authorize(principal, 'delivery.exception', {
      organizationId: delivery.organization_id,
      resourceType: 'DELIVERY',
      ...(delivery.owner_user_id === null ? {} : { ownerUserId: delivery.owner_user_id }),
      ...(delivery.owner_group_id === null ? {} : { businessGroupId: delivery.owner_group_id }),
    })) return undefined;

    const currentVersion = currentDeliveryVersion(delivery.version);
    if (currentVersion !== input.expectedVersion) throw versionConflict(input.deliveryId, currentVersion);
    if (!EXCEPTION_MUTABLE_DELIVERY_STATUSES.has(delivery.status)) {
      throw stateConflict(input.deliveryId, delivery.status, 'DELIVERY_EXCEPTION_NOT_REPORTABLE');
    }

    const openCountResult = await input.client.query<{ count: string }>(
      `SELECT count(*)::text AS count FROM operations.delivery_exception
        WHERE organization_id=$1::uuid AND delivery_id=$2::uuid AND status='OPEN'`,
      [principal.organizationId, input.deliveryId],
    );
    const openCount = Number(openCountResult.rows[0]?.count);
    if (!Number.isSafeInteger(openCount) || openCount < 0) throw internalError();
    if (openCount >= 100) throw stateConflict(input.deliveryId, delivery.status, 'DELIVERY_EXCEPTION_LIMIT_REACHED');

    const exceptionId = randomUUID();
    await input.client.query(
      `INSERT INTO operations.delivery_exception
        (id,organization_id,delivery_id,category,severity,summary,details,status,reported_by,reported_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,'OPEN',$8,clock_timestamp())`,
      [exceptionId, principal.organizationId, input.deliveryId, input.body.category, input.body.severity,
        input.body.summary, input.body.details ?? null, principal.userId],
    );

    const blocksDelivery = BLOCKING_EXCEPTION_SEVERITIES.includes(input.body.severity as typeof BLOCKING_EXCEPTION_SEVERITIES[number]);
    const deliveryUpdate = await input.client.query<{ version: string }>(
      `UPDATE operations.delivery
          SET status=CASE WHEN $3::boolean THEN 'BLOCKED' ELSE status END,
              version=version+1,updated_by=$4::uuid,updated_at=clock_timestamp()
        WHERE organization_id=$1::uuid AND id=$2::uuid AND version=$5::bigint
      RETURNING version::text AS version`,
      [principal.organizationId, input.deliveryId, blocksDelivery, principal.userId, input.expectedVersion],
    );
    const nextVersion = requireNextVersion(deliveryUpdate.rows[0]?.version, currentVersion);
    const summary = JSON.stringify({ exceptionId, category: input.body.category, severity: input.body.severity, version: nextVersion });
    await input.client.query(
      `INSERT INTO audit.audit_event
        (id,organization_id,actor_user_id,action,resource_type,resource_id,outcome,request_id,trace_id,before_summary,after_summary)
       VALUES ($1,$2,$3,'delivery.exception.reported','DELIVERY',$4,'SUCCEEDED',$5,$6,'{}'::jsonb,$7::jsonb)`,
      [randomUUID(), principal.organizationId, principal.userId, input.deliveryId, input.requestId, input.commandId, summary],
    );
    await input.client.query(
      `INSERT INTO integration.outbox_event (id,organization_id,aggregate_type,aggregate_id,event_type,payload)
       VALUES ($1,$2,'DELIVERY',$3,'delivery.exception.reported',$4::jsonb)`,
      [randomUUID(), principal.organizationId, input.deliveryId, JSON.stringify({
        requestId: input.requestId, traceId: input.commandId, exceptionId, category: input.body.category,
        severity: input.body.severity, version: nextVersion,
      })],
    );

    return this.reads.getDeliveryForExceptionCommand(input.client, principal, input.deliveryId);
  }

  async resolveException(input: {
    readonly client: PoolClient;
    readonly principal: AuthorizationPrincipal;
    readonly sessionToken: string;
    readonly deliveryId: string;
    readonly exceptionId: string;
    readonly expectedVersion: number;
    readonly body: DeliveryExceptionResolveInput;
    readonly requestId: string;
    readonly commandId: string;
  }): Promise<DeliveryDetailApi | undefined> {
    const live = await this.revalidateSession(input.client, input.sessionToken, input.principal);
    const principal = live.principal;
    const deliveryResult = await input.client.query<DeliveryRow>(
      `SELECT organization_id::text AS organization_id,owner_user_id::text AS owner_user_id,
              owner_group_id::text AS owner_group_id,status,version::text AS version
         FROM operations.delivery
        WHERE organization_id=$1::uuid AND id=$2::uuid
        FOR UPDATE`,
      [principal.organizationId, input.deliveryId],
    );
    await this.assertSessionLive(input.client, live.session.expiresAt);
    const delivery = deliveryResult.rows[0];
    if (delivery === undefined || !authorize(principal, 'delivery.exception', {
      organizationId: delivery.organization_id,
      resourceType: 'DELIVERY',
      ...(delivery.owner_user_id === null ? {} : { ownerUserId: delivery.owner_user_id }),
      ...(delivery.owner_group_id === null ? {} : { businessGroupId: delivery.owner_group_id }),
    })) return undefined;

    const exceptionResult = await input.client.query<{ readonly status: string; readonly severity: string }>(
      `SELECT status,severity FROM operations.delivery_exception
        WHERE organization_id=$1::uuid AND delivery_id=$2::uuid AND id=$3::uuid
        FOR UPDATE`,
      [principal.organizationId, input.deliveryId, input.exceptionId],
    );
    const exception = exceptionResult.rows[0];
    if (exception === undefined) return undefined;
    if (!['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].includes(exception.severity)) throw internalError();

    const currentVersion = currentDeliveryVersion(delivery.version);
    if (currentVersion !== input.expectedVersion) throw versionConflict(input.deliveryId, currentVersion);
    if (!EXCEPTION_MUTABLE_DELIVERY_STATUSES.has(delivery.status)) {
      throw stateConflict(input.deliveryId, delivery.status, 'DELIVERY_EXCEPTION_NOT_RESOLVABLE');
    }
    if (exception.status !== 'OPEN') {
      throw stateConflict(input.deliveryId, delivery.status, 'DELIVERY_EXCEPTION_ALREADY_RESOLVED');
    }

    const resolved = await input.client.query(
      `UPDATE operations.delivery_exception
          SET status='RESOLVED',resolution=$4, resolved_by=$5::uuid, resolved_at=clock_timestamp()
        WHERE organization_id=$1::uuid AND delivery_id=$2::uuid AND id=$3::uuid AND status='OPEN'
      RETURNING id`,
      [principal.organizationId, input.deliveryId, input.exceptionId, input.body.resolution, principal.userId],
    );
    if (resolved.rowCount !== 1) throw stateConflict(input.deliveryId, delivery.status, 'DELIVERY_EXCEPTION_ALREADY_RESOLVED');

    const blockerResult = await input.client.query<{ has_blocker: boolean }>(
      `SELECT EXISTS (
         SELECT 1 FROM operations.delivery_exception
          WHERE organization_id=$1::uuid AND delivery_id=$2::uuid AND status='OPEN' AND severity=ANY($3::text[])
       ) AS has_blocker`,
      [principal.organizationId, input.deliveryId, BLOCKING_EXCEPTION_SEVERITIES],
    );
    const hasBlocker = blockerResult.rows[0]?.has_blocker;
    if (typeof hasBlocker !== 'boolean') throw internalError();
    const nextStatus = hasBlocker ? 'BLOCKED' : 'IN_PROGRESS';
    const deliveryUpdate = await input.client.query<{ version: string }>(
      `UPDATE operations.delivery
          SET status=$3,version=version+1,updated_by=$4::uuid,updated_at=clock_timestamp()
        WHERE organization_id=$1::uuid AND id=$2::uuid AND version=$5::bigint
      RETURNING version::text AS version`,
      [principal.organizationId, input.deliveryId, nextStatus, principal.userId, input.expectedVersion],
    );
    const nextVersion = requireNextVersion(deliveryUpdate.rows[0]?.version, currentVersion);
    const summary = JSON.stringify({ exceptionId: input.exceptionId, severity: exception.severity, status: 'RESOLVED', version: nextVersion });
    await input.client.query(
      `INSERT INTO audit.audit_event
        (id,organization_id,actor_user_id,action,resource_type,resource_id,outcome,request_id,trace_id,before_summary,after_summary)
       VALUES ($1,$2,$3,'delivery.exception.resolved','DELIVERY',$4,'SUCCEEDED',$5,$6,'{}'::jsonb,$7::jsonb)`,
      [randomUUID(), principal.organizationId, principal.userId, input.deliveryId, input.requestId, input.commandId, summary],
    );
    await input.client.query(
      `INSERT INTO integration.outbox_event (id,organization_id,aggregate_type,aggregate_id,event_type,payload)
       VALUES ($1,$2,'DELIVERY',$3,'delivery.exception.resolved',$4::jsonb)`,
      [randomUUID(), principal.organizationId, input.deliveryId, JSON.stringify({
        requestId: input.requestId, traceId: input.commandId, exceptionId: input.exceptionId,
        severity: exception.severity, status: 'RESOLVED', version: nextVersion,
      })],
    );

    return this.reads.getDeliveryForExceptionCommand(input.client, principal, input.deliveryId);
  }

  async readCurrentAuthorized(input: {
    readonly client: PoolClient;
    readonly principal: AuthorizationPrincipal;
    readonly sessionToken: string;
    readonly deliveryId: string;
    readonly identityIds: readonly string[];
  }): Promise<DeliveryReplayAuthorization | undefined> {
    const live = await this.revalidateSession(input.client, input.sessionToken, input.principal);
    const result = await input.client.query<DeliveryAuthorizationRow>(
      `SELECT organization_id::text AS organization_id,owner_user_id::text AS owner_user_id,
              owner_group_id::text AS owner_group_id
         FROM operations.delivery
        WHERE organization_id=$1::uuid AND id=$2::uuid
        FOR UPDATE`,
      [live.principal.organizationId, input.deliveryId],
    );
    await this.assertSessionLive(input.client, live.session.expiresAt);
    const delivery = result.rows[0];
    if (delivery === undefined || !authorize(live.principal, 'delivery.update', {
      organizationId: delivery.organization_id,
      resourceType: 'DELIVERY',
      ...(delivery.owner_user_id === null ? {} : { ownerUserId: delivery.owner_user_id }),
      ...(delivery.owner_group_id === null ? {} : { businessGroupId: delivery.owner_group_id }),
    })) return undefined;
    const detail = await this.reads.getDeliveryForUpdate(input.client, live.principal, input.deliveryId);
    if (detail === undefined) return undefined;
    const visibleIdentityIds = await visibleUserIds(input.client, live.principal, input.identityIds);
    return { detail, visibleIdentityIds };
  }

  async authorizeDelivery(input: {
    readonly client: PoolClient;
    readonly principal: AuthorizationPrincipal;
    readonly sessionToken: string;
    readonly deliveryId: string;
  }): Promise<boolean> {
    const live = await this.revalidateSession(input.client, input.sessionToken, input.principal);
    const result = await input.client.query<DeliveryAuthorizationRow>(
      `SELECT organization_id::text AS organization_id,owner_user_id::text AS owner_user_id,
              owner_group_id::text AS owner_group_id
         FROM operations.delivery
        WHERE organization_id=$1::uuid AND id=$2::uuid
        FOR SHARE`,
      [live.principal.organizationId, input.deliveryId],
    );
    await this.assertSessionLive(input.client, live.session.expiresAt);
    const delivery = result.rows[0];
    return delivery !== undefined && authorize(live.principal, 'delivery.update', {
      organizationId: delivery.organization_id,
      resourceType: 'DELIVERY',
      ...(delivery.owner_user_id === null ? {} : { ownerUserId: delivery.owner_user_id }),
      ...(delivery.owner_group_id === null ? {} : { businessGroupId: delivery.owner_group_id }),
    });
  }

  async readCurrentExceptionAuthorized(input: {
    readonly client: PoolClient;
    readonly principal: AuthorizationPrincipal;
    readonly sessionToken: string;
    readonly deliveryId: string;
    readonly identityIds: readonly string[];
  }): Promise<DeliveryExceptionReplayAuthorization | undefined> {
    const live = await this.revalidateSession(input.client, input.sessionToken, input.principal);
    const result = await input.client.query<DeliveryAuthorizationRow>(
      `SELECT organization_id::text AS organization_id,owner_user_id::text AS owner_user_id,
              owner_group_id::text AS owner_group_id
         FROM operations.delivery
        WHERE organization_id=$1::uuid AND id=$2::uuid
        FOR UPDATE`,
      [live.principal.organizationId, input.deliveryId],
    );
    await this.assertSessionLive(input.client, live.session.expiresAt);
    const delivery = result.rows[0];
    if (delivery === undefined || !authorize(live.principal, 'delivery.exception', {
      organizationId: delivery.organization_id,
      resourceType: 'DELIVERY',
      ...(delivery.owner_user_id === null ? {} : { ownerUserId: delivery.owner_user_id }),
      ...(delivery.owner_group_id === null ? {} : { businessGroupId: delivery.owner_group_id }),
    })) return undefined;
    const detail = await this.reads.getDeliveryForExceptionCommand(input.client, live.principal, input.deliveryId);
    if (detail === undefined) return undefined;
    const visibleIdentityIds = await visibleUserIds(input.client, live.principal, input.identityIds);
    return { detail, visibleIdentityIds };
  }

  async authorizeExceptionDelivery(input: {
    readonly client: PoolClient;
    readonly principal: AuthorizationPrincipal;
    readonly sessionToken: string;
    readonly deliveryId: string;
  }): Promise<boolean> {
    const live = await this.revalidateSession(input.client, input.sessionToken, input.principal);
    const result = await input.client.query<DeliveryAuthorizationRow>(
      `SELECT organization_id::text AS organization_id,owner_user_id::text AS owner_user_id,
              owner_group_id::text AS owner_group_id
         FROM operations.delivery
        WHERE organization_id=$1::uuid AND id=$2::uuid
        FOR SHARE`,
      [live.principal.organizationId, input.deliveryId],
    );
    await this.assertSessionLive(input.client, live.session.expiresAt);
    const delivery = result.rows[0];
    return delivery !== undefined && authorize(live.principal, 'delivery.exception', {
      organizationId: delivery.organization_id,
      resourceType: 'DELIVERY',
      ...(delivery.owner_user_id === null ? {} : { ownerUserId: delivery.owner_user_id }),
      ...(delivery.owner_group_id === null ? {} : { businessGroupId: delivery.owner_group_id }),
    });
  }

  start(input: {
    readonly client: PoolClient; readonly principal: AuthorizationPrincipal; readonly sessionToken: string;
    readonly deliveryId: string; readonly expectedVersion: number; readonly body: DeliveryStartBody;
    readonly requestId: string; readonly commandId: string;
  }): Promise<DeliveryDetailApi | undefined> {
    return this.applyProgress(input, 'START');
  }

  complete(input: {
    readonly client: PoolClient; readonly principal: AuthorizationPrincipal; readonly sessionToken: string;
    readonly deliveryId: string; readonly expectedVersion: number; readonly milestoneCode: DeliveryMilestoneCode;
    readonly body: DeliveryCompleteBody; readonly requestId: string; readonly commandId: string;
  }): Promise<DeliveryDetailApi | undefined> {
    return this.applyProgress(input, 'COMPLETE');
  }

  skip(input: {
    readonly client: PoolClient; readonly principal: AuthorizationPrincipal; readonly sessionToken: string;
    readonly deliveryId: string; readonly expectedVersion: number; readonly milestoneCode: DeliveryMilestoneCode;
    readonly body: DeliverySkipBody; readonly requestId: string; readonly commandId: string;
  }): Promise<DeliveryDetailApi | undefined> {
    return this.applyProgress(input, 'SKIP');
  }

  async readCurrentProgressAuthorized(input: {
    readonly client: PoolClient; readonly principal: AuthorizationPrincipal; readonly sessionToken: string;
    readonly deliveryId: string; readonly identityIds: readonly string[];
  }): Promise<{ readonly detail: DeliveryDetailApi; readonly visibleIdentityIds: ReadonlySet<string> } | undefined> {
    const live = await this.revalidateSession(input.client, input.sessionToken, input.principal);
    const result = await input.client.query<DeliveryAuthorizationRow>(
      `SELECT organization_id::text AS organization_id,owner_user_id::text AS owner_user_id,
              owner_group_id::text AS owner_group_id FROM operations.delivery
        WHERE organization_id=$1::uuid AND id=$2::uuid FOR UPDATE`,
      [live.principal.organizationId, input.deliveryId],
    );
    await this.assertSessionLive(input.client, live.session.expiresAt);
    const delivery = result.rows[0];
    if (delivery === undefined || !authorize(live.principal, 'delivery.progress', deliveryResource(delivery))) return undefined;
    const detail = await this.reads.getDeliveryForProgressCommand(input.client, live.principal, input.deliveryId);
    if (detail === undefined) return undefined;
    const visibleIdentityIds = await visibleUserIds(input.client, live.principal, input.identityIds);
    return { detail, visibleIdentityIds };
  }

  async authorizeProgressDelivery(input: {
    readonly client: PoolClient; readonly principal: AuthorizationPrincipal; readonly sessionToken: string;
    readonly deliveryId: string;
  }): Promise<boolean> {
    const live = await this.revalidateSession(input.client, input.sessionToken, input.principal);
    const result = await input.client.query<DeliveryAuthorizationRow>(
      `SELECT organization_id::text AS organization_id,owner_user_id::text AS owner_user_id,
              owner_group_id::text AS owner_group_id FROM operations.delivery
        WHERE organization_id=$1::uuid AND id=$2::uuid FOR SHARE`,
      [live.principal.organizationId, input.deliveryId],
    );
    await this.assertSessionLive(input.client, live.session.expiresAt);
    const delivery = result.rows[0];
    return delivery !== undefined && authorize(live.principal, 'delivery.progress', deliveryResource(delivery));
  }

  private async applyProgress(
    input: {
      readonly client: PoolClient; readonly principal: AuthorizationPrincipal; readonly sessionToken: string;
      readonly deliveryId: string; readonly expectedVersion: number; readonly milestoneCode?: DeliveryMilestoneCode;
      readonly body: DeliveryStartBody | DeliveryCompleteBody | DeliverySkipBody;
      readonly requestId: string; readonly commandId: string;
    },
    kind: 'START' | 'COMPLETE' | 'SKIP',
  ): Promise<DeliveryDetailApi | undefined> {
    const live = await this.revalidateSession(input.client, input.sessionToken, input.principal);
    const principal = live.principal;
    const result = await input.client.query<DeliveryRow>(
      `SELECT organization_id::text AS organization_id,owner_user_id::text AS owner_user_id,
              owner_group_id::text AS owner_group_id,status,version::text AS version
         FROM operations.delivery WHERE organization_id=$1::uuid AND id=$2::uuid FOR UPDATE`,
      [principal.organizationId, input.deliveryId],
    );
    await this.assertSessionLive(input.client, live.session.expiresAt);
    const row = result.rows[0];
    if (row === undefined || !authorize(principal, 'delivery.progress', deliveryResource(row))) return undefined;
    const currentVersion = currentDeliveryVersion(row.version);
    if (currentVersion !== input.expectedVersion) throw versionConflict(input.deliveryId, currentVersion);

    const lockedMilestones = await input.client.query<{ id: string; code: string }>(
      `SELECT id::text AS id,code FROM operations.delivery_milestone
        WHERE organization_id=$1::uuid AND delivery_id=$2::uuid
        ORDER BY sequence_no,id FOR UPDATE`,
      [principal.organizationId, input.deliveryId],
    );
    await input.client.query(
      `SELECT id FROM operations.delivery_exception WHERE organization_id=$1::uuid AND delivery_id=$2::uuid ORDER BY id FOR UPDATE`,
      [principal.organizationId, input.deliveryId],
    );
    await this.assertSessionLive(input.client, live.session.expiresAt);
    const snapshot = await new PostgresDeliverySnapshotReader(input.client).load(principal.organizationId, input.deliveryId);
    if (snapshot === undefined) return undefined;

    let transition: DeliveryTransition | undefined;
    try {
      const aggregate = Delivery.fromSnapshot(snapshot);
      if (kind === 'START') {
        aggregate.assertCanStart();
        const clock = await input.client.query<{ actual_at: string }>(`SELECT to_char(clock_timestamp() AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS actual_at`);
        const actualAt = clock.rows[0]?.actual_at;
        if (actualAt === undefined) throw internalError();
        transition = aggregate.start({ actualAt });
      } else if (kind === 'COMPLETE') {
        const body = input.body as DeliveryCompleteBody;
        const canonical = await input.client.query<{ actual_at: string }>(
          `SELECT to_char($1::timestamptz AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS actual_at`, [body.actualAt]);
        const actualAt = canonical.rows[0]?.actual_at;
        if (actualAt === undefined) throw internalError();
        transition = aggregate.completeMilestone(input.milestoneCode as DeliveryMilestoneCode, {
          actualAt, location: body.location ?? null, note: body.note ?? null,
        });
      } else {
        aggregate.skipMilestone(input.milestoneCode as DeliveryMilestoneCode, { reason: (input.body as DeliverySkipBody).reason });
      }
    } catch (error) {
      if (error instanceof DeliveryDomainError) throw mapProgressDomainError(error, input.deliveryId, snapshot.status);
      if (error instanceof DomainProblemError) throw error;
      if (isRetryableTransactionError(error) || isPostgresTimeoutError(error)) throw error;
      throw internalError();
    }

    const nextVersion = transition?.snapshot.version ?? currentVersion + 1;
    if (nextVersion !== currentVersion + 1) throw internalError();
    if (kind !== 'START') {
      const milestone = input.milestoneCode as DeliveryMilestoneCode;
      const target = lockedMilestones.rows.find((item) => item.code === milestone);
      if (target === undefined) throw internalError();
      if (kind === 'COMPLETE') {
        const savedMilestone = transition?.snapshot.milestones.find((item) => item.code === milestone);
        if (savedMilestone?.actualAt === null || savedMilestone?.actualAt === undefined) throw internalError();
        const saved = await input.client.query(
          `UPDATE operations.delivery_milestone
              SET status='COMPLETED',actual_at=$4::timestamptz,location=$5::text,note=$6::text,completed_by=$7::uuid
            WHERE organization_id=$1::uuid AND delivery_id=$2::uuid AND id=$3::uuid AND status='PENDING'`,
          [principal.organizationId, input.deliveryId, target.id, savedMilestone.actualAt, savedMilestone.location, savedMilestone.note, principal.userId],
        );
        if (saved.rowCount !== 1) throw stateConflict(input.deliveryId, 'MILESTONE_CHANGED');
      } else {
        const saved = await input.client.query(
          `UPDATE operations.delivery_milestone SET status='SKIPPED',actual_at=NULL,location=NULL,note=NULL,completed_by=NULL
            WHERE organization_id=$1::uuid AND delivery_id=$2::uuid AND id=$3::uuid AND status='PENDING'`,
          [principal.organizationId, input.deliveryId, target.id],
        );
        if (saved.rowCount !== 1) throw stateConflict(input.deliveryId, 'MILESTONE_CHANGED');
      }
    }

    const nextStatus = transition?.snapshot.status ?? snapshot.status;
    const currentMilestone = transition?.snapshot.currentMilestone ?? snapshot.currentMilestone;
    const updated = await input.client.query<{ version: string }>(
      `UPDATE operations.delivery SET status=$3,current_milestone=$4,version=version+1,updated_by=$5::uuid,updated_at=clock_timestamp()
        WHERE organization_id=$1::uuid AND id=$2::uuid AND version=$6::bigint RETURNING version::text AS version`,
      [principal.organizationId, input.deliveryId, nextStatus, currentMilestone, principal.userId, input.expectedVersion],
    );
    if (requireNextVersion(updated.rows[0]?.version, currentVersion) !== nextVersion) throw internalError();

    let startDeliveryEventId: string | null = null;
    if (transition !== undefined) {
      const event = transition.event;
      let sourceEventId: string | null = null;
      if (event.type === 'DELIVERY_MILESTONE_COMPLETED') {
        sourceEventId = event.milestone === 'RECEIVED' ? randomUUID() : null;
        const outboxEventId = sourceEventId ?? randomUUID();
        await input.client.query(
          `INSERT INTO integration.outbox_event (id,organization_id,aggregate_type,aggregate_id,event_type,payload)
           VALUES ($1,$2,'DELIVERY',$3,'delivery.milestone.completed',$4::jsonb)`,
          [outboxEventId, principal.organizationId, input.deliveryId, JSON.stringify({ eventId: outboxEventId, organizationId: principal.organizationId, deliveryId: input.deliveryId, orderId: snapshot.orderId, milestone: event.milestone, actualAt: event.actualAt, version: event.version, requestId: input.requestId, traceId: input.commandId })],
        );
      }
      const payload = {
        profile: 'JOYHO40_DELIVERY_FACT_V1', profileVersion: 1, kind: 'DOMAIN_EVENT',
        organizationId: principal.organizationId, deliveryId: input.deliveryId, orderId: snapshot.orderId,
        event: { type: event.type, deliveryId: event.deliveryId, status: event.status, milestone: event.milestone, actualAt: event.actualAt, version: event.version },
      };
      const deliveryEventId = randomUUID();
      await input.client.query(
        `INSERT INTO operations.delivery_event
          (id,organization_id,delivery_id,event_type,source_event_id,payload,actor_user_id,request_id,trace_id,created_at)
         VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7,$8,$9,clock_timestamp())`,
        [deliveryEventId, principal.organizationId, input.deliveryId, event.type, sourceEventId, JSON.stringify(payload), principal.userId, input.requestId, input.commandId],
      );
      if (kind === 'START') startDeliveryEventId = deliveryEventId;
    }

    if (kind === 'SKIP') {
      const eventId = randomUUID();
      await input.client.query(
        `INSERT INTO integration.outbox_event (id,organization_id,aggregate_type,aggregate_id,event_type,payload)
         VALUES ($1,$2,'DELIVERY',$3,'delivery.milestone.skipped',$4::jsonb)`,
        [eventId, principal.organizationId, input.deliveryId, JSON.stringify({
          eventId, organizationId: principal.organizationId, deliveryId: input.deliveryId, orderId: snapshot.orderId,
          actorUserId: principal.userId, milestone: input.milestoneCode, reason: (input.body as DeliverySkipBody).reason,
          version: nextVersion, requestId: input.requestId, traceId: input.commandId,
        })],
      );
    }

    if (kind === 'START' && startDeliveryEventId === null) throw internalError();
    const action = kind === 'START' ? 'delivery.started' : kind === 'SKIP' ? 'delivery.milestone.skipped' : 'delivery.milestone.completed';
    const afterSummary = kind === 'START'
      ? { deliveryEventId: startDeliveryEventId, note: (input.body as DeliveryStartBody).note ?? null, version: nextVersion }
      : kind === 'SKIP'
        ? { milestoneCode: input.milestoneCode, reason: (input.body as DeliverySkipBody).reason, version: nextVersion }
        : { milestoneCode: input.milestoneCode, note: (input.body as DeliveryCompleteBody).note ?? null, version: nextVersion };
    await input.client.query(
      `INSERT INTO audit.audit_event
        (id,organization_id,actor_user_id,action,resource_type,resource_id,outcome,request_id,trace_id,before_summary,after_summary)
       VALUES ($1,$2,$3,$4,'DELIVERY',$5,'SUCCEEDED',$6,$7,'{}'::jsonb,$8::jsonb)`,
      [randomUUID(), principal.organizationId, principal.userId, action, input.deliveryId, input.requestId, input.commandId, JSON.stringify(afterSummary)],
    );
    return this.reads.getDeliveryForProgressCommand(input.client, principal, input.deliveryId);
  }

  private async revalidateSession(
    client: PoolClient,
    token: string,
    principal: AuthorizationPrincipal,
  ): Promise<{ readonly session: StoredSession; readonly principal: AuthorizationPrincipal }> {
    if (token.length === 0) throw new DomainProblemError('SESSION_EXPIRED', 401);
    const current = await this.identity.findSessionForUpdate(client, hashToken(token));
    if (current === undefined || current.session.userId !== principal.userId
      || current.session.organizationId !== principal.organizationId
      || current.user.id !== principal.userId || current.user.organizationId !== principal.organizationId
      || current.user.organizationStatus !== 'ACTIVE' || current.user.status !== 'ACTIVE'
      || current.session.authzVersion !== current.user.authzVersion
      || current.session.sessionEpoch !== current.user.sessionEpoch
      || current.user.authzVersion !== principal.authzVersion
      || current.user.sessionEpoch !== principal.sessionEpoch) throw new DomainProblemError('SESSION_EXPIRED', 401);
    return { session: current.session, principal: authorizationPrincipal(current.user) };
  }

  private async assertSessionLive(client: PoolClient, expiresAt: string): Promise<void> {
    const result = await client.query<{ live: boolean }>(
      'SELECT $1::timestamptz > clock_timestamp() AS live',
      [expiresAt],
    );
    if (result.rows[0]?.live !== true) throw new DomainProblemError('SESSION_EXPIRED', 401);
  }
}

function authorizationPrincipal(user: IdentityUser): AuthorizationPrincipal {
  return {
    userId: user.id,
    organizationId: user.organizationId,
    status: user.status,
    permissions: new Set(user.permissions),
    scopes: new Map(user.scopes.map((scope) => [scope.resourceType, scope])),
    authzVersion: user.authzVersion,
    sessionEpoch: user.sessionEpoch,
  };
}

function deliveryResource(delivery: DeliveryAuthorizationRow | DeliveryRow) {
  return {
    organizationId: delivery.organization_id,
    resourceType: 'DELIVERY',
    ...(delivery.owner_user_id === null ? {} : { ownerUserId: delivery.owner_user_id }),
    ...(delivery.owner_group_id === null ? {} : { businessGroupId: delivery.owner_group_id }),
  };
}

function mapProgressDomainError(error: DeliveryDomainError, deliveryId: string, currentState: string): DomainProblemError {
  if (['INVALID_STATE', 'BLOCKING_EXCEPTION', 'MILESTONE_OUT_OF_ORDER', 'MILESTONE_ALREADY_COMPLETED', 'MILESTONE_ALREADY_SKIPPED', 'MILESTONE_NOT_SKIPPABLE'].includes(error.code)) {
    return stateConflict(deliveryId, currentState, error.code);
  }
  if (error.code === 'INVALID_ACTUAL_AT' || error.code === 'INVALID_SKIP_REASON') {
    return new DomainProblemError('VALIDATION_FAILED', 400);
  }
  return internalError();
}

function currentDeliveryVersion(value: string): number {
  const version = Number(value);
  if (!Number.isSafeInteger(version) || version < 1) throw internalError();
  return version;
}

function requireNextVersion(value: string | undefined, currentVersion: number): number {
  const nextVersion = value === undefined ? Number.NaN : Number(value);
  if (!Number.isSafeInteger(nextVersion) || nextVersion !== currentVersion + 1) throw internalError();
  return nextVersion;
}

function versionConflict(deliveryId: string, currentVersion: number): DomainProblemError {
  return new DomainProblemError('PRECONDITION_FAILED', 412, {
    kind: 'VERSION_CONFLICT',
    currentVersion,
    currentEtag: `"v${currentVersion}"`,
    resourceHref: `/api/v2/deliveries/${deliveryId}`,
  });
}

function stateConflict(deliveryId: string, currentState: string, reasonCode?: string): DomainProblemError {
  return new DomainProblemError('STATE_CONFLICT', 409, {
    kind: 'STATE_CONFLICT',
    resourceType: 'DELIVERY',
    resourceId: deliveryId,
    ...(reasonCode === undefined ? {} : { reasonCode }),
    currentState,
  });
}
