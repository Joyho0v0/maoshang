BEGIN;
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '30s';

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM iam.user_data_scope WHERE resource_type = 'DELIVERY' LIMIT 1) THEN RAISE EXCEPTION '017 down refuses to delete delivery scope facts'; END IF;
  IF to_regclass('documents.document') IS NOT NULL AND EXISTS (SELECT 1 FROM documents.document LIMIT 1) THEN RAISE EXCEPTION '017 down refuses to delete document data'; END IF;
  IF to_regclass('documents.document_version') IS NOT NULL AND EXISTS (SELECT 1 FROM documents.document_version LIMIT 1) THEN RAISE EXCEPTION '017 down refuses to delete document version data'; END IF;
  IF to_regclass('documents.document_line') IS NOT NULL AND EXISTS (SELECT 1 FROM documents.document_line LIMIT 1) THEN RAISE EXCEPTION '017 down refuses to delete document line data'; END IF;
  IF to_regclass('documents.document_relation') IS NOT NULL AND EXISTS (SELECT 1 FROM documents.document_relation LIMIT 1) THEN RAISE EXCEPTION '017 down refuses to delete document relation data'; END IF;
  IF to_regclass('documents.document_review') IS NOT NULL AND EXISTS (SELECT 1 FROM documents.document_review LIMIT 1) THEN RAISE EXCEPTION '017 down refuses to delete document review data'; END IF;
  IF to_regclass('documents.document_transition') IS NOT NULL AND EXISTS (SELECT 1 FROM documents.document_transition LIMIT 1) THEN RAISE EXCEPTION '017 down refuses to delete document transition data'; END IF;
  IF to_regclass('documents.template_definition') IS NOT NULL AND EXISTS (SELECT 1 FROM documents.template_definition LIMIT 1) THEN RAISE EXCEPTION '017 down refuses to delete template data'; END IF;
  IF to_regclass('documents.number_series') IS NOT NULL AND EXISTS (SELECT 1 FROM documents.number_series LIMIT 1) THEN RAISE EXCEPTION '017 down refuses to delete number series data'; END IF;
  IF to_regclass('documents.render_attempt') IS NOT NULL AND EXISTS (SELECT 1 FROM documents.render_attempt LIMIT 1) THEN RAISE EXCEPTION '017 down refuses to delete render attempt data'; END IF;
  IF to_regclass('documents.issue_attempt') IS NOT NULL AND EXISTS (SELECT 1 FROM documents.issue_attempt LIMIT 1) THEN RAISE EXCEPTION '017 down refuses to delete issue attempt data'; END IF;
  IF to_regclass('operations.delivery') IS NOT NULL AND EXISTS (SELECT 1 FROM operations.delivery LIMIT 1) THEN RAISE EXCEPTION '017 down refuses to delete delivery data'; END IF;
  IF to_regclass('operations.delivery_milestone') IS NOT NULL AND EXISTS (SELECT 1 FROM operations.delivery_milestone LIMIT 1) THEN RAISE EXCEPTION '017 down refuses to delete delivery milestone data'; END IF;
  IF to_regclass('operations.delivery_exception') IS NOT NULL AND EXISTS (SELECT 1 FROM operations.delivery_exception LIMIT 1) THEN RAISE EXCEPTION '017 down refuses to delete delivery exception data'; END IF;
  IF to_regclass('operations.delivery_event') IS NOT NULL AND EXISTS (SELECT 1 FROM operations.delivery_event LIMIT 1) THEN RAISE EXCEPTION '017 down refuses to delete delivery event data'; END IF;
  IF to_regclass('operations.task_activity') IS NOT NULL AND EXISTS (SELECT 1 FROM operations.task_activity LIMIT 1) THEN RAISE EXCEPTION '017 down refuses to delete task activity data'; END IF;
  IF to_regclass('operations.task_comment') IS NOT NULL AND EXISTS (SELECT 1 FROM operations.task_comment LIMIT 1) THEN RAISE EXCEPTION '017 down refuses to delete task comment data'; END IF;
  IF to_regclass('operations.task_dependency') IS NOT NULL AND EXISTS (SELECT 1 FROM operations.task_dependency LIMIT 1) THEN RAISE EXCEPTION '017 down refuses to delete task dependency data'; END IF;
  IF to_regclass('operations.task') IS NOT NULL AND EXISTS (SELECT 1 FROM operations.task LIMIT 1) THEN RAISE EXCEPTION '017 down refuses to delete task data'; END IF;
  IF to_regclass('operations.reminder_rule') IS NOT NULL AND EXISTS (SELECT 1 FROM operations.reminder_rule LIMIT 1) THEN RAISE EXCEPTION '017 down refuses to delete reminder data'; END IF;
  IF to_regclass('operations.scheduled_job') IS NOT NULL AND EXISTS (SELECT 1 FROM operations.scheduled_job LIMIT 1) THEN RAISE EXCEPTION '017 down refuses to delete scheduled job data'; END IF;
END;
$$;

DROP TABLE IF EXISTS documents.document_relation;
DROP TABLE IF EXISTS documents.document_line;
DROP TABLE IF EXISTS documents.document_review;
DROP TABLE IF EXISTS documents.document_transition;
DROP TABLE IF EXISTS documents.render_attempt;
DROP TABLE IF EXISTS documents.issue_attempt;
ALTER TABLE IF EXISTS documents.document DROP CONSTRAINT IF EXISTS document_current_version_fk;
DROP TABLE IF EXISTS documents.document_version;
DROP TABLE IF EXISTS documents.template_definition;
DROP TABLE IF EXISTS documents.number_series;
DROP TABLE IF EXISTS documents.document;
DROP SCHEMA IF EXISTS documents;
DROP TABLE IF EXISTS operations.delivery_milestone;
DROP TABLE IF EXISTS operations.delivery_exception;
DROP TABLE IF EXISTS operations.delivery_event;
DROP TABLE IF EXISTS operations.delivery;
DROP TABLE IF EXISTS operations.reminder_rule;
DROP TABLE IF EXISTS operations.scheduled_job;
DROP TABLE IF EXISTS operations.task_activity;
DROP TABLE IF EXISTS operations.task_comment;
DROP TABLE IF EXISTS operations.task_dependency;
DROP TABLE IF EXISTS operations.task;
DROP SCHEMA IF EXISTS operations;

DELETE FROM iam.role_permission
WHERE permission_id IN (SELECT id FROM iam.permission WHERE code IN ('delivery.progress', 'delivery.evidence', 'task.read', 'task.create', 'task.update', 'task.start', 'task.complete', 'task.cancel', 'task.reopen', 'task.reassign', 'task.dependency', 'organization.tree.read', 'user.list', 'access.grantable.read'));
DELETE FROM iam.permission WHERE code IN ('delivery.progress', 'delivery.evidence', 'task.read', 'task.create', 'task.update', 'task.start', 'task.complete', 'task.cancel', 'task.reopen', 'task.reassign', 'task.dependency', 'organization.tree.read', 'user.list', 'access.grantable.read');

ALTER TABLE iam.user_data_scope DROP CONSTRAINT IF EXISTS user_data_scope_resource_type_check;
ALTER TABLE iam.user_data_scope ADD CONSTRAINT user_data_scope_resource_type_check CHECK (resource_type IN ('USER', 'ORGANIZATION', 'CUSTOMER', 'ORDER', 'INVENTORY', 'FILE', 'DOCUMENT', 'TASK', 'AUDIT'));
COMMIT;
