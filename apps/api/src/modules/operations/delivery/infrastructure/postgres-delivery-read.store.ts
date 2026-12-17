import { invalidDeliveryCursor } from './delivery-cursor-error.js';
import { createHash, createHmac, randomBytes } from 'node:crypto';
import type { Pool, PoolClient, QueryResultRow } from 'pg';
import { DomainProblemError, internalError } from '../../../../common/http/domain-error.js';
import { authorize, buildScopePredicate, type AuthorizationPrincipal } from '../../../identity/domain/authz.js';
import { PostgresDeliverySnapshotReader } from './postgres-delivery-snapshot.reader.js';
import type { FilesService } from '../../../files/application/files.service.js';
import type { DeliverySnapshot } from '../domain/delivery.js';
import type { DeliveryActivityPageApi, DeliveryActivityQuery, DeliveryDetailApi, DeliveryMilestoneApi, DeliveryOpenExceptionApi, DeliveryReadStore, ScopedPrincipalReferenceApi } from '../application/delivery-read.ports.js';

interface ScopedDeliveryRow extends QueryResultRow {
  readonly id: string;
  readonly organization_id: string;
  readonly owner_user_id: string | null;
  readonly owner_group_id: string | null;
}

interface OrderVisibilityRow extends QueryResultRow {
  readonly owner_user_id: string | null;
  readonly business_group_id: string | null;
}

interface DeliveryProjectionRow extends QueryResultRow {
  readonly id: string;
  readonly organization_id: string;
  readonly order_id: string;
  readonly owner_user_id: string | null;
  readonly owner_group_id: string | null;
  readonly version: string;
  readonly created_by: string;
  readonly created_at: string;
  readonly updated_by: string;
  readonly updated_at: string;
  readonly order_no: string;
  readonly order_owner_user_id: string;
  readonly order_business_group_id: string | null;
  readonly owner_label: string | null;
  readonly owner_group_label: string | null;
  readonly owner_group_status: string | null;
  readonly created_by_label: string;
  readonly updated_by_label: string;
}

interface DeliveryExceptionRow extends QueryResultRow {
  readonly id: string;
  readonly category: string;
  readonly severity: string;
  readonly summary: string;
  readonly details: string | null;
  readonly status: string;
  readonly resolution: string | null;
  readonly opened_at: string;
  readonly resolved_at: string | null;
}

interface VisibleUserRow extends QueryResultRow {
  readonly id: string;
}

interface DeliveryActivityRow extends QueryResultRow {
  readonly id: string;
  readonly event_type: string;
  readonly actor_user_id: string | null;
  readonly actor_label: string | null;
  readonly request_id: string;
  readonly occurred_at: string;
  readonly reason: string | null;
  readonly note: string | null;
}

interface ActivityCursor { readonly occurredAt: string; readonly id: string; }

const EXCEPTION_CATEGORIES = new Set(['DELAY', 'DAMAGE', 'CUSTOMS', 'DOCUMENTATION', 'CARRIER', 'OTHER']);
const EXCEPTION_MUTABLE_STATUSES = new Set(['IN_PROGRESS', 'BLOCKED']);
const UTC_TEXT = `YYYY-MM-DD"T"HH24:MI:SS.US"Z"`;
const DELIVERY_EVENT_ACTIVITY_TYPES = ['DELIVERY_STARTED', 'DELIVERY_MILESTONE_COMPLETED'] as const;
const DELIVERY_AUDIT_ACTIVITY_ACTIONS = ['delivery.plan.updated', 'delivery.exception.reported', 'delivery.exception.resolved', 'delivery.milestone.skipped'] as const;
const ACTIVITY_TYPES = [
  ...DELIVERY_EVENT_ACTIVITY_TYPES,
  'DELIVERY_PLAN_UPDATED',
  'DELIVERY_EXCEPTION_REPORTED',
  'DELIVERY_EXCEPTION_RESOLVED',
  'DELIVERY_MILESTONE_SKIPPED',
] as const;
const ACTIVITY_SORTS = new Set(['-occurredAt,-id', 'occurredAt,id']);
const DEFAULT_ACTIVITY_SORT = '-occurredAt,-id';
const PROCESS_PRIVATE_ACTIVITY_CURSOR_SECRET = randomBytes(32).toString('base64url');

