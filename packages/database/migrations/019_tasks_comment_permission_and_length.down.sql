BEGIN;
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '30s';

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM operations.task_comment WHERE char_length(body) > 8192) THEN
    RAISE EXCEPTION 'cannot narrow task_comment_body_check while comments exceed 8192 characters' USING ERRCODE = 'P0001';
  END IF;
  IF EXISTS (
    SELECT 1
      FROM iam.role_permission role_permission
      JOIN iam.permission permission ON permission.id = role_permission.permission_id
     WHERE permission.code = 'task.comment'
  ) THEN
    RAISE EXCEPTION 'cannot remove task.comment permission while roles have explicit grants' USING ERRCODE = 'P0001';
  END IF;
END;
$$;

ALTER TABLE operations.task_comment
  DROP CONSTRAINT IF EXISTS task_comment_body_check;
ALTER TABLE operations.task_comment
  ADD CONSTRAINT task_comment_body_check CHECK (char_length(body) BETWEEN 1 AND 8192);
DELETE FROM iam.permission AS permission
 USING iam.permission_seed_019_task_comment AS inserted_seed
 WHERE permission.id = inserted_seed.permission_id
   AND permission.code = 'task.comment';
DROP TABLE IF EXISTS iam.permission_seed_019_task_comment;

COMMIT;
