import type { Pool, PoolClient, QueryResultRow } from 'pg';
import { DomainProblemError } from '../../../../common/http/domain-error.js';
import { authorize, buildScopePredicate, type AuthorizationPrincipal } from '../../../identity/domain/authz.js';
import { PostgresDeliverySnapshotReader } from './postgres-delivery-snapshot.reader.js';
import type { DeliverySnapshot } from '../domain/delivery.js';
import type { DeliveryDetailApi, DeliveryMilestoneApi, DeliveryOpenExceptionApi, DeliveryReadStore, ScopedPrincipalReferenceApi } from '../application/delivery-read.ports.js';

interface ScopedDeliveryRow extends QueryResultRow {
  readonly id: string;
  readonly organization_id: string;
  readonly owner_user_id: string | null;
  readonly owner_group_id: string | null;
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

const EXCEPTION_CATEGORIES = new Set(['DELAY', 'DAMAGE', 'CUSTOMS', 'DOCUMENTATION', 'CARRIER', 'OTHER']);
const UTC_TEXT = `YYYY-MM-DD"T"HH24:MI:SS.US"Z"`;

export class PostgresDeliveryReadStore implements DeliveryReadStore {
  constructor(private readonly pool: Pool) {
    if (pool === null || typeof pool !== 'object' || typeof pool.connect !== 'function') throw internalError();
  }

  async getDelivery(principal: AuthorizationPrincipal, deliveryId: string): Promise<DeliveryDetailApi | undefined> {
    const scope = buildScopePredicate(principal, {
      organizationColumn: 'd.organization_id',
      ownerColumn: 'd.owner_user_id',
      groupColumn: 'd.owner_group_id',
    }, 'DELIVERY');
    if (scope.sql === '1 = 0' || scope.sql === '1=0') return undefined;

    const client = await this.pool.connect();
    let transactionOpen = false;
    try {
      await client.query('BEGIN');
      transactionOpen = true;
      await client.query("SET LOCAL statement_timeout = '5s'");

      const scoped = await client.query<ScopedDeliveryRow>(
        `SELECT d.id::text AS id,d.organization_id::text AS organization_id,
                d.owner_user_id::text AS owner_user_id,d.owner_group_id::text AS owner_group_id
           FROM operations.delivery d
          WHERE ${scope.sql} AND d.id=$${scope.params.length + 1}::uuid
          LIMIT 1`,
        [...scope.params, deliveryId],
      );
      const scopedRow = scoped.rows[0];
      if (scopedRow === undefined) return await finish(client, () => { transactionOpen = false; });

      // The protected reader owns the canonical aggregate decoding and locks the
      // parent row. All remaining response facts stay on this client and inside
      // the same short transaction until the projection is complete.
      const snapshot = await new PostgresDeliverySnapshotReader(client).load(principal.organizationId, deliveryId);
      if (snapshot === undefined) return await finish(client, () => { transactionOpen = false; });
      if (!authorize(principal, 'delivery.read', deliveryResource(snapshot))) {
        return await finish(client, () => { transactionOpen = false; });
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
      // Files currently has no approved Delivery live-read resolver. Fail closed
      // for an evidence-bearing resource rather than silently omitting links.
      const evidenceResult = await client.query(
        `SELECT 1 FROM files.file_link WHERE organization_id=$1::uuid AND resource_type='DELIVERY' AND resource_id=$2::uuid LIMIT 1`,
        [principal.organizationId, deliveryId],
      );
      if (evidenceResult.rowCount !== 0) throw internalError();

      const actorIds = [row.owner_user_id, row.created_by, row.updated_by].filter((id): id is string => id !== null);
      const visibleUsers = await visibleUserIds(client, principal, actorIds);
      const owner = row.owner_user_id === null
        ? null
        : principalReference(row.owner_user_id, row.owner_label, visibleUsers);
      const ownerGroup = canReadGroup(principal, row.owner_group_id, row.owner_group_status)
        ? visiblePrincipal(row.owner_group_id, row.owner_group_label)
        : redactedPrincipal();
      const orderVisible = authorize(principal, 'order.read', {
        organizationId: row.organization_id,
        resourceType: 'ORDER',
        ownerUserId: row.order_owner_user_id,
        ...(row.order_business_group_id === null ? {} : { businessGroupId: row.order_business_group_id }),
      });
      const order = orderVisible
        ? { visibility: 'VISIBLE' as const, type: 'ORDER' as const, id: row.order_id, label: boundedText(row.order_no, 256), href: `/api/v2/orders/${row.order_id}` }
        : { visibility: 'REDACTED' as const, type: 'ORDER' as const, id: null, label: null, href: null };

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
        evidence: [],
        // This slice installs only the read route. No Delivery mutation route is
        // registered here, so advertising mutation capabilities would be false.
        capabilities: [],
        allowedTransitions: [],
        audit: {
          createdBy: principalReference(row.created_by, row.created_by_label, visibleUsers),
          createdAt: requiredTimestamp(row.created_at),
          updatedBy: principalReference(row.updated_by, row.updated_by_label, visibleUsers),
          updatedAt: requiredTimestamp(row.updated_at),
        },
        version: snapshot.version,
      };
      await client.query('COMMIT');
      transactionOpen = false;
      return body;
    } catch (error) {
      if (transactionOpen) await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }
}

async function finish(client: PoolClient, afterCommit: () => void): Promise<undefined> {
  await client.query('COMMIT');
  afterCommit();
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
    location: nullableBoundedText(location, 256),
    note: nullableBoundedText(note, 2048),
  }));
}

function isExceptionCategory(value: string): value is DeliveryOpenExceptionApi['category'] {
  return EXCEPTION_CATEGORIES.has(value);
}

async function visibleUserIds(client: PoolClient, principal: AuthorizationPrincipal, userIds: readonly string[]): Promise<ReadonlySet<string>> {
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
  if (typeof value !== 'string' || value.trim() === '' || value.length > maxLength) throw internalError();
  return value;
}

function nullableBoundedText(value: string | null, maxLength: number): string | null {
  return value === null ? null : boundedText(value, maxLength);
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

function internalError(): DomainProblemError {
  return new DomainProblemError('INTERNAL_ERROR', 500);
}