export class PostgresDeliveryReadStore implements DeliveryReadStore {
  constructor(private readonly pool: Pool, private readonly files?: FilesService) {
    if (pool === null || typeof pool !== 'object' || typeof pool.connect !== 'function') throw internalError();
  }

  async getDelivery(principal: AuthorizationPrincipal, deliveryId: string): Promise<DeliveryDetailApi | undefined> {
    return this.readDelivery(principal, { deliveryId }, undefined, 'delivery.read', true, true, true);
  }

  async getOrderDelivery(principal: AuthorizationPrincipal, orderId: string): Promise<DeliveryDetailApi | undefined> {
    return this.readDelivery(principal, { orderId }, undefined, 'delivery.read', false, false, true);
  }

  async getDeliveryForUpdate(client: PoolClient, principal: AuthorizationPrincipal, deliveryId: string): Promise<DeliveryDetailApi | undefined> {
    return this.readDelivery(principal, { deliveryId }, client, 'delivery.update');
  }

  async getDeliveryForProgressCommand(client: PoolClient, principal: AuthorizationPrincipal, deliveryId: string): Promise<DeliveryDetailApi | undefined> {
    return this.readDelivery(principal, { deliveryId }, client, 'delivery.progress', false, false, true);
  }

  async getDeliveryForExceptionCommand(client: PoolClient, principal: AuthorizationPrincipal, deliveryId: string): Promise<DeliveryDetailApi | undefined> {
    return this.readDelivery(principal, { deliveryId }, client, 'delivery.exception', false, true);
  }

