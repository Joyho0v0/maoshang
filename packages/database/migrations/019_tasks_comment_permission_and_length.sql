BEGIN;
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '30s';

INSERT INTO iam.permission (id, code, description, is_system)
VALUES ('00000000-0000-4000-8000-000000002113', 'task.comment', 'Create task comments', true)
ON CONFLICT (code) DO NOTHING;

ALTER TABLE operations.task_comment
  DROP CONSTRAINT IF EXISTS task_comment_body_check;
ALTER TABLE operations.task_comment
  ADD CONSTRAINT task_comment_body_check CHECK (char_length(body) BETWEEN 1 AND 10000);

COMMIT;
