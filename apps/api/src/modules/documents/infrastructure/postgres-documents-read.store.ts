import type { Pool, PoolClient, QueryResultRow } from 'pg';
import { DomainProblemError } from '../../../common/http/domain-error.js';
import { authorize, buildScopePredicate, type AuthorizationPrincipal } from '../../identity/domain/authz.js';
import { makeDocumentCursor, verifyDocumentCursor, type DocumentReadFilters, type DocumentReadStore, type OrderDocumentReadFilters } from '../application/documents-read.js';

interface DocumentRow extends QueryResultRow {
  id: string; organization_id: string; order_id: string; document_id: string; document_type: string; status: string; version_row_id: string | null;
  owner_user_id: string | null; owner_group_id: string | null; current_version_id: string | null;
  document_number: string | null; version: string; created_by: string; updated_by: string;
  created_at: string; updated_at: string; version_no: number | null; version_status: string | null;
  version_created_at: string | null; version_created_by: string | null; version_creator_label: string | null;
  snapshot: unknown; content_hash: string | null; render_status: string | null; review_outcome: string | null;
  latest_attempt_no: number | null; latest_attempt_status: string | null; latest_file_id: string | null; latest_error_code: string | null;
  has_version_file_link: boolean; has_orphan_file_link: boolean;
  owner_label: string | null; creator_label: string | null; updater_label: string | null;
}
interface RelationRow extends QueryResultRow { id: string; from_document_id: string; to_document_id: string; projected_document_id: string; relation_type: string; related_type: string; related_status: string }
interface ActivityRow extends QueryResultRow { id: string | null; command: string | null; actor_user_id: string | null; actor_label: string | null; reason: string | null; occurred_at: string | null; request_id: string | null }

const UTC = `YYYY-MM-DD"T"HH24:MI:SS.US"Z"`;
const FILTER_COLUMNS: Record<string, string> = {
  types: 'd.document_type', statuses: 'd.status', renderStatuses: 'v.render_status', orderIds: 'd.order_id', ownerIds: 'd.owner_user_id',
};
const LIST_SORT: Record<string, { order: string; value: string; type: string }> = {
  '-updatedAt,-id': { order: 'd.updated_at DESC,d.id DESC', value: 'd.updated_at', type: 'timestamptz' }, 'updatedAt,id': { order: 'd.updated_at ASC,d.id ASC', value: 'd.updated_at', type: 'timestamptz' },
  'title,id': { order: "COALESCE(v.snapshot->>'title','') COLLATE \"C\" ASC,d.id ASC", value: "COALESCE(v.snapshot->>'title','') COLLATE \"C\"", type: 'text' }, '-title,-id': { order: "COALESCE(v.snapshot->>'title','') COLLATE \"C\" DESC,d.id DESC", value: "COALESCE(v.snapshot->>'title','') COLLATE \"C\"", type: 'text' },
  'documentType,id': { order: 'd.document_type COLLATE "C" ASC,d.id ASC', value: 'd.document_type COLLATE "C"', type: 'text' }, '-documentType,-id': { order: 'd.document_type COLLATE "C" DESC,d.id DESC', value: 'd.document_type COLLATE "C"', type: 'text' },
};
const VERSION_SORT: Record<string, string> = { '-versionNo,-id': 'v.version_no DESC,v.id DESC', 'versionNo,id': 'v.version_no ASC,v.id ASC' };
const ACTIVITY_SORT: Record<string, string> = { '-occurredAt,-id': 'a.created_at DESC,a.id DESC', 'occurredAt,id': 'a.created_at ASC,a.id ASC' };
const VALID_TYPES = new Set(['QT','PI','SC','CI']);
const VALID_STATUSES = new Set(['DRAFT','REVIEW_PENDING','APPROVED','FINALIZED','ISSUED','VOIDED']);
const VALID_RENDER = new Set(['NOT_REQUESTED','QUEUED','RENDERING','SUCCEEDED','FAILED']);
const VALID_FAILURE = new Set(['TEMPLATE_UNAVAILABLE','RENDER_FAILED','FILE_SCAN_FAILED','DEPENDENCY_UNAVAILABLE']);