  private async readDelivery(
    principal: AuthorizationPrincipal,
    selector: { readonly deliveryId?: string; readonly orderId?: string },
    existingClient?: PoolClient,
    permission = 'delivery.read',
    includeUpdateCapability = false,
    includeExceptionCapabilities = false,
    includeProgressCapabilities = false,
  ): Promise<DeliveryDetailApi | undefined> {
    const scope = buildScopePredicate(principal, {
      organizationColumn: 'd.organization_id',
      ownerColumn: 'd.owner_user_id',
      groupColumn: 'd.owner_group_id',
    }, 'DELIVERY');
    if (scope.sql === '1 = 0' || scope.sql === '1=0') return undefined;

    const ownsClient = existingClient === undefined;
    const client = existingClient ?? await this.pool.connect();
    let transactionOpen = false;
    try {
      if (ownsClient) {
        await client.query('BEGIN');
        transactionOpen = true;
        await client.query("SET LOCAL statement_timeout = '5s'");
      }

      const selectorValue = selector.deliveryId ?? selector.orderId;
      if (selectorValue === undefined) throw internalError();
      const selectorColumn = selector.deliveryId === undefined ? 'd.order_id' : 'd.id';
      const scoped = await client.query<ScopedDeliveryRow>(
        `SELECT d.id::text AS id,d.organization_id::text AS organization_id,
                d.owner_user_id::text AS owner_user_id,d.owner_group_id::text AS owner_group_id
           FROM operations.delivery d
          WHERE ${scope.sql} AND ${selectorColumn}=$${scope.params.length + 1}::uuid
          LIMIT 1`,
        [...scope.params, selectorValue],
      );
      const scopedRow = scoped.rows[0];
      if (scopedRow === undefined) {
        return await finish(client, () => { transactionOpen = false; }, ownsClient);
      }

      if (selector.orderId !== undefined) {
        const orderContextResult = await client.query<OrderVisibilityRow>(
          `SELECT o.owner_user_id::text AS owner_user_id,o.business_group_id::text AS business_group_id
             FROM orders.order_header o
            WHERE o.organization_id=$1::uuid AND o.id=$2::uuid`,
          [principal.organizationId, selector.orderId],
        );
        const orderContext = orderContextResult.rows[0];
        if (orderContext === undefined || !authorize(principal, 'order.read', {
          organizationId: principal.organizationId,
          resourceType: 'ORDER',
          ...(orderContext.owner_user_id === null ? {} : { ownerUserId: orderContext.owner_user_id }),
          ...(orderContext.business_group_id === null ? {} : { businessGroupId: orderContext.business_group_id }),
        })) return await finish(client, () => { transactionOpen = false; }, ownsClient);
      }

      // The protected reader owns the canonical aggregate decoding and locks the
      // parent row. All remaining response facts stay on this client and inside
      // the same short transaction until the projection is complete.
      const deliveryId = scopedRow.id;
      const snapshot = await new PostgresDeliverySnapshotReader(client).load(principal.organizationId, deliveryId);
      if (snapshot === undefined) return await finish(client, () => { transactionOpen = false; }, ownsClient);
      if (!authorize(principal, permission, deliveryResource(snapshot))) {
        return await finish(client, () => { transactionOpen = false; }, ownsClient);
      }

      const projectionResult = await client.query<DeliveryProjectionRow>(
        `SELECT d.id::text AS id,d.organization_id::text AS organization_id,d.order_id::text AS order_id,
                d.owner_user_id::text AS owner_user_id,d.owner_group_id::text AS owner_group_id,
                d.version::text AS version,d.created_by::text AS created_by,
                to_char(d.created_at AT TIME ZONE 'UTC','${UTC_TEXT}') AS created_at,
                d.updated_by::text AS updated_by,
                to_char(d.updated_at AT TIME ZONE 'UTC','${UTC_TEXT}') AS updated_at,
                o.order_no,o.owner_user_id::text AS order_owner_user_id,
                o.business_group_id::text AS order_business_group_id,
                owner.display_name AS owner_label,g.name AS owner_group_label,g.status AS owner_group_status,
                creator.display_name AS created_by_label,updater.display_name AS updated_by_label
           FROM operations.delivery d
           JOIN orders.order_header o ON o.organization_id=d.organization_id AND o.id=d.order_id
           LEFT JOIN iam.user_account owner ON owner.organization_id=d.organization_id AND owner.id=d.owner_user_id
           LEFT JOIN org.business_group g ON g.organization_id=d.organization_id AND g.id=d.owner_group_id
           JOIN iam.user_account creator ON creator.organization_id=d.organization_id AND creator.id=d.created_by
           JOIN iam.user_account updater ON updater.organization_id=d.organization_id AND updater.id=d.updated_by
          WHERE d.organization_id=$1::uuid AND d.id=$2::uuid`,
        [principal.organizationId, deliveryId],
      );
      const row = projectionResult.rows[0];
      if (row === undefined || row.organization_id !== principal.organizationId || row.id !== snapshot.id || row.order_id !== snapshot.orderId) {
        throw internalError();
      }
      const version = Number(row.version);
      if (!Number.isSafeInteger(version) || version !== snapshot.version) throw internalError();

      const orderVisible = authorize(principal, 'order.read', {
        organizationId: row.organization_id,
        resourceType: 'ORDER',
        ownerUserId: row.order_owner_user_id,
        ...(row.order_business_group_id === null ? {} : { businessGroupId: row.order_business_group_id }),
      });
      if (selector.orderId !== undefined && (!orderVisible || row.order_id !== selector.orderId)) {
        return await finish(client, () => { transactionOpen = false; }, ownsClient);
      }

      const exceptionResult = await client.query<DeliveryExceptionRow>(
        `SELECT id::text AS id,category,severity,summary,details,status,resolution,
                to_char(reported_at AT TIME ZONE 'UTC','${UTC_TEXT}') AS opened_at,
                to_char(resolved_at AT TIME ZONE 'UTC','${UTC_TEXT}') AS resolved_at
           FROM operations.delivery_exception
          WHERE organization_id=$1::uuid AND delivery_id=$2::uuid AND status='OPEN'
          ORDER BY reported_at ASC,id ASC`,
        [principal.organizationId, deliveryId],
      );
      const openExceptions = projectOpenExceptions(snapshot, exceptionResult.rows);
      let evidence: DeliveryDetailApi['evidence'] = [];
      if (this.files !== undefined) {
        const projected = await this.files.listDeliveryEvidence(client, principal, [{ id: deliveryId, ownerUserId: row.owner_user_id, ownerGroupId: row.owner_group_id }]);
        evidence = (projected.get(deliveryId) ?? []) as DeliveryDetailApi['evidence'];
      } else {
        // Preserve the established GET fail-closed behavior for legacy providers
        // that do not yet wire the approved live file resolver.
        const evidenceResult = await client.query(
          `SELECT 1 FROM files.file_link WHERE organization_id=$1::uuid AND resource_type='DELIVERY' AND resource_id=$2::uuid LIMIT 1`,
          [principal.organizationId, deliveryId],
        );
        if (evidenceResult.rowCount !== 0) throw internalError();
      }

      const actorIds = [row.owner_user_id, row.created_by, row.updated_by].filter((id): id is string => id !== null);
      const visibleUsers = await visibleUserIds(client, principal, actorIds);
      const owner = row.owner_user_id === null
        ? null
        : principalReference(row.owner_user_id, row.owner_label, visibleUsers);
      const ownerGroup = canReadGroup(principal, row.owner_group_id, row.owner_group_status)
        ? visiblePrincipal(row.owner_group_id, row.owner_group_label)
        : redactedPrincipal();
      const order = orderVisible
        ? { visibility: 'VISIBLE' as const, type: 'ORDER' as const, id: row.order_id, label: boundedText(row.order_no, 256), href: `/api/v2/orders/${row.order_id}` }
        : { visibility: 'REDACTED' as const, type: 'ORDER' as const, id: null, label: null, href: null };
      const capabilities: DeliveryDetailApi['capabilities'][number][] = ['delivery.readActivity'];
      const allowedTransitions: DeliveryDetailApi['allowedTransitions'][number][] = [];
      if (includeUpdateCapability && authorize(principal, 'delivery.update', deliveryResource(snapshot))) {
        capabilities.push('delivery.update');
      }
      if (includeExceptionCapabilities && EXCEPTION_MUTABLE_STATUSES.has(snapshot.status)
        && authorize(principal, 'delivery.exception', deliveryResource(snapshot))) {
        if (openExceptions.length < 100) capabilities.push('delivery.reportException');
        if (openExceptions.length > 0) capabilities.push('delivery.resolveException');
      }
      if (includeProgressCapabilities && authorize(principal, 'delivery.progress', deliveryResource(snapshot))
        && snapshot.status !== 'BLOCKED'
        && !snapshot.exceptions.some((item) => item.status === 'OPEN' && (item.severity === 'HIGH' || item.severity === 'CRITICAL'))) {
        if (snapshot.status === 'PLANNED') {
          capabilities.push('delivery.start');
          allowedTransitions.push({ action: 'START', operationId: 'startDeliveryV2', targetStatus: 'IN_PROGRESS', targetMilestone: null, requirements: { reason: false, note: false, evidence: false } });
        } else if (snapshot.status === 'IN_PROGRESS') {
          const next = snapshot.milestones.find((item) => item.status === 'PENDING');
          if (next !== undefined) {
            capabilities.push('delivery.completeMilestone');
            allowedTransitions.push({ action: 'COMPLETE_MILESTONE', operationId: 'completeDeliveryMilestoneV2', targetStatus: next.code === 'RECEIVED' ? 'COMPLETED' : 'IN_PROGRESS', targetMilestone: next.code, requirements: { reason: false, note: false, evidence: false } });
            if (next.code === 'SHIPPED' || next.code === 'ARRIVED_PORT') {
              capabilities.push('delivery.skipMilestone');
              allowedTransitions.push({ action: 'SKIP_MILESTONE', operationId: 'skipDeliveryMilestoneV2', targetStatus: 'IN_PROGRESS', targetMilestone: next.code, requirements: { reason: true, note: false, evidence: false } });
            }
          }
        }
      }

      const body: DeliveryDetailApi = {
        id: snapshot.id,
        organizationId: snapshot.organizationId,
        order,
        owner,
        ownerGroup,
        status: snapshot.status,
        currentMilestone: snapshot.currentMilestone,
        milestones: projectMilestones(snapshot),
        openExceptions,
        evidence,
        capabilities,
        allowedTransitions,
        audit: {
          createdBy: principalReference(row.created_by, row.created_by_label, visibleUsers),
          createdAt: requiredTimestamp(row.created_at),
          updatedBy: principalReference(row.updated_by, row.updated_by_label, visibleUsers),
          updatedAt: requiredTimestamp(row.updated_at),
        },
        version: snapshot.version,
      };
      if (ownsClient) {
        await client.query('COMMIT');
        transactionOpen = false;
      }
      return body;
    } catch (error) {
      if (ownsClient && transactionOpen) await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      if (ownsClient) client.release();
    }
  }

