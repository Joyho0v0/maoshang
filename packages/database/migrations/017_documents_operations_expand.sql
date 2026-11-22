BEGIN;
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '30s';

CREATE SCHEMA IF NOT EXISTS operations;

ALTER TABLE iam.user_data_scope
  DROP CONSTRAINT IF EXISTS user_data_scope_resource_type_check;
ALTER TABLE iam.user_data_scope
  ADD CONSTRAINT user_data_scope_resource_type_check CHECK (
    resource_type IN ('USER', 'ORGANIZATION', 'CUSTOMER', 'ORDER', 'INVENTORY', 'FILE', 'DOCUMENT', 'DELIVERY', 'TASK', 'AUDIT')
  );

CREATE TABLE IF NOT EXISTS operations.task (
  id uuid PRIMARY KEY,
  organization_id uuid NOT NULL REFERENCES org.organization(id) ON DELETE RESTRICT,
  owner_group_id uuid NOT NULL,
  origin text NOT NULL CHECK (origin IN ('MANUAL', 'SYSTEM')),
  task_type text NOT NULL CHECK (length(task_type) BETWEEN 1 AND 128),
  source_type text,
  source_id uuid,
  rule_key text,
  occurrence_key text,
  title text NOT NULL CHECK (length(title) BETWEEN 1 AND 512),
  description text CHECK (description IS NULL OR length(description) <= 8192),
  assignee_user_id uuid,
  due_at timestamptz,
  time_zone text NOT NULL CHECK (length(time_zone) BETWEEN 1 AND 128),
  priority text NOT NULL DEFAULT 'MEDIUM' CHECK (priority IN ('LOW', 'MEDIUM', 'HIGH', 'URGENT')),
  status text NOT NULL DEFAULT 'TODO' CHECK (status IN ('TODO', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED')),
  progress integer NOT NULL DEFAULT 0 CHECK (progress BETWEEN 0 AND 100),
  completion_mode text NOT NULL CHECK (completion_mode IN ('MANUAL_ACTION', 'SOURCE_EVENT')),
  version bigint NOT NULL DEFAULT 1 CHECK (version > 0),
  created_by uuid NOT NULL,
  updated_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, id),
  FOREIGN KEY (organization_id, owner_group_id) REFERENCES org.business_group (organization_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (organization_id, assignee_user_id) REFERENCES iam.user_account (organization_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (organization_id, created_by) REFERENCES iam.user_account (organization_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (organization_id, updated_by) REFERENCES iam.user_account (organization_id, id) ON DELETE RESTRICT,
  CONSTRAINT task_progress_range_check CHECK (progress BETWEEN 0 AND 100)
);

CREATE INDEX IF NOT EXISTS task_organization_status_due_idx
  ON operations.task (organization_id, status, due_at, id);
CREATE INDEX IF NOT EXISTS task_organization_assignee_idx
  ON operations.task (organization_id, assignee_user_id, status, due_at, id);
CREATE INDEX IF NOT EXISTS task_organization_group_idx
  ON operations.task (organization_id, owner_group_id, status, due_at, id);
CREATE INDEX IF NOT EXISTS task_source_idx
  ON operations.task (organization_id, source_type, source_id, id);
CREATE UNIQUE INDEX IF NOT EXISTS task_system_occurrence_idx
  ON operations.task (organization_id, rule_key, source_type, source_id, occurrence_key)
  WHERE origin = 'SYSTEM' AND rule_key IS NOT NULL AND source_type IS NOT NULL AND source_id IS NOT NULL AND occurrence_key IS NOT NULL;

CREATE TABLE IF NOT EXISTS operations.task_dependency (
  organization_id uuid NOT NULL REFERENCES org.organization(id) ON DELETE RESTRICT,
  task_id uuid NOT NULL,
  depends_on_task_id uuid NOT NULL,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id, task_id, depends_on_task_id),
  UNIQUE (task_id, depends_on_task_id),
  CHECK (task_id <> depends_on_task_id),
  FOREIGN KEY (organization_id, task_id) REFERENCES operations.task (organization_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (organization_id, depends_on_task_id) REFERENCES operations.task (organization_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (organization_id, created_by) REFERENCES iam.user_account (organization_id, id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS task_dependency_target_idx
  ON operations.task_dependency (organization_id, depends_on_task_id, task_id);

CREATE TABLE IF NOT EXISTS operations.task_comment (
  id uuid PRIMARY KEY,
  organization_id uuid NOT NULL REFERENCES org.organization(id) ON DELETE RESTRICT,
  task_id uuid NOT NULL,
  author_user_id uuid NOT NULL,
  body text NOT NULL CHECK (length(body) BETWEEN 1 AND 8192),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, id),
  FOREIGN KEY (organization_id, task_id) REFERENCES operations.task (organization_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (organization_id, author_user_id) REFERENCES iam.user_account (organization_id, id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS task_comment_task_idx
  ON operations.task_comment (organization_id, task_id, created_at, id);

CREATE TABLE IF NOT EXISTS operations.task_activity (
  id uuid PRIMARY KEY,
  organization_id uuid NOT NULL REFERENCES org.organization(id) ON DELETE RESTRICT,
  task_id uuid NOT NULL,
  action text NOT NULL CHECK (length(action) BETWEEN 1 AND 128),
  actor_user_id uuid,
  reason text CHECK (reason IS NULL OR length(reason) <= 2048),
  note text CHECK (note IS NULL OR length(note) <= 8192),
  request_id uuid NOT NULL,
  trace_id uuid,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, id),
  FOREIGN KEY (organization_id, task_id) REFERENCES operations.task (organization_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (organization_id, actor_user_id) REFERENCES iam.user_account (organization_id, id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS task_activity_task_idx
  ON operations.task_activity (organization_id, task_id, occurred_at DESC, id DESC);

INSERT INTO iam.permission (id, code, description, is_system) VALUES
  ('00000000-0000-4000-8000-000000002091', 'delivery.progress', 'Advance delivery progress', true),
  ('00000000-0000-4000-8000-000000002092', 'delivery.evidence', 'Manage delivery evidence', true),
  ('00000000-0000-4000-8000-000000002101', 'task.read', 'Read tasks', true),
  ('00000000-0000-4000-8000-000000002102', 'task.create', 'Create manual tasks', true),
  ('00000000-0000-4000-8000-000000002103', 'task.update', 'Update task fields', true),
  ('00000000-0000-4000-8000-000000002104', 'task.start', 'Start tasks', true),
  ('00000000-0000-4000-8000-000000002105', 'task.complete', 'Complete tasks', true),
  ('00000000-0000-4000-8000-000000002106', 'task.cancel', 'Cancel tasks', true),
  ('00000000-0000-4000-8000-000000002107', 'task.reopen', 'Reopen tasks', true),
  ('00000000-0000-4000-8000-000000002108', 'task.reassign', 'Reassign tasks', true),
  ('00000000-0000-4000-8000-000000002109', 'task.dependency', 'Manage task dependencies', true),
  ('00000000-0000-4000-8000-000000002110', 'organization.tree.read', 'Read the organization tree', true),
  ('00000000-0000-4000-8000-000000002111', 'user.list', 'List organization users', true),
  ('00000000-0000-4000-8000-000000002112', 'access.grantable.read', 'Read grantable access catalog', true)
ON CONFLICT (code) DO NOTHING;

INSERT INTO iam.role_permission (role_id, permission_id)
SELECT role.id, permission.id
FROM iam.role
JOIN iam.permission ON permission.code = ANY (ARRAY[
  'delivery.progress', 'delivery.evidence', 'task.start', 'task.dependency',
  'organization.tree.read', 'user.list', 'access.grantable.read'
])
WHERE role.code = 'SUPER_ADMIN' AND role.is_system
ON CONFLICT DO NOTHING;

INSERT INTO iam.role_permission (role_id, permission_id)
SELECT role.id, permission.id
FROM iam.role
JOIN iam.permission ON permission.code = ANY (ARRAY['organization.tree.read', 'user.list'])
WHERE role.code IN ('GROUP_LEADER', 'SALES') AND role.is_system
ON CONFLICT DO NOTHING;

COMMIT;
