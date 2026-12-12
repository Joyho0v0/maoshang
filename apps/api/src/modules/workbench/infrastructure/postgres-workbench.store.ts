import type { Pool, PoolClient, QueryResultRow } from 'pg';
import { DomainProblemError } from '../../../common/http/domain-error.js';
import { buildScopePredicate } from '../../identity/domain/authz.js';
import type { WorkbenchReadStore, WorkbenchSummaryData, WorkbenchSummaryReadInput } from '../application/workbench.ports.js';

const UTC_TEXT = `YYYY-MM-DD"T"HH24:MI:SS.US"Z"`;
const DOCUMENT_BUCKETS = ['reviewPending', 'renderFailed', 'recentlyIssued'] as const;
const DELIVERY_BUCKETS = ['blocked', 'milestonesDue', 'openExceptions'] as const;
const TASK_BUCKETS = ['today', 'upcoming', 'overdue', 'unassigned'] as const;

interface ClockRow extends QueryResultRow {
  readonly generated_at: string;
  readonly as_of: string;
  readonly timezone_valid: boolean;
}
interface BucketRow extends QueryResultRow {
  readonly name: string;
  readonly count: number;
  readonly items: unknown;
  readonly source_valid?: boolean;
}

type BucketItem = Record<string, string | null>;
export class PostgresWorkbenchStore implements WorkbenchReadStore {
  constructor(private readonly pool: Pool) {
    if (pool === null || typeof pool !== 'object' || typeof pool.connect !== 'function') throw internalError();
  }