  async listDeliveryActivity(principal: AuthorizationPrincipal, deliveryId: string, query: DeliveryActivityQuery): Promise<DeliveryActivityPageApi | undefined> {
    const size = query.size ?? 20;
    const sort = query.sort ?? DEFAULT_ACTIVITY_SORT;
    if (!Number.isInteger(size) || size < 1 || size > 100 || !ACTIVITY_SORTS.has(sort)) throw new DomainProblemError('VALIDATION_FAILED', 400);
    const scope = buildScopePredicate(principal, {
      organizationColumn: 'd.organization_id', ownerColumn: 'd.owner_user_id', groupColumn: 'd.owner_group_id',
    }, 'DELIVERY');
    if (scope.sql === '1 = 0' || scope.sql === '1=0') return undefined;

    const client = await this.pool.connect();
    let transactionOpen = false;
    try {
      await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
      transactionOpen = true;
      await client.query("SET LOCAL statement_timeout = '5s'");
      const resourceResult = await client.query<ScopedDeliveryRow>(
        `SELECT d.id::text AS id,d.organization_id::text AS organization_id,
                d.owner_user_id::text AS owner_user_id,d.owner_group_id::text AS owner_group_id
           FROM operations.delivery d
          WHERE ${scope.sql} AND d.id=$${scope.params.length + 1}::uuid
          LIMIT 1`,
        [...scope.params, deliveryId],
      );
      const resource = resourceResult.rows[0];
      if (resource === undefined || resource.organization_id !== principal.organizationId) {
        return await finish(client, () => { transactionOpen = false; });
      }
      if (!authorize(principal, 'delivery.read', {
        organizationId: resource.organization_id,
        resourceType: 'DELIVERY',
        ...(resource.owner_user_id === null ? {} : { ownerUserId: resource.owner_user_id }),
        ...(resource.owner_group_id === null ? {} : { businessGroupId: resource.owner_group_id }),
      })) return await finish(client, () => { transactionOpen = false; });

      const binding = activityCursorBinding(principal, deliveryId, sort, size);
      const cursor = query.after === undefined ? undefined : decodeActivityCursor(query.after, binding, sort);
      const values: unknown[] = [principal.organizationId, deliveryId, [...DELIVERY_EVENT_ACTIVITY_TYPES], [...DELIVERY_AUDIT_ACTIVITY_ACTIONS]];
      const conditions = ['e.organization_id=$1::uuid', 'e.delivery_id=$2::uuid', 'e.request_id IS NOT NULL'];
      if (cursor !== undefined) {
        const operator = sort === DEFAULT_ACTIVITY_SORT ? '<' : '>';
        values.push(cursor.occurredAt, cursor.id);
        const occurredAtParam = values.length - 1;
        const idParam = values.length;
        conditions.push(`(e.created_at ${operator} $${occurredAtParam}::timestamptz OR (e.created_at=$${occurredAtParam}::timestamptz AND e.id ${operator} $${idParam}::uuid))`);
      }
      values.push(size + 1);
      const result = await client.query<DeliveryActivityRow>(
        `SELECT e.id::text AS id,e.event_type,e.actor_user_id::text AS actor_user_id,
                u.display_name AS actor_label,e.request_id::text AS request_id,
                to_char(e.created_at AT TIME ZONE 'UTC','${UTC_TEXT}') AS occurred_at,e.reason,e.note
           FROM (
             SELECT de.organization_id,de.delivery_id,de.id,de.event_type,de.actor_user_id,de.request_id,de.created_at,
                    NULL::text AS reason,
                    (SELECT ae.after_summary->>'note' FROM audit.audit_event ae
                      WHERE ae.organization_id=de.organization_id AND ae.resource_type='DELIVERY'
                        AND ae.resource_id=de.delivery_id
                        AND (
                          ae.after_summary->>'deliveryEventId'=de.id::text
                          OR (ae.after_summary->>'deliveryEventId' IS NULL AND ae.request_id=de.request_id AND ae.trace_id=de.trace_id)
                        )
                        AND ae.action IN ('delivery.started','delivery.milestone.completed')
                        AND ae.outcome='SUCCEEDED'
                      ORDER BY (ae.after_summary->>'deliveryEventId'=de.id::text) DESC NULLS LAST,ae.created_at DESC,ae.id DESC LIMIT 1) AS note
               FROM operations.delivery_event de
              WHERE de.organization_id=$1::uuid AND de.delivery_id=$2::uuid
                AND de.request_id IS NOT NULL AND de.event_type=ANY($3::text[])
             UNION ALL
             SELECT ae.organization_id,ae.resource_id AS delivery_id,ae.id,
                    CASE ae.action
                      WHEN 'delivery.plan.updated' THEN 'DELIVERY_PLAN_UPDATED'
                      WHEN 'delivery.exception.reported' THEN 'DELIVERY_EXCEPTION_REPORTED'
                      WHEN 'delivery.exception.resolved' THEN 'DELIVERY_EXCEPTION_RESOLVED'
                      WHEN 'delivery.milestone.skipped' THEN 'DELIVERY_MILESTONE_SKIPPED'
                    END::text,
                    ae.actor_user_id,ae.request_id,ae.created_at,
                    ae.after_summary->>'reason' AS reason,ae.after_summary->>'note' AS note
               FROM audit.audit_event ae
              WHERE ae.organization_id=$1::uuid AND ae.resource_type='DELIVERY'
                AND ae.resource_id=$2::uuid AND ae.action=ANY($4::text[])
                AND ae.outcome='SUCCEEDED' AND ae.request_id IS NOT NULL
           ) e
           LEFT JOIN iam.user_account u ON u.organization_id=e.organization_id AND u.id=e.actor_user_id
          WHERE ${conditions.join(' AND ')}
          ORDER BY e.created_at ${sort === DEFAULT_ACTIVITY_SORT ? 'DESC' : 'ASC'},e.id ${sort === DEFAULT_ACTIVITY_SORT ? 'DESC' : 'ASC'}
          LIMIT $${values.length}`,
        values,
      );
      const rows = result.rows.slice(0, size);
      const actorIds = rows.map(({ actor_user_id }) => actor_user_id).filter((id): id is string => id !== null);
      const visibleUsers = await visibleUserIds(client, principal, actorIds);
      const data = rows.map((row) => projectActivity(row, visibleUsers));
      const hasNext = result.rows.length > size;
      const last = rows.at(-1);
      const nextCursor = hasNext && last !== undefined ? encodeActivityCursor(binding, sort, last.occurred_at, last.id) : null;
      await client.query('COMMIT');
      transactionOpen = false;
      return { data, page: { hasNext, nextCursor } };
    } catch (error) {
      if (transactionOpen) await client.query('ROLLBACK').catch(() => undefined);
      if (error instanceof DomainProblemError) throw error;
      throw internalError();
    } finally {
      client.release();
    }
  }
}

