BEGIN;
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '30s';

DROP TABLE IF EXISTS operations.task_activity;
DROP TABLE IF EXISTS operations.task_comment;
DROP TABLE IF EXISTS operations.task_dependency;
DROP TABLE IF EXISTS operations.task;
DROP SCHEMA IF EXISTS operations;

DELETE FROM iam.role_permission
WHERE permission_id IN (SELECT id FROM iam.permission WHERE code IN (
  'delivery.progress', 'delivery.evidence', 'task.read', 'task.create', 'task.update', 'task.start', 'task.complete',
  'task.cancel', 'task.reopen', 'task.reassign', 'task.dependency',
  'organization.tree.read', 'user.list', 'access.grantable.read'
));
DELETE FROM iam.permission WHERE code IN (
  'delivery.progress', 'delivery.evidence', 'task.read', 'task.create', 'task.update', 'task.start', 'task.complete',
  'task.cancel', 'task.reopen', 'task.reassign', 'task.dependency',
  'organization.tree.read', 'user.list', 'access.grantable.read'
);

ALTER TABLE iam.user_data_scope
  DROP CONSTRAINT IF EXISTS user_data_scope_resource_type_check;
ALTER TABLE iam.user_data_scope
  ADD CONSTRAINT user_data_scope_resource_type_check CHECK (
    resource_type IN ('USER', 'ORGANIZATION', 'CUSTOMER', 'ORDER', 'INVENTORY', 'FILE', 'DOCUMENT', 'TASK', 'AUDIT')
  );

COMMIT;
