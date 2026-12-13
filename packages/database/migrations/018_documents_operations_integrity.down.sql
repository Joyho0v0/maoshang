BEGIN;
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '30s';

DROP TRIGGER IF EXISTS task_activity_immutable ON operations.task_activity;
DROP TRIGGER IF EXISTS task_comment_immutable ON operations.task_comment;
DROP TRIGGER IF EXISTS task_dependency_cycle_guard ON operations.task_dependency;
DROP TRIGGER IF EXISTS task_progress_status_guard ON operations.task;
DROP FUNCTION IF EXISTS operations.reject_task_fact_mutation();
DROP FUNCTION IF EXISTS operations.prevent_task_dependency_cycle();
DROP FUNCTION IF EXISTS operations.enforce_task_progress_status();
ALTER TABLE operations.task DROP CONSTRAINT IF EXISTS task_progress_status_check;

COMMIT;