async function finish(client: PoolClient, afterCommit: () => void, ownsClient = true): Promise<undefined> {
  if (ownsClient) {
    await client.query('COMMIT');
    afterCommit();
  }
  return undefined;
}

function deliveryResource(snapshot: DeliverySnapshot) {
  return {
    organizationId: snapshot.organizationId,
    resourceType: 'DELIVERY',
    ...(snapshot.ownerUserId === null ? {} : { ownerUserId: snapshot.ownerUserId }),
    ...(snapshot.ownerGroupId === null ? {} : { businessGroupId: snapshot.ownerGroupId }),
  };
}

function projectOpenExceptions(snapshot: DeliverySnapshot, rows: readonly DeliveryExceptionRow[]): DeliveryOpenExceptionApi[] {
  const expected = new Map(snapshot.exceptions.filter((item) => item.status === 'OPEN').map((item) => [item.id, item]));
  if (rows.length !== expected.size || rows.length > 100) throw internalError();
  return rows.map((row) => {
    if (!isExceptionCategory(row.category)) throw internalError();
    const fact = expected.get(row.id);
    if (fact === undefined || row.status !== 'OPEN' || fact.category !== row.category || fact.severity !== row.severity
      || fact.summary !== row.summary || fact.resolution !== row.resolution) {
      throw internalError();
    }
    boundedText(row.summary, 256);
    nullableBoundedText(row.details, 4096);
    nullableBoundedText(row.resolution, 2048);
    return {
      id: row.id,
      category: row.category,
      severity: fact.severity,
      summary: row.summary,
      details: row.details,
      status: 'OPEN',
      resolution: row.resolution,
      openedAt: requiredTimestamp(row.opened_at),
      resolvedAt: nullableTimestamp(row.resolved_at),
    };
  });
}

