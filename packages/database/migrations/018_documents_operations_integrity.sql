BEGIN;
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '30s';

ALTER TABLE operations.task
  DROP CONSTRAINT IF EXISTS task_progress_status_check;
ALTER TABLE operations.task
  ADD CONSTRAINT task_progress_status_check CHECK (
    (status = 'TODO' AND progress = 0)
    OR (status = 'IN_PROGRESS' AND progress BETWEEN 1 AND 99)
    OR (status = 'COMPLETED' AND progress = 100)
    OR (status = 'CANCELLED' AND progress BETWEEN 0 AND 99)
  );

CREATE OR REPLACE FUNCTION operations.enforce_task_progress_status()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = operations, pg_catalog
AS $$
BEGIN
  IF NEW.status = 'TODO' AND NEW.progress <> 0
     OR NEW.status = 'IN_PROGRESS' AND (NEW.progress < 1 OR NEW.progress > 99)
     OR NEW.status = 'COMPLETED' AND NEW.progress <> 100
     OR NEW.status = 'CANCELLED' AND (NEW.progress < 0 OR NEW.progress > 99) THEN
    RAISE EXCEPTION 'task status and progress are inconsistent' USING ERRCODE = '23514';
  END IF;
  IF NEW.version <= OLD.version THEN
    RAISE EXCEPTION 'task version must increase' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS task_progress_status_guard ON operations.task;
CREATE TRIGGER task_progress_status_guard
  BEFORE UPDATE ON operations.task
  FOR EACH ROW EXECUTE FUNCTION operations.enforce_task_progress_status();

CREATE OR REPLACE FUNCTION operations.prevent_task_dependency_cycle()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = operations, pg_catalog
AS $$
DECLARE
  lock_id uuid;
BEGIN
  FOR lock_id IN
    SELECT value::uuid
    FROM unnest(ARRAY[NEW.task_id::text, NEW.depends_on_task_id::text]) AS values(value)
    ORDER BY value
  LOOP
    PERFORM pg_advisory_xact_lock(hashtextextended(lock_id::text, 0));
  END LOOP;

  IF NEW.task_id = NEW.depends_on_task_id THEN
    RAISE EXCEPTION 'task dependency cannot reference itself' USING ERRCODE = '23514';
  END IF;

  IF EXISTS (
    WITH RECURSIVE reachable(task_id) AS (
      SELECT NEW.depends_on_task_id
      UNION
      SELECT dependency.depends_on_task_id
      FROM operations.task_dependency dependency
      JOIN reachable ON reachable.task_id = dependency.task_id
      WHERE dependency.organization_id = NEW.organization_id
    )
    SELECT 1 FROM reachable WHERE task_id = NEW.task_id
  ) THEN
    RAISE EXCEPTION 'task dependency would create a cycle' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS task_dependency_cycle_guard ON operations.task_dependency;
CREATE TRIGGER task_dependency_cycle_guard
  BEFORE INSERT OR UPDATE OF task_id, depends_on_task_id ON operations.task_dependency
  FOR EACH ROW EXECUTE FUNCTION operations.prevent_task_dependency_cycle();

CREATE OR REPLACE FUNCTION operations.reject_task_fact_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = operations, pg_catalog
AS $$
BEGIN
  RAISE EXCEPTION 'task facts are append-only' USING ERRCODE = '55000';
END;
$$;
DROP TRIGGER IF EXISTS task_activity_immutable ON operations.task_activity;
CREATE TRIGGER task_activity_immutable
  BEFORE UPDATE OR DELETE ON operations.task_activity
  FOR EACH ROW EXECUTE FUNCTION operations.reject_task_fact_mutation();
DROP TRIGGER IF EXISTS task_comment_immutable ON operations.task_comment;
CREATE TRIGGER task_comment_immutable
  BEFORE UPDATE OR DELETE ON operations.task_comment
  FOR EACH ROW EXECUTE FUNCTION operations.reject_task_fact_mutation();

COMMIT;