export class PostgresDocumentsReadStore implements DocumentReadStore {
  constructor(private readonly pool: Pool, private readonly cursorSecret: string) {
    if (pool === null || typeof pool !== 'object' || typeof pool.connect !== 'function') throw internalError();
    if (cursorSecret.length < 32) throw internalError();
  }

  async list(principal: AuthorizationPrincipal, filters: Required<Pick<DocumentReadFilters,'size'|'sort'>> & DocumentReadFilters, operation: string, filtersForCursor: object) {
    const scope = buildScopePredicate(principal, { organizationColumn: 'd.organization_id', ownerColumn: 'd.owner_user_id', groupColumn: 'd.owner_group_id' }, 'DOCUMENT');
    const sort = LIST_SORT[filters.sort]; if (!sort) invalid();
    const values: unknown[] = [...scope.params];
    const conditions = [scope.sql];
    for (const [key, column] of Object.entries(FILTER_COLUMNS)) {
      const value = filters[key as keyof DocumentReadFilters];
      if (Array.isArray(value) && value.length > 0) { values.push(value); conditions.push(`${column}=ANY($${values.length}::${key.endsWith('Ids') ? 'uuid' : 'text'}[])`); }
    }
    if (filters.updatedFrom !== undefined) { values.push(filters.updatedFrom); conditions.push(`d.updated_at >= $${values.length}::timestamptz`); }
    if (filters.updatedTo !== undefined) { values.push(filters.updatedTo); conditions.push(`d.updated_at < $${values.length}::timestamptz`); }
    const cursor = verifyDocumentCursor(filters.after, principal, operation, 'DOCUMENTS', filters.sort, filtersForCursor, filters.size, this.cursorSecret);
    if (cursor !== undefined) {
      values.push(cursor.value, cursor.id);
      conditions.push(`(${sort.value},d.id) ${filters.sort.startsWith('-') ? '<' : '>'} ($${values.length - 1}::${sort.type},$${values.length}::uuid)`);
    }
    values.push(filters.size + 1);
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query("SET LOCAL statement_timeout = '5s'");
      const result = await client.query<DocumentRow>(`${documentSelect('d')} WHERE ${conditions.join(' AND ')} ORDER BY ${sort.order} LIMIT $${values.length}`, values);
      const rows = result.rows.slice(0, filters.size);
      const relations = await this.loadRelations(client, principal, rows.map((row) => row.id));
      const data = rows.map((row) => this.project(row, principal, relations.get(row.id) ?? []));
      const last = rows.at(-1); const hasNext = result.rows.length > filters.size;
      await client.query('COMMIT');
      const cursorValue = last === undefined ? undefined : filters.sort.includes('title') ? (isRecord(last.snapshot) && typeof last.snapshot.title === 'string' ? last.snapshot.title : undefined) : filters.sort.includes('documentType') ? last.document_type : last.updated_at;
      return { data, page: { hasNext, nextCursor: hasNext && last !== undefined && cursorValue !== undefined ? makeDocumentCursor(principal, operation, 'DOCUMENTS', filters.sort, filtersForCursor, filters.size, { value: cursorValue, id: last.id }, this.cursorSecret) : null } };
    } catch (error) { await client.query('ROLLBACK').catch(() => undefined); throw error; }
    finally { client.release(); }
  }

  async listForOrder(principal: AuthorizationPrincipal, filters: OrderDocumentReadFilters, operation: string, filtersForCursor: object) {
    const orderScope = buildScopePredicate(principal, {
      organizationColumn: 'o.organization_id', ownerColumn: 'o.owner_user_id', groupColumn: 'o.business_group_id',
    }, 'ORDER');
    if (orderScope.sql === '1 = 0' || orderScope.sql === '1=0') return undefined;

    const documentScope = buildScopePredicate(principal, {
      organizationColumn: 'd.organization_id', ownerColumn: 'd.owner_user_id', groupColumn: 'd.owner_group_id',
    }, 'DOCUMENT');
    const sort = LIST_SORT[filters.sort]; if (!sort) invalid();
    const cursor = verifyDocumentCursor(filters.after, principal, operation, 'DOCUMENTS', filters.sort, filtersForCursor, filters.size, this.cursorSecret);
    const values: unknown[] = [...documentScope.params];
    const conditions = [documentScope.sql];
    values.push(filters.orderId); conditions.push(`d.order_id=$${values.length}::uuid`);
    for (const [key, column] of Object.entries(FILTER_COLUMNS)) {
      const value = filters[key as keyof DocumentReadFilters];
      if (Array.isArray(value) && value.length > 0) {
        values.push(value);
        conditions.push(`${column}=ANY($${values.length}::${key.endsWith('Ids') ? 'uuid' : 'text'}[])`);
      }
    }
    if (filters.updatedFrom !== undefined) { values.push(filters.updatedFrom); conditions.push(`d.updated_at >= $${values.length}::timestamptz`); }
    if (filters.updatedTo !== undefined) { values.push(filters.updatedTo); conditions.push(`d.updated_at < $${values.length}::timestamptz`); }
    if (cursor !== undefined) {
      values.push(cursor.value, cursor.id);
      conditions.push(`(${sort.value},d.id) ${filters.sort.startsWith('-') ? '<' : '>'} ($${values.length - 1}::${sort.type},$${values.length}::uuid)`);
    }
    values.push(filters.size + 1);

    const client = await this.pool.connect();
    try {
      await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
      await client.query("SET LOCAL statement_timeout = '5s'");
      const parent = await client.query<{ id: string }>(
        `SELECT o.id::text AS id FROM orders.order_header o WHERE ${orderScope.sql} AND o.id=$${orderScope.params.length + 1}::uuid LIMIT 1`,
        [...orderScope.params, filters.orderId],
      );
      if (parent.rows[0] === undefined) {
        await client.query('COMMIT');
        return undefined;
      }

      const result = await client.query<DocumentRow>(
        `${documentSelect('d')} WHERE ${conditions.join(' AND ')} ORDER BY ${sort.order} LIMIT $${values.length}`,
        values,
      );
      const rows = result.rows.slice(0, filters.size);
      const relations = await this.loadRelations(client, principal, rows.map((row) => row.id));
      const data = rows.map((row) => this.project(row, principal, relations.get(row.id) ?? []));
      const last = rows.at(-1); const hasNext = result.rows.length > filters.size;
      await client.query('COMMIT');
      const cursorValue = last === undefined ? undefined : filters.sort.includes('title') ? (isRecord(last.snapshot) && typeof last.snapshot.title === 'string' ? last.snapshot.title : undefined) : filters.sort.includes('documentType') ? last.document_type : last.updated_at;
      return {
        data,
        page: {
          hasNext,
          nextCursor: hasNext && last !== undefined && cursorValue !== undefined
            ? makeDocumentCursor(principal, operation, 'DOCUMENTS', filters.sort, filtersForCursor, filters.size, { value: cursorValue, id: last.id }, this.cursorSecret)
            : null,
        },
      };
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally { client.release(); }
  }

  async get(principal: AuthorizationPrincipal, id: string): Promise<Record<string, unknown> | undefined> {
    const scope = buildScopePredicate(principal, { organizationColumn: 'd.organization_id', ownerColumn: 'd.owner_user_id', groupColumn: 'd.owner_group_id' }, 'DOCUMENT');
    if (scope.sql === '1 = 0' || scope.sql === '1=0') return undefined;
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN'); await client.query("SET LOCAL statement_timeout = '5s'");
      const result = await client.query<DocumentRow>(`${documentSelect('d')} WHERE ${scope.sql} AND d.id=$${scope.params.length + 1}::uuid LIMIT 1`, [...scope.params, id]);
      const row = result.rows[0];
      if (row === undefined) { await client.query('COMMIT'); return undefined; }
      const relations = await this.loadRelations(client, principal, [id]);
      const projected = this.project(row, principal, relations.get(id) ?? []);
      await client.query('COMMIT'); return projected;
    } catch (error) { await client.query('ROLLBACK').catch(() => undefined); throw error; }
    finally { client.release(); }
  }

  async versions(principal: AuthorizationPrincipal, id: string, filters: { after?: string; size: number; sort: string }): Promise<{ data: readonly unknown[]; page: { hasNext: boolean; nextCursor: string | null } } | undefined> {
    return this.listChild(principal, id, filters, 'listDocumentVersionsV2');
  }

  async activity(principal: AuthorizationPrincipal, id: string, filters: { after?: string; size: number; sort: string }): Promise<{ data: readonly unknown[]; page: { hasNext: boolean; nextCursor: string | null } } | undefined> {
    return this.listActivity(principal, id, filters);
  }

  private async listChild(principal: AuthorizationPrincipal, id: string, filters: { after?: string; size: number; sort: string }, operation: string) {
    const sort = VERSION_SORT[filters.sort]; if (!sort) invalid();
    const cursor = verifyDocumentCursor(filters.after, principal, operation, id, filters.sort, {}, filters.size, this.cursorSecret);
    const values: unknown[] = [principal.organizationId, id];
    const scope = buildScopePredicate(principal, { organizationColumn: 'd.organization_id', ownerColumn: 'd.owner_user_id', groupColumn: 'd.owner_group_id' }, 'DOCUMENT');
    if (scope.sql === '1 = 0' || scope.sql === '1=0') return undefined;
    const scopeSql = offsetPlaceholders(scope.sql, values.length);
    values.push(...scope.params);
    const condition = cursor === undefined ? '' : (values.push(cursor.value, cursor.id), ` AND (v.version_no,v.id) ${filters.sort.startsWith('-') ? '<' : '>'} ($${values.length - 1}::integer,$${values.length}::uuid)`);
    values.push(filters.size + 1);
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN'); await client.query("SET LOCAL statement_timeout = '5s'");
      const result = await client.query<DocumentRow>(`WITH visible_parent AS (SELECT d.id FROM documents.document d WHERE d.organization_id=$1::uuid AND d.id=$2::uuid AND ${scopeSql} LIMIT 1)
        SELECT child_rows.* FROM visible_parent LEFT JOIN LATERAL (${documentVersionSelect()} WHERE v.organization_id=$1::uuid AND v.document_id=$2::uuid${condition} ORDER BY ${sort} LIMIT $${values.length}) child_rows ON true`, values);
      if (result.rowCount === 0) { await client.query('COMMIT'); return undefined; }
      const rows = result.rows.filter((row) => row.current_version_id !== null);
      const data = rows.slice(0, filters.size).map((row) => this.projectVersion(row, principal));
      const last = rows[filters.size - 1]; const hasNext = rows.length > filters.size;
      await client.query('COMMIT');
      return { data, page: { hasNext, nextCursor: hasNext && last !== undefined ? makeDocumentCursor(principal, operation, id, filters.sort, {}, filters.size, { value: String(last.version_no), id: last.current_version_id ?? last.id }, this.cursorSecret) : null } };
    } catch (error) { await client.query('ROLLBACK').catch(() => undefined); throw error; }
    finally { client.release(); }
  }

  private async listActivity(principal: AuthorizationPrincipal, id: string, filters: { after?: string; size: number; sort: string }) {
    const sort = ACTIVITY_SORT[filters.sort]; if (!sort) invalid();
    const cursor = verifyDocumentCursor(filters.after, principal, 'listDocumentActivityV2', id, filters.sort, {}, filters.size, this.cursorSecret);
    const values: unknown[] = [principal.organizationId, id];
    const scope = buildScopePredicate(principal, { organizationColumn: 'd.organization_id', ownerColumn: 'd.owner_user_id', groupColumn: 'd.owner_group_id' }, 'DOCUMENT');
    if (scope.sql === '1 = 0' || scope.sql === '1=0') return undefined;
    const scopeSql = offsetPlaceholders(scope.sql, values.length);
    values.push(...scope.params);
    const condition = cursor === undefined ? '' : (values.push(cursor.value, cursor.id), ` AND (a.created_at,a.id) ${filters.sort.startsWith('-') ? '<' : '>'} ($${values.length - 1}::timestamptz,$${values.length}::uuid)`);
    values.push(filters.size + 1);
    const client = await this.pool.connect();
    try {
    await client.query('BEGIN'); await client.query("SET LOCAL statement_timeout = '5s'");
    const result = await client.query<ActivityRow>(`WITH visible_parent AS (SELECT d.id FROM documents.document d WHERE d.organization_id=$1::uuid AND d.id=$2::uuid AND ${scopeSql} LIMIT 1)
      SELECT child_rows.* FROM visible_parent LEFT JOIN LATERAL (
        SELECT a.id::text AS id,a.command,a.actor_user_id::text AS actor_user_id,u.display_name AS actor_label,a.reason,to_char(a.created_at AT TIME ZONE 'UTC','${UTC}') AS occurred_at,a.request_id::text AS request_id
        FROM documents.document_transition a LEFT JOIN iam.user_account u ON u.organization_id=a.organization_id AND u.id=a.actor_user_id
        WHERE a.organization_id=$1::uuid AND a.document_id=$2::uuid${condition} ORDER BY ${sort} LIMIT $${values.length}
      ) child_rows ON true`, values);
    if (result.rowCount === 0) { await client.query('COMMIT'); return undefined; }
    const rows = result.rows.filter((row): row is ActivityRow & { id: string; command: string; actor_user_id: string; occurred_at: string; request_id: string } => row.id !== null);
    const pageRows = rows.slice(0, filters.size);
    const data = pageRows.map((row) => ({ id: row.id, action: safeAction(row.command), actor: visibleUser(principal, row.actor_user_id) ? visiblePrincipal(row.actor_user_id, row.actor_label) : redactedPrincipal(), reason: nullableBounded(row.reason, 2048), note: null, occurredAt: requiredTimestamp(row.occurred_at), requestId: row.request_id }));
    const last = pageRows.at(-1); const hasNext = rows.length > filters.size;
    await client.query('COMMIT');
    return { data, page: { hasNext, nextCursor: hasNext && last !== undefined ? makeDocumentCursor(principal, 'listDocumentActivityV2', id, filters.sort, {}, filters.size, { value: last.occurred_at, id: last.id }, this.cursorSecret) : null } };
    } catch (error) { await client.query('ROLLBACK').catch(() => undefined); throw error; }
    finally { client.release(); }
  }

  private async loadRelations(client: PoolClient, principal: AuthorizationPrincipal, ids: readonly string[]): Promise<Map<string, RelationRow[]>> {
    if (ids.length === 0) return new Map();
    const scope = buildScopePredicate(principal, { organizationColumn: 'd.organization_id', ownerColumn: 'd.owner_user_id', groupColumn: 'd.owner_group_id' }, 'DOCUMENT');
    const result = await client.query<RelationRow>(`SELECT r.id::text AS id,r.from_document_id::text AS from_document_id,r.to_document_id::text AS to_document_id,r.from_document_id::text AS projected_document_id,r.relation_type,d.document_type AS related_type,d.status AS related_status
      FROM documents.document_relation r JOIN documents.document d ON d.organization_id=r.organization_id AND d.id=r.to_document_id
      WHERE r.organization_id=$1::uuid AND r.from_document_id=ANY($2::uuid[]) AND r.relation_type IN ('REFERENCES','SUPERSEDES','DERIVED_FROM') AND ${offsetPlaceholders(scope.sql, 2)}
      UNION ALL
      SELECT r.id::text AS id,r.from_document_id::text AS from_document_id,r.to_document_id::text AS to_document_id,r.to_document_id::text AS projected_document_id,r.relation_type,d.document_type AS related_type,d.status AS related_status
      FROM documents.document_relation r JOIN documents.document d ON d.organization_id=r.organization_id AND d.id=r.from_document_id
      WHERE r.organization_id=$1::uuid AND r.to_document_id=ANY($2::uuid[]) AND r.relation_type IN ('REFERENCES','SUPERSEDES','DERIVED_FROM') AND ${offsetPlaceholders(scope.sql, 2)}`,
      [principal.organizationId, ids, ...scope.params]);
    const map = new Map<string, RelationRow[]>();
    for (const row of result.rows) { const parent = row.projected_document_id; const other = parent === row.from_document_id ? row.to_document_id : row.from_document_id; const list = map.get(parent) ?? []; list.push({ ...row, from_document_id: other }); map.set(parent, list); }
    return map;
  }

  private project(row: DocumentRow, principal: AuthorizationPrincipal, relations: readonly RelationRow[]): Record<string, unknown> {
    if (row.current_version_id === null || row.version_row_id !== row.current_version_id || row.version_no === null || row.version_status === null || typeof row.snapshot !== 'object' || row.snapshot === null || Array.isArray(row.snapshot) || !row.content_hash || !/^[a-f0-9]{64}$/.test(row.content_hash)) throw internalError();
    const snapshot = row.snapshot as Record<string, unknown>; const title = bounded(snapshot.title, 256);
    const render = renderProjection(row);
    const owner = row.owner_user_id === null ? null : visibleUser(principal, row.owner_user_id) ? visiblePrincipal(row.owner_user_id, row.owner_label) : redactedPrincipal();
    return {
      id: row.id, organizationId: row.organization_id, orderId: row.order_id, documentType: validEnum(row.document_type, VALID_TYPES), status: validEnum(row.status, VALID_STATUSES), number: row.document_number,
      title, owner,
      currentVersion: { id: row.current_version_id, documentId: row.id, versionNo: row.version_no, status: validEnum(row.version_status, VALID_STATUSES), title, snapshotHash: row.content_hash, render, reviewOutcome: row.review_outcome ?? null, createdAt: requiredTimestamp(row.version_created_at ?? ''), createdBy: row.version_created_by !== null && visibleUser(principal, row.version_created_by) ? visiblePrincipal(row.version_created_by, row.version_creator_label) : redactedPrincipal() },
      render,
      relations: relations.map((relation) => ({ id: relation.id, relationType: relation.relation_type, relatedDocumentId: relation.from_document_id, relatedDocumentType: validEnum(relation.related_type, VALID_TYPES), relatedDocumentStatus: validEnum(relation.related_status, VALID_STATUSES) })),
      capabilities: principal.permissions.has('document.read') && principal.scopes.has('DOCUMENT') ? ['document.readActivity'] : [], allowedTransitions: [],
      audit: { createdBy: visibleUser(principal, row.created_by) ? visiblePrincipal(row.created_by, row.creator_label) : redactedPrincipal(), createdAt: requiredTimestamp(row.created_at), updatedBy: visibleUser(principal, row.updated_by) ? visiblePrincipal(row.updated_by, row.updater_label) : redactedPrincipal(), updatedAt: requiredTimestamp(row.updated_at) }, version: safeInteger(row.version),
    };
  }

  private projectVersion(row: DocumentRow, principal: AuthorizationPrincipal): Record<string, unknown> {
    if (row.version_no === null || row.version_status === null || !row.content_hash || !/^[a-f0-9]{64}$/.test(row.content_hash)) throw internalError();
    const snapshot = isRecord(row.snapshot) ? row.snapshot : {}; const render = renderProjection(row);
    return { id: row.current_version_id ?? row.id, documentId: row.document_id, versionNo: row.version_no, status: validEnum(row.version_status, VALID_STATUSES), title: bounded(snapshot.title, 256), snapshotHash: row.content_hash, render, reviewOutcome: row.review_outcome ?? null, createdAt: requiredTimestamp(row.created_at), createdBy: visibleUser(principal, row.created_by) ? visiblePrincipal(row.created_by, row.creator_label) : redactedPrincipal() };
  }
}