function projectMilestones(snapshot: DeliverySnapshot): DeliveryMilestoneApi[] {
  if (snapshot.milestones.length !== 4) throw internalError();
  return snapshot.milestones.map(({ code, status, plannedAt, actualAt, location, note }) => ({
    code,
    status,
    plannedAt,
    actualAt,
    location: nullableLengthText(location, 256),
    note: nullableLengthText(note, 2048),
  }));
}

function isExceptionCategory(value: string): value is DeliveryOpenExceptionApi['category'] {
  return EXCEPTION_CATEGORIES.has(value);
}

export async function visibleUserIds(client: PoolClient, principal: AuthorizationPrincipal, userIds: readonly string[]): Promise<ReadonlySet<string>> {
  const ids = [...new Set(userIds)];
  if (ids.length === 0) return new Set();
  const scope = principal.permissions.has('user.list') ? principal.scopes.get('USER') : undefined;
  const hasUserListScope = scope?.resourceType === 'USER' && scope.scopeType !== 'OWN';
  const result = await client.query<VisibleUserRow>(
    `SELECT u.id::text AS id
       FROM iam.user_account u
      WHERE u.organization_id=$1::uuid AND u.id=ANY($2::uuid[]) AND u.status='ACTIVE'
        AND (u.id=$3::uuid OR ($4::boolean AND (
          $5::text='ALL_ORG' OR ($5::text='GROUP_SET' AND EXISTS (
            SELECT 1 FROM org.membership m
             WHERE m.organization_id=u.organization_id AND m.user_id=u.id AND m.status='ACTIVE'
               AND m.valid_from<=clock_timestamp() AND (m.valid_to IS NULL OR m.valid_to>clock_timestamp())
               AND m.business_group_id=ANY($6::uuid[])
          ))
        )))`,
    [principal.organizationId, ids, principal.userId, hasUserListScope, hasUserListScope ? scope?.scopeType : null, hasUserListScope ? scope?.groupIds ?? [] : []],
  );
  return new Set(result.rows.map((row) => row.id));
}