  async readSummary(input: WorkbenchSummaryReadInput): Promise<WorkbenchSummaryData> {
    const client = await this.pool.connect();
    let transactionOpen = false;
    try {
      await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
      transactionOpen = true;
      await client.query("SET LOCAL statement_timeout = '5s'");
      const clock = await client.query<ClockRow>(
        `SELECT to_char(transaction_timestamp() AT TIME ZONE 'UTC','${UTC_TEXT}') AS generated_at,
                to_char($1::timestamptz AT TIME ZONE 'UTC','${UTC_TEXT}') AS as_of,
                EXISTS(SELECT 1 FROM pg_timezone_names WHERE name=$2) AS timezone_valid`,
        [input.asOf, input.timeZone],
      );
      const clockRow = clock.rows[0];
      if (clockRow === undefined) throw internalError();
      if (!clockRow.timezone_valid) throw new DomainProblemError('VALIDATION_FAILED', 400, { violations: [{ field: 'timeZone', code: 'INVALID', message: 'Unknown IANA time zone.' }] });

      const result: WorkbenchSummaryData = {
        generatedAt: clockRow.generated_at,
        asOf: clockRow.as_of,
        timeZone: input.timeZone,
        ...(input.sectionScopes.documents === undefined ? {} : {
          documents: await this.readDocuments(client, input, clockRow.as_of),
        }),
        ...(input.sectionScopes.deliveries === undefined ? {} : {
          deliveries: await this.readDeliveries(client, input, clockRow.as_of),
        }),
        ...(input.sectionScopes.tasks === undefined ? {} : {
          tasks: await this.readTasks(client, input, clockRow.as_of),
        }),
      };
      await client.query('COMMIT');
      transactionOpen = false;
      return result;
    } catch (error) {
      if (transactionOpen) await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }

  private async readDocuments(client: PoolClient, input: WorkbenchSummaryReadInput, asOf: string): Promise<NonNullable<WorkbenchSummaryData['documents']>> {
    const scope = buildScopePredicate(input.principal, {
      organizationColumn: 'd.organization_id', ownerColumn: 'd.owner_user_id', groupColumn: 'd.owner_group_id',
    }, 'DOCUMENT');
    const timeZoneParam = scope.params.length + 1;
    const asOfParam = scope.params.length + 2;
    const rows = await client.query<BucketRow>(`
      WITH bounds AS (
        SELECT ((($${asOfParam}::timestamptz AT TIME ZONE $${timeZoneParam}::text)::date - 6)::timestamp AT TIME ZONE $${timeZoneParam}::text) AS window_start,
               $${asOfParam}::timestamptz AS as_of
      ), scoped AS (
        SELECT d.id,d.document_type,d.status,d.document_number,d.updated_at,d.current_version_id,
               v.id AS matching_version_id,v.render_status,
               (SELECT max(t.created_at)
                  FROM documents.document_transition t
                 WHERE t.organization_id=d.organization_id AND t.document_id=d.id AND t.to_status='ISSUED'
                   AND t.created_at>=bounds.window_start AND t.created_at<=bounds.as_of) AS issued_at
          FROM documents.document d CROSS JOIN bounds
          LEFT JOIN documents.document_version v
            ON v.organization_id=d.organization_id AND v.id=d.current_version_id AND v.document_id=d.id
         WHERE ${scope.sql}
      ), integrity AS (
        SELECT COALESCE(bool_or(current_version_id IS NOT NULL AND matching_version_id IS NULL),false) AS invalid_current_version
          FROM scoped
      ), classified AS (
        SELECT 'reviewPending'::text AS name,
               jsonb_build_object('id',id,'type',document_type,'status',status,
                 'title',COALESCE(NULLIF(document_number,''),document_type || ' ' || left(id::text,8)),
                 'updatedAt',to_char(updated_at AT TIME ZONE 'UTC','${UTC_TEXT}'),
                 'href','/api/v2/documents/' || id::text) AS item,
               updated_at AS sort_at,id
          FROM scoped WHERE status='REVIEW_PENDING'
        UNION ALL
        SELECT 'renderFailed',jsonb_build_object('id',id,'type',document_type,'status',status,
                 'title',COALESCE(NULLIF(document_number,''),document_type || ' ' || left(id::text,8)),
                 'updatedAt',to_char(updated_at AT TIME ZONE 'UTC','${UTC_TEXT}'),
                 'href','/api/v2/documents/' || id::text),updated_at,id
          FROM scoped WHERE render_status='FAILED'
        UNION ALL
        SELECT 'recentlyIssued',jsonb_build_object('id',id,'type',document_type,'status',status,
                 'title',COALESCE(NULLIF(document_number,''),document_type || ' ' || left(id::text,8)),
                 'updatedAt',to_char(updated_at AT TIME ZONE 'UTC','${UTC_TEXT}'),
                 'href','/api/v2/documents/' || id::text),issued_at,id
          FROM scoped WHERE status='ISSUED' AND issued_at IS NOT NULL
      ), ranked AS (
        SELECT name,item,count(*) OVER(PARTITION BY name)::int AS full_count,
               row_number() OVER(PARTITION BY name ORDER BY sort_at DESC,id DESC) AS position
          FROM classified
      ), bucket_names(name) AS (VALUES ('reviewPending'),('renderFailed'),('recentlyIssued'))
      SELECT b.name,COALESCE(max(r.full_count),0)::int AS count,
             COALESCE(jsonb_agg(r.item ORDER BY r.position) FILTER(WHERE r.position<=20),'[]'::jsonb) AS items,
             NOT i.invalid_current_version AS source_valid
        FROM bucket_names b CROSS JOIN integrity i LEFT JOIN ranked r ON r.name=b.name
       GROUP BY b.name,i.invalid_current_version ORDER BY b.name`, [...scope.params, input.timeZone, asOf]);
    if (rows.rows.some((row) => row.source_valid !== true)) throw internalError();
    return bucketResult(rows.rows, DOCUMENT_BUCKETS) as NonNullable<WorkbenchSummaryData['documents']>;
  }

  private async readDeliveries(client: PoolClient, input: WorkbenchSummaryReadInput, asOf: string): Promise<NonNullable<WorkbenchSummaryData['deliveries']>> {
    const scope = buildScopePredicate(input.principal, {
      organizationColumn: 'd.organization_id', ownerColumn: 'd.owner_user_id', groupColumn: 'd.owner_group_id',
    }, 'DELIVERY');
    const timeZoneParam = scope.params.length + 1;
    const asOfParam = scope.params.length + 2;
    const rows = await client.query<BucketRow>(`
      WITH bounds AS (
        SELECT ((($${asOfParam}::timestamptz AT TIME ZONE $${timeZoneParam}::text)::date)::timestamp AT TIME ZONE $${timeZoneParam}::text) AS day_start,
               (((($${asOfParam}::timestamptz AT TIME ZONE $${timeZoneParam}::text)::date + 1)::timestamp) AT TIME ZONE $${timeZoneParam}::text) AS next_day
      ), scoped AS (
        SELECT d.id,d.status,d.updated_at,
               CASE WHEN next_pending.code IS NULL THEN current_milestone.code ELSE next_pending.code END AS milestone,
               CASE WHEN next_pending.code IS NULL THEN current_milestone.planned_at ELSE next_pending.planned_at END AS planned_at,
               next_pending.code AS due_milestone,next_pending.planned_at AS due_planned_at,
               EXISTS(SELECT 1 FROM operations.delivery_exception e
                       WHERE e.organization_id=d.organization_id AND e.delivery_id=d.id
                         AND e.status IN ('OPEN','ACKNOWLEDGED')) AS has_open_exception
          FROM operations.delivery d CROSS JOIN bounds
          LEFT JOIN LATERAL (
            SELECT m.code,m.planned_at FROM operations.delivery_milestone m
             WHERE m.organization_id=d.organization_id AND m.delivery_id=d.id AND m.status='PENDING'
             ORDER BY m.sequence_no,m.id
             LIMIT 1
          ) next_pending ON TRUE
          LEFT JOIN LATERAL (
            SELECT m.code,m.planned_at FROM operations.delivery_milestone m
             WHERE m.organization_id=d.organization_id AND m.delivery_id=d.id AND m.code=d.current_milestone
             LIMIT 1
          ) current_milestone ON TRUE
         WHERE ${scope.sql}
      ), classified AS (
        SELECT 'blocked'::text AS name,
               jsonb_build_object('id',id,'status',status,'milestone',milestone,
                 'plannedAt',CASE WHEN planned_at IS NULL THEN NULL ELSE to_char(planned_at AT TIME ZONE 'UTC','${UTC_TEXT}') END,
                 'href','/api/v2/deliveries/' || id::text) AS item,
               updated_at AS sort_at,id
          FROM scoped WHERE status='BLOCKED'
        UNION ALL
        SELECT 'milestonesDue',jsonb_build_object('id',id,'status',status,'milestone',due_milestone,
                 'plannedAt',CASE WHEN due_planned_at IS NULL THEN NULL ELSE to_char(due_planned_at AT TIME ZONE 'UTC','${UTC_TEXT}') END,
                 'href','/api/v2/deliveries/' || id::text),due_planned_at,id
          FROM scoped,bounds
         WHERE status NOT IN ('COMPLETED','CANCELLED') AND due_milestone IS NOT NULL
           AND due_planned_at>=day_start AND due_planned_at<next_day
        UNION ALL
        SELECT 'openExceptions',jsonb_build_object('id',id,'status',status,'milestone',milestone,
                 'plannedAt',CASE WHEN planned_at IS NULL THEN NULL ELSE to_char(planned_at AT TIME ZONE 'UTC','${UTC_TEXT}') END,
                 'href','/api/v2/deliveries/' || id::text),updated_at,id
          FROM scoped WHERE has_open_exception
      ), ranked AS (
        SELECT name,item,count(*) OVER(PARTITION BY name)::int AS full_count,
               row_number() OVER(PARTITION BY name ORDER BY sort_at DESC,id DESC) AS position
          FROM classified
      ), bucket_names(name) AS (VALUES ('blocked'),('milestonesDue'),('openExceptions'))
      SELECT b.name,COALESCE(max(r.full_count),0)::int AS count,
             COALESCE(jsonb_agg(r.item ORDER BY r.position) FILTER(WHERE r.position<=20),'[]'::jsonb) AS items
        FROM bucket_names b LEFT JOIN ranked r ON r.name=b.name GROUP BY b.name ORDER BY b.name`,
    [...scope.params, input.timeZone, asOf]);
    return bucketResult(rows.rows, DELIVERY_BUCKETS) as NonNullable<WorkbenchSummaryData['deliveries']>;
  }

  private async readTasks(client: PoolClient, input: WorkbenchSummaryReadInput, asOf: string): Promise<NonNullable<WorkbenchSummaryData['tasks']>> {
    const scope = buildScopePredicate(input.principal, {
      organizationColumn: 't.organization_id', ownerColumn: 't.assignee_user_id', groupColumn: 't.owner_group_id',
    }, 'TASK');
    const timeZoneParam = scope.params.length + 1;
    const asOfParam = scope.params.length + 2;
    const rows = await client.query<BucketRow>(`
      WITH bounds AS (
        SELECT (($${asOfParam}::timestamptz AT TIME ZONE $${timeZoneParam}::text)::date)::timestamp AT TIME ZONE $${timeZoneParam}::text AS day_start,
               (((($${asOfParam}::timestamptz AT TIME ZONE $${timeZoneParam}::text)::date + 1)::timestamp) AT TIME ZONE $${timeZoneParam}::text) AS next_day
      ), scoped AS (
        SELECT t.id,t.status,t.priority,t.title,t.due_at,t.assignee_user_id,t.updated_at
          FROM operations.task t
         WHERE ${scope.sql}
      ), classified AS (
        SELECT 'today'::text AS name,
               jsonb_build_object('id',id,'status',status,'priority',priority,'title',title,
                 'dueAt',CASE WHEN due_at IS NULL THEN NULL ELSE to_char(due_at AT TIME ZONE 'UTC','${UTC_TEXT}') END,
                 'href','/api/v2/tasks/' || id::text) AS item,
               due_at AS sort_at,id
          FROM scoped,bounds WHERE status IN ('TODO','IN_PROGRESS') AND due_at>=day_start AND due_at<next_day
        UNION ALL
        SELECT 'upcoming',jsonb_build_object('id',id,'status',status,'priority',priority,'title',title,
                 'dueAt',to_char(due_at AT TIME ZONE 'UTC','${UTC_TEXT}'),'href','/api/v2/tasks/' || id::text),due_at,id
          FROM scoped,bounds WHERE status IN ('TODO','IN_PROGRESS') AND due_at>=next_day
        UNION ALL
        SELECT 'overdue',jsonb_build_object('id',id,'status',status,'priority',priority,'title',title,
                 'dueAt',to_char(due_at AT TIME ZONE 'UTC','${UTC_TEXT}'),'href','/api/v2/tasks/' || id::text),due_at,id
          FROM scoped,bounds WHERE status IN ('TODO','IN_PROGRESS') AND due_at<day_start
        UNION ALL
        SELECT 'unassigned',jsonb_build_object('id',id,'status',status,'priority',priority,'title',title,
                 'dueAt',CASE WHEN due_at IS NULL THEN NULL ELSE to_char(due_at AT TIME ZONE 'UTC','${UTC_TEXT}') END,
                 'href','/api/v2/tasks/' || id::text),COALESCE(due_at,updated_at),id
          FROM scoped WHERE status IN ('TODO','IN_PROGRESS') AND assignee_user_id IS NULL
      ), ranked AS (
        SELECT name,item,count(*) OVER(PARTITION BY name)::int AS full_count,
               row_number() OVER(PARTITION BY name ORDER BY sort_at ASC,id ASC) AS position
          FROM classified
      ), bucket_names(name) AS (VALUES ('today'),('upcoming'),('overdue'),('unassigned'))
      SELECT b.name,COALESCE(max(r.full_count),0)::int AS count,
             COALESCE(jsonb_agg(r.item ORDER BY r.position) FILTER(WHERE r.position<=20),'[]'::jsonb) AS items
        FROM bucket_names b LEFT JOIN ranked r ON r.name=b.name GROUP BY b.name ORDER BY b.name`,
    [...scope.params, input.timeZone, asOf]);
    return bucketResult(rows.rows, TASK_BUCKETS) as NonNullable<WorkbenchSummaryData['tasks']>;
  }
}

function bucketResult<const Names extends readonly string[]>(rows: readonly BucketRow[], names: Names): Record<Names[number], { count: number; items: BucketItem[] }> {
  const result = {} as Record<Names[number], { count: number; items: BucketItem[] }>;
  for (const name of names) {
    const row = rows.find((candidate) => candidate.name === name);
    if (row === undefined || !Number.isSafeInteger(row.count) || row.count < 0 || !Array.isArray(row.items)) throw internalError();
    const items = row.items as BucketItem[];
    if (items.length > 20) throw internalError();
    result[name as Names[number]] = { count: row.count, items };
  }
  return result;
}

function internalError(): DomainProblemError {
  return new DomainProblemError('INTERNAL_ERROR', 500);
}
