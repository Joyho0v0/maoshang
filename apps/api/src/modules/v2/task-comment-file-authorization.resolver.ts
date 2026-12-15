import type { Pool, PoolClient, QueryResultRow } from 'pg';
import type { TaskCommentFileAuthorizationResolver, TaskCommentFileContext } from '../files/application/files.service.js';

interface TaskCommentContextRow extends QueryResultRow {
  comment_id: string;
  task_id: string;
  owner_user_id: string | null;
  business_group_id: string;
}

/** Resolves a TASK comment attachment through its current owning Task. */
export class PostgresTaskCommentFileAuthorizationResolver implements TaskCommentFileAuthorizationResolver {
  constructor(private readonly pool: Pool) {}

  async resolveMany(organizationId: string, commentIds: readonly string[], executor?: { query: PoolClient['query'] }): Promise<ReadonlyMap<string, TaskCommentFileContext>> {
    if (commentIds.length === 0) return new Map();
    const result = await (executor ?? this.pool).query<TaskCommentContextRow>(
      `SELECT c.id AS comment_id,t.id AS task_id,t.assignee_user_id AS owner_user_id,t.owner_group_id AS business_group_id
         FROM operations.task_comment c
         JOIN operations.task t ON t.organization_id=c.organization_id AND t.id=c.task_id
        WHERE c.organization_id=$1 AND c.id=ANY($2::uuid[])`,
      [organizationId, [...commentIds]],
    );
    return new Map(result.rows.map((row) => [row.comment_id, {
      taskId: row.task_id,
      ownerUserId: row.owner_user_id,
      businessGroupId: row.business_group_id,
    }]));
  }
}