function projectActivity(row: DeliveryActivityRow, visibleUsers: ReadonlySet<string>): DeliveryActivityPageApi['data'][number] {
  if (!ACTIVITY_TYPES.includes(row.event_type as typeof ACTIVITY_TYPES[number])
    || !isUuid(row.id) || !isUuid(row.request_id) || !isDatabaseTimestamp(row.occurred_at)
    || (row.actor_user_id !== null && !isUuid(row.actor_user_id))) throw internalError();
  const actorVisible = row.actor_user_id !== null && visibleUsers.has(row.actor_user_id);
  return {
    id: row.id,
    action: row.event_type,
    actor: actorVisible
      ? { visibility: 'VISIBLE', id: row.actor_user_id!, label: row.actor_label === null ? row.actor_user_id! : boundedText(row.actor_label, 256) }
      : { visibility: 'REDACTED', id: null, label: null },
    reason: nullableBoundedText(row.reason, 2048),
    note: nullableLengthText(row.note, 2048),
    occurredAt: row.occurred_at,
    requestId: row.request_id,
  };
}

function activityCursorBinding(principal: AuthorizationPrincipal, deliveryId: string, sort: string, pageSize: number): Record<string, unknown> {
  const normalizedScopes = [...principal.scopes.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, scope]) => [key, scope.resourceType, scope.scopeType, [...scope.groupIds].map(canonicalUuid).sort()]);
  return {
    version: 2,
    operation: 'listDeliveryActivityV2',
    resource: 'DELIVERIES',
    organization: canonicalUuid(principal.organizationId),
    actor: canonicalUuid(principal.userId),
    scopeFingerprint: createHash('sha256').update(JSON.stringify(normalizedScopes)).digest('hex'),
    authzVersion: principal.authzVersion,
    sort,
    filters: { deliveryId: canonicalUuid(deliveryId) },
    pageSize,
  };
}

