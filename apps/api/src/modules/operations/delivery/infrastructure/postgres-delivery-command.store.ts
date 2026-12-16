import { randomUUID } from 'node:crypto';
import type { Pool, PoolClient, QueryResultRow } from 'pg';
import { DomainProblemError, internalError } from '../../../../common/http/domain-error.js';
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
export class PostgresDeliveryCommandStore implements DeliveryPlanUpdateStore, DeliveryExceptionStore {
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