function documentSelect(alias: string): string { return `SELECT d.id::text AS id,d.organization_id::text AS organization_id,d.order_id::text AS order_id,d.document_type,d.status,d.owner_user_id::text AS owner_user_id,d.owner_group_id::text AS owner_group_id,d.current_version_id::text AS current_version_id,d.document_number,d.version::text AS version,d.created_by::text AS created_by,d.updated_by::text AS updated_by,to_char(d.created_at AT TIME ZONE 'UTC','${UTC}') AS created_at,to_char(d.updated_at AT TIME ZONE 'UTC','${UTC}') AS updated_at,v.id::text AS version_row_id,v.created_by::text AS version_created_by,to_char(v.created_at AT TIME ZONE 'UTC','${UTC}') AS version_created_at,v.version_no,v.status AS version_status,v.snapshot,v.content_hash,v.render_status,rv.decision AS review_outcome,ra.attempt_no AS latest_attempt_no,ra.status AS latest_attempt_status,ra.file_id::text AS latest_file_id,ra.error_code AS latest_error_code,EXISTS(SELECT 1 FROM documents.render_attempt fact JOIN files.file_link fl ON fl.organization_id=fact.organization_id AND fl.file_id=fact.file_id AND fl.resource_type='DOCUMENT' AND fl.resource_id=d.id WHERE fact.organization_id=d.organization_id AND fact.version_id=v.id AND fact.file_id IS NOT NULL) AS has_version_file_link,EXISTS(SELECT 1 FROM files.file_link fl WHERE fl.organization_id=d.organization_id AND fl.resource_type='DOCUMENT' AND fl.resource_id=d.id AND NOT EXISTS(SELECT 1 FROM documents.render_attempt fact JOIN documents.document_version version_fact ON version_fact.organization_id=fact.organization_id AND version_fact.id=fact.version_id WHERE fact.organization_id=fl.organization_id AND fact.file_id=fl.file_id AND version_fact.document_id=d.id)) AS has_orphan_file_link,owner.display_name AS owner_label,creator.display_name AS creator_label,vcreator.display_name AS version_creator_label,updater.display_name AS updater_label FROM documents.document ${alias} LEFT JOIN documents.document_version v ON v.organization_id=d.organization_id AND v.document_id=d.id AND v.id=d.current_version_id LEFT JOIN LATERAL (SELECT decision FROM documents.document_review WHERE organization_id=d.organization_id AND document_id=d.id AND version_id=d.current_version_id AND decision IN ('APPROVED','REJECTED') ORDER BY created_at DESC,id DESC LIMIT 1) rv ON true LEFT JOIN LATERAL (SELECT attempt_no,status,file_id,error_code FROM documents.render_attempt WHERE organization_id=d.organization_id AND version_id=d.current_version_id ORDER BY attempt_no DESC,id DESC LIMIT 1) ra ON true LEFT JOIN iam.user_account owner ON owner.organization_id=d.organization_id AND owner.id=d.owner_user_id LEFT JOIN iam.user_account creator ON creator.organization_id=d.organization_id AND creator.id=d.created_by LEFT JOIN iam.user_account vcreator ON vcreator.organization_id=v.organization_id AND vcreator.id=v.created_by LEFT JOIN iam.user_account updater ON updater.organization_id=d.organization_id AND updater.id=d.updated_by`; }
function documentVersionSelect(): string { return `SELECT v.id::text AS current_version_id,v.id::text AS version_row_id,v.document_id::text AS document_id,v.version_no,v.status AS version_status,v.snapshot,v.content_hash,v.render_status,v.created_by::text AS created_by,to_char(v.created_at AT TIME ZONE 'UTC','${UTC}') AS created_at,creator.display_name AS creator_label,rv.decision AS review_outcome,ra.attempt_no AS latest_attempt_no,ra.status AS latest_attempt_status,ra.file_id::text AS latest_file_id,ra.error_code AS latest_error_code,EXISTS(SELECT 1 FROM documents.render_attempt fact JOIN files.file_link fl ON fl.organization_id=fact.organization_id AND fl.file_id=fact.file_id AND fl.resource_type='DOCUMENT' AND fl.resource_id=v.document_id WHERE fact.organization_id=v.organization_id AND fact.version_id=v.id AND fact.file_id IS NOT NULL) AS has_version_file_link,EXISTS(SELECT 1 FROM files.file_link fl WHERE fl.organization_id=v.organization_id AND fl.resource_type='DOCUMENT' AND fl.resource_id=v.document_id AND NOT EXISTS(SELECT 1 FROM documents.render_attempt fact JOIN documents.document_version version_fact ON version_fact.organization_id=fact.organization_id AND version_fact.id=fact.version_id WHERE fact.organization_id=fl.organization_id AND fact.file_id=fl.file_id AND version_fact.document_id=v.document_id)) AS has_orphan_file_link FROM documents.document_version v LEFT JOIN iam.user_account creator ON creator.organization_id=v.organization_id AND creator.id=v.created_by LEFT JOIN LATERAL (SELECT decision FROM documents.document_review WHERE organization_id=v.organization_id AND document_id=v.document_id AND version_id=v.id AND decision IN ('APPROVED','REJECTED') ORDER BY created_at DESC,id DESC LIMIT 1) rv ON true LEFT JOIN LATERAL (SELECT attempt_no,status,file_id,error_code FROM documents.render_attempt WHERE organization_id=v.organization_id AND version_id=v.id ORDER BY attempt_no DESC,id DESC LIMIT 1) ra ON true`; }
function renderProjection(row: DocumentRow): Record<string, unknown> { const status = validEnum(row.render_status ?? 'NOT_REQUESTED', VALID_RENDER); if (row.latest_file_id !== null || row.has_version_file_link || row.has_orphan_file_link || (status === 'SUCCEEDED' && row.latest_file_id === null) || (status === 'FAILED' && (row.latest_attempt_status !== 'FAILED' || !row.latest_error_code || !VALID_FAILURE.has(row.latest_error_code)))) throw internalError(); return { status, attemptNo: row.latest_attempt_no ?? 0, file: null, failureCode: row.latest_attempt_status === 'FAILED' ? row.latest_error_code : null }; }
function visibleUser(principal: AuthorizationPrincipal, userId: string): boolean { return userId === principal.userId || (principal.permissions.has('user.read') && authorize(principal, 'user.read', { organizationId: principal.organizationId, resourceType: 'USER', ownerUserId: userId })); }
function visiblePrincipal(id: string, label: string | null): Record<string, string> { return { visibility: 'VISIBLE', id, label: bounded(label, 256) }; }
function redactedPrincipal(): Record<string, null | string> { return { visibility: 'REDACTED', id: null, label: null }; }
function bounded(value: unknown, maximum: number): string { if (typeof value !== 'string' || value.trim().length === 0 || value.length > maximum) throw internalError(); return value; }
function nullableBounded(value: unknown, maximum: number): string | null { return value === null ? null : bounded(value, maximum); }
function requiredTimestamp(value: string): string { if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/.test(value) || Number.isNaN(Date.parse(value))) throw internalError(); return value; }
function validEnum<T extends string>(value: string, values: ReadonlySet<T>): T { if (!values.has(value as T)) throw internalError(); return value as T; }
function safeInteger(value: string): number { const parsed = Number(value); if (!Number.isSafeInteger(parsed) || parsed < 1) throw internalError(); return parsed; }
function safeAction(value: string): string { const action = value.replace(/[^A-Za-z0-9_]/g, '_').toUpperCase(); if (!/^[A-Z][A-Z0-9_]{2,63}$/.test(action)) throw internalError(); return action; }
function isRecord(value: unknown): value is Record<string, unknown> { return typeof value === 'object' && value !== null && !Array.isArray(value); }
function offsetPlaceholders(sql: string, offset: number): string { return sql.replace(/\$(\d+)/g, (_, value: string) => `$${Number(value) + offset}`); }
function invalid(): never { throw new DomainProblemError('VALIDATION_FAILED', 400, { violations: [{ field: 'query', code: 'INVALID', message: 'The query is invalid.' }] }); }
function internalError(): DomainProblemError { return new DomainProblemError('INTERNAL_ERROR', 500); }