function encodeActivityCursor(binding: Record<string, unknown>, sort: string, occurredAt: string, id: string): string {
  const payload = JSON.stringify({ ...binding, sort, lastTuple: { occurredAt, id: canonicalUuid(id) } });
  const encoded = Buffer.from(payload, 'utf8').toString('base64url');
  const signature = createHmac('sha256', cursorSecret()).update(encoded).digest('base64url');
  return `v2.${encoded}.${signature}`;
}

function decodeActivityCursor(cursor: string, binding: Record<string, unknown>, sort: string): ActivityCursor {
  const match = /^v2\.([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)$/.exec(cursor);
  if (match === null || createHmac('sha256', cursorSecret()).update(match[1]!).digest('base64url') !== match[2]) throw invalidDeliveryCursor();
  try {
    const parsed = JSON.parse(Buffer.from(match[1]!, 'base64url').toString('utf8')) as Record<string, unknown>;
    if (!Object.entries(binding).every(([key, value]) => JSON.stringify(parsed[key]) === JSON.stringify(value)) || parsed.sort !== sort) throw invalidDeliveryCursor();
    const tuple = parsed.lastTuple;
    if (tuple === null || typeof tuple !== 'object' || Array.isArray(tuple)) throw invalidDeliveryCursor();
    const lastTuple = tuple as Record<string, unknown>;
    if (typeof lastTuple.occurredAt !== 'string' || !isDatabaseTimestamp(lastTuple.occurredAt)
      || typeof lastTuple.id !== 'string' || !isUuid(lastTuple.id)) throw invalidDeliveryCursor();
    return { occurredAt: lastTuple.occurredAt, id: canonicalUuid(lastTuple.id) };
  } catch (error) {
    if (error instanceof DomainProblemError) throw error;
    throw invalidDeliveryCursor();
  }
}


function cursorSecret(): string {
  const configured = process.env.V2_CURSOR_SECRET;
  return configured === undefined || configured.trim() === '' ? PROCESS_PRIVATE_ACTIVITY_CURSOR_SECRET : configured;
}
function canonicalUuid(value: string): string { return value.toLowerCase(); }
function isUuid(value: string): boolean { return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value); }
function isDatabaseTimestamp(value: string): boolean { return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/.test(value) && !Number.isNaN(Date.parse(value)); }

function canReadGroup(principal: AuthorizationPrincipal, groupId: string | null, groupStatus: string | null): boolean {
  if (groupId === null || groupStatus !== 'ACTIVE' || !principal.permissions.has('organization.tree.read')) return false;
  const scope = principal.scopes.get('ORGANIZATION');
  if (scope === undefined || scope.resourceType !== 'ORGANIZATION' || scope.scopeType === 'OWN') return false;
  return scope.scopeType === 'ALL_ORG' || scope.groupIds.includes(groupId);
}

function principalReference(id: string, label: string | null, visibleUsers: ReadonlySet<string>): ScopedPrincipalReferenceApi {
  return visibleUsers.has(id) ? visiblePrincipal(id, label) : redactedPrincipal();
}

function visiblePrincipal(id: string | null, label: string | null): ScopedPrincipalReferenceApi {
  if (id === null || typeof label !== 'string' || label.trim() === '' || label.length > 256) throw internalError();
  return { visibility: 'VISIBLE', id, label };
}

function boundedText(value: string, maxLength: number): string {
  if (typeof value !== 'string' || value.trim() === '' || Array.from(value).length > maxLength) throw internalError();
  return value;
}

function nullableBoundedText(value: string | null, maxLength: number): string | null {
  return value === null ? null : boundedText(value, maxLength);
}

function nullableLengthText(value: string | null, maxLength: number): string | null {
  if (value === null) return null;
  const length = typeof value === 'string' ? Array.from(value).length : 0;
  if (length < 1 || length > maxLength) throw internalError();
  return value;
}

function redactedPrincipal(): ScopedPrincipalReferenceApi {
  return { visibility: 'REDACTED', id: null, label: null };
}

function requiredTimestamp(value: string): string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/.test(value) || Number.isNaN(Date.parse(value))) throw internalError();
  return value;
}

function nullableTimestamp(value: string | null): string | null {
  return value === null ? null : requiredTimestamp(value);
}
