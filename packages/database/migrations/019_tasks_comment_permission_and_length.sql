BEGIN;
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '30s';

CREATE TABLE IF NOT EXISTS iam.permission_seed_019_task_comment (
  permission_id uuid PRIMARY KEY REFERENCES iam.permission(id) ON DELETE CASCADE
);

WITH inserted_permission AS (
  INSERT INTO iam.permission (id, code, description, is_system)
  VALUES ('00000000-0000-4000-8000-000000002113', 'task.comment', 'Create task comments', true)
  ON CONFLICT (code) DO NOTHING
  RETURNING id
)
INSERT INTO iam.permission_seed_019_task_comment (permission_id)
SELECT id FROM inserted_permission
ON CONFLICT (permission_id) DO NOTHING;

ALTER TABLE operations.task_comment
  DROP CONSTRAINT IF EXISTS task_comment_body_check;
ALTER TABLE operations.task_comment
  ADD CONSTRAINT task_comment_body_check CHECK (char_length(body) BETWEEN 1 AND 10000);

COMMIT;
