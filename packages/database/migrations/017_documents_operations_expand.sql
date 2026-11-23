BEGIN;
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '30s';

CREATE SCHEMA IF NOT EXISTS documents;
CREATE SCHEMA IF NOT EXISTS operations;

ALTER TABLE iam.user_data_scope
  DROP CONSTRAINT IF EXISTS user_data_scope_resource_type_check;
ALTER TABLE iam.user_data_scope
  ADD CONSTRAINT user_data_scope_resource_type_check CHECK (
    resource_type IN ('USER', 'ORGANIZATION', 'CUSTOMER', 'ORDER', 'INVENTORY', 'FILE', 'DOCUMENT', 'DELIVERY', 'TASK', 'AUDIT')
  );

CREATE TABLE IF NOT EXISTS documents.document (
  id uuid PRIMARY KEY,
  organization_id uuid NOT NULL REFERENCES org.organization(id) ON DELETE RESTRICT,
  order_id uuid NOT NULL,
  document_type text NOT NULL CHECK (document_type IN ('QT', 'PI', 'SC', 'CI')),
  status text NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'REVIEW_PENDING', 'APPROVED', 'FINALIZED', 'ISSUED', 'VOIDED')),
  owner_user_id uuid,
  owner_group_id uuid,
  current_version_id uuid,
  document_number text,
  version bigint NOT NULL DEFAULT 1 CHECK (version > 0),
  created_by uuid NOT NULL,
  updated_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, id),
  FOREIGN KEY (organization_id, order_id) REFERENCES orders.order_header (organization_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (organization_id, owner_user_id) REFERENCES iam.user_account (organization_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (organization_id, owner_group_id) REFERENCES org.business_group (organization_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (organization_id, created_by) REFERENCES iam.user_account (organization_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (organization_id, updated_by) REFERENCES iam.user_account (organization_id, id) ON DELETE RESTRICT,
  CHECK (document_number IS NULL OR length(document_number) BETWEEN 1 AND 128),
  CHECK (owner_user_id IS NOT NULL OR owner_group_id IS NOT NULL)
);
CREATE UNIQUE INDEX IF NOT EXISTS document_number_uq ON documents.document (organization_id, document_number) WHERE document_number IS NOT NULL;
CREATE INDEX IF NOT EXISTS document_order_updated_idx ON documents.document (organization_id, order_id, updated_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS document_scope_status_idx ON documents.document (organization_id, owner_user_id, owner_group_id, status, updated_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS document_order_fk_idx ON documents.document (organization_id, order_id);
CREATE INDEX IF NOT EXISTS document_owner_user_fk_idx ON documents.document (organization_id, owner_user_id);
CREATE INDEX IF NOT EXISTS document_owner_group_fk_idx ON documents.document (organization_id, owner_group_id);
CREATE INDEX IF NOT EXISTS document_created_by_fk_idx ON documents.document (organization_id, created_by);
CREATE INDEX IF NOT EXISTS document_updated_by_fk_idx ON documents.document (organization_id, updated_by);

CREATE TABLE IF NOT EXISTS documents.document_version (
  id uuid PRIMARY KEY,
  organization_id uuid NOT NULL,
  document_id uuid NOT NULL,
  version_no integer NOT NULL CHECK (version_no > 0),
  status text NOT NULL CHECK (status IN ('DRAFT', 'REVIEW_PENDING', 'APPROVED', 'FINALIZED', 'ISSUED', 'VOIDED')),
  template_key text NOT NULL CHECK (length(template_key) BETWEEN 1 AND 128),
  template_version integer NOT NULL CHECK (template_version > 0),
  schema_version integer NOT NULL CHECK (schema_version > 0),
  snapshot jsonb NOT NULL CHECK (jsonb_typeof(snapshot) = 'object'),
  content_hash text NOT NULL CHECK (length(content_hash) BETWEEN 1 AND 256),
  render_status text NOT NULL DEFAULT 'NOT_REQUESTED' CHECK (render_status IN ('NOT_REQUESTED', 'QUEUED', 'RENDERING', 'SUCCEEDED', 'FAILED')),
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, id),
  UNIQUE (document_id, version_no),
  FOREIGN KEY (organization_id, document_id) REFERENCES documents.document (organization_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (organization_id, created_by) REFERENCES iam.user_account (organization_id, id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS document_version_document_created_idx ON documents.document_version (document_id, created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS document_version_document_fk_idx ON documents.document_version (organization_id, document_id);
CREATE INDEX IF NOT EXISTS document_version_created_by_fk_idx ON documents.document_version (organization_id, created_by);
CREATE INDEX IF NOT EXISTS document_version_render_pending_idx ON documents.document_version (organization_id, render_status, created_at, id) WHERE render_status IN ('QUEUED', 'RENDERING');
CREATE INDEX IF NOT EXISTS document_version_render_failed_idx ON documents.document_version (organization_id, created_at DESC, id) WHERE render_status = 'FAILED';
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'document_current_version_fk') THEN
    ALTER TABLE documents.document ADD CONSTRAINT document_current_version_fk
      FOREIGN KEY (organization_id, current_version_id) REFERENCES documents.document_version (organization_id, id) ON DELETE RESTRICT;
  END IF;
END;
$$;
CREATE INDEX IF NOT EXISTS document_current_version_idx ON documents.document (organization_id, current_version_id);

CREATE TABLE IF NOT EXISTS documents.document_line (
  id uuid PRIMARY KEY,
  organization_id uuid NOT NULL,
  version_id uuid NOT NULL,
  line_no integer NOT NULL CHECK (line_no > 0),
  source_line_id uuid,
  sku_id uuid,
  description text NOT NULL CHECK (length(description) BETWEEN 1 AND 512),
  quantity numeric(18,6) NOT NULL CHECK (quantity > 0),
  unit_price numeric(19,4) NOT NULL CHECK (unit_price >= 0),
  amount numeric(19,4) NOT NULL CHECK (amount >= 0),
  currency char(3) NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, id),
  UNIQUE (version_id, line_no),
  FOREIGN KEY (organization_id, version_id) REFERENCES documents.document_version (organization_id, id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS document_line_version_idx ON documents.document_line (organization_id, version_id, line_no, id);
CREATE INDEX IF NOT EXISTS document_line_source_line_idx ON documents.document_line (organization_id, source_line_id, id) WHERE source_line_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS document_line_sku_idx ON documents.document_line (organization_id, sku_id, id) WHERE sku_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS documents.document_relation (
  id uuid PRIMARY KEY,
  organization_id uuid NOT NULL,
  from_document_id uuid NOT NULL,
  to_document_id uuid NOT NULL,
  relation_type text NOT NULL CHECK (relation_type IN ('SUPERSEDES', 'DERIVED_FROM', 'REFERENCES', 'ATTACHED_TO')),
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, id),
  UNIQUE (organization_id, from_document_id, to_document_id, relation_type),
  CHECK (from_document_id <> to_document_id),
  FOREIGN KEY (organization_id, from_document_id) REFERENCES documents.document (organization_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (organization_id, to_document_id) REFERENCES documents.document (organization_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (organization_id, created_by) REFERENCES iam.user_account (organization_id, id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS document_relation_from_idx ON documents.document_relation (organization_id, from_document_id, created_at DESC, id);
CREATE INDEX IF NOT EXISTS document_relation_to_idx ON documents.document_relation (organization_id, to_document_id, created_at DESC, id);
CREATE INDEX IF NOT EXISTS document_relation_created_by_fk_idx ON documents.document_relation (organization_id, created_by, id);

CREATE TABLE IF NOT EXISTS documents.document_review (
  id uuid PRIMARY KEY,
  organization_id uuid NOT NULL,
  document_id uuid NOT NULL,
  version_id uuid NOT NULL,
  decision text NOT NULL CHECK (decision IN ('SUBMITTED', 'APPROVED', 'REJECTED')),
  actor_user_id uuid NOT NULL,
  reason text,
  note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, id),
  FOREIGN KEY (organization_id, document_id) REFERENCES documents.document (organization_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (organization_id, version_id) REFERENCES documents.document_version (organization_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (organization_id, actor_user_id) REFERENCES iam.user_account (organization_id, id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS document_review_document_idx ON documents.document_review (organization_id, document_id, created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS document_review_version_idx ON documents.document_review (organization_id, version_id, created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS document_review_actor_fk_idx ON documents.document_review (organization_id, actor_user_id, id);

CREATE TABLE IF NOT EXISTS documents.document_transition (
  id uuid PRIMARY KEY,
  organization_id uuid NOT NULL,
  document_id uuid NOT NULL,
  version_id uuid,
  from_status text,
  to_status text NOT NULL CHECK (to_status IN ('DRAFT', 'REVIEW_PENDING', 'APPROVED', 'FINALIZED', 'ISSUED', 'VOIDED')),
  command text NOT NULL CHECK (length(command) BETWEEN 1 AND 128),
  actor_user_id uuid NOT NULL,
  request_id uuid NOT NULL,
  reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, id),
  FOREIGN KEY (organization_id, document_id) REFERENCES documents.document (organization_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (organization_id, version_id) REFERENCES documents.document_version (organization_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (organization_id, actor_user_id) REFERENCES iam.user_account (organization_id, id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS document_transition_document_idx ON documents.document_transition (organization_id, document_id, created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS document_transition_version_idx ON documents.document_transition (organization_id, version_id, id) WHERE version_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS document_transition_actor_fk_idx ON documents.document_transition (organization_id, actor_user_id, id);

CREATE TABLE IF NOT EXISTS documents.template_definition (
  id uuid PRIMARY KEY,
  organization_id uuid REFERENCES org.organization(id) ON DELETE RESTRICT,
  template_key text NOT NULL CHECK (length(template_key) BETWEEN 1 AND 128),
  version integer NOT NULL CHECK (version > 0),
  document_type text NOT NULL CHECK (document_type IN ('QT', 'PI', 'SC', 'CI')),
  schema_version integer NOT NULL CHECK (schema_version > 0),
  renderer_key text NOT NULL CHECK (length(renderer_key) BETWEEN 1 AND 128),
  status text NOT NULL CHECK (status IN ('DRAFT', 'ACTIVE', 'RETIRED')),
  definition jsonb NOT NULL CHECK (jsonb_typeof(definition) = 'object'),
  content_hash text NOT NULL CHECK (length(content_hash) BETWEEN 1 AND 256),
  valid_from timestamptz NOT NULL,
  valid_to timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, template_key, version),
  CHECK (valid_to IS NULL OR valid_to > valid_from)
);
CREATE INDEX IF NOT EXISTS template_definition_active_idx ON documents.template_definition (organization_id, template_key, document_type, version DESC, id) WHERE status = 'ACTIVE' AND valid_to IS NULL;
CREATE INDEX IF NOT EXISTS template_definition_organization_idx ON documents.template_definition (organization_id, id);

CREATE TABLE IF NOT EXISTS documents.number_series (
  id uuid PRIMARY KEY,
  organization_id uuid NOT NULL REFERENCES org.organization(id) ON DELETE RESTRICT,
  document_type text NOT NULL CHECK (document_type IN ('QT', 'PI', 'SC', 'CI')),
  period_key text NOT NULL CHECK (length(period_key) BETWEEN 1 AND 32),
  prefix text NOT NULL CHECK (length(prefix) BETWEEN 0 AND 32),
  next_value bigint NOT NULL CHECK (next_value > 0),
  padding integer NOT NULL DEFAULT 6 CHECK (padding BETWEEN 1 AND 32),
  version bigint NOT NULL DEFAULT 1 CHECK (version > 0),
  UNIQUE (organization_id, document_type, period_key)
);
CREATE INDEX IF NOT EXISTS number_series_organization_idx ON documents.number_series (organization_id, document_type, period_key);

CREATE TABLE IF NOT EXISTS documents.render_attempt (
  id uuid PRIMARY KEY,
  organization_id uuid NOT NULL,
  version_id uuid NOT NULL,
  attempt_no integer NOT NULL CHECK (attempt_no > 0),
  status text NOT NULL CHECK (status IN ('PENDING', 'RUNNING', 'SUCCEEDED', 'FAILED')),
  file_id uuid,
  error_code text,
  lease_owner text,
  lease_expires_at timestamptz,
  started_at timestamptz,
  finished_at timestamptz,
  trace_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, id),
  UNIQUE (version_id, attempt_no),
  FOREIGN KEY (organization_id, version_id) REFERENCES documents.document_version (organization_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (organization_id, file_id) REFERENCES files.file_object (organization_id, id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS render_attempt_version_idx ON documents.render_attempt (organization_id, version_id, created_at DESC, id);
CREATE INDEX IF NOT EXISTS render_attempt_pending_idx ON documents.render_attempt (organization_id, status, created_at, id) WHERE status = 'PENDING';
CREATE INDEX IF NOT EXISTS render_attempt_file_fk_idx ON documents.render_attempt (organization_id, file_id, id) WHERE file_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS documents.issue_attempt (
  id uuid PRIMARY KEY,
  organization_id uuid NOT NULL,
  version_id uuid NOT NULL,
  channel text NOT NULL CHECK (length(channel) BETWEEN 1 AND 64),
  recipient_fingerprint text NOT NULL CHECK (length(recipient_fingerprint) BETWEEN 1 AND 256),
  status text NOT NULL CHECK (status IN ('PENDING', 'SENT', 'FAILED', 'CANCELLED')),
  provider_message_id text,
  error_code text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, id),
  UNIQUE (version_id, channel, recipient_fingerprint),
  FOREIGN KEY (organization_id, version_id) REFERENCES documents.document_version (organization_id, id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS issue_attempt_version_idx ON documents.issue_attempt (organization_id, version_id, created_at DESC, id);
CREATE INDEX IF NOT EXISTS issue_attempt_pending_idx ON documents.issue_attempt (organization_id, status, created_at, id) WHERE status = 'PENDING';

CREATE TABLE IF NOT EXISTS operations.delivery (
  id uuid PRIMARY KEY,
  organization_id uuid NOT NULL,
  order_id uuid NOT NULL,
  owner_user_id uuid,
  owner_group_id uuid,
  status text NOT NULL DEFAULT 'PLANNED' CHECK (status IN ('PLANNED', 'IN_PROGRESS', 'COMPLETED', 'BLOCKED', 'CANCELLED')),
  current_milestone text,
  version bigint NOT NULL DEFAULT 1 CHECK (version > 0),
  created_by uuid NOT NULL,
  updated_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, id),
  UNIQUE (organization_id, order_id),
  FOREIGN KEY (organization_id, order_id) REFERENCES orders.order_header (organization_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (organization_id, owner_user_id) REFERENCES iam.user_account (organization_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (organization_id, owner_group_id) REFERENCES org.business_group (organization_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (organization_id, created_by) REFERENCES iam.user_account (organization_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (organization_id, updated_by) REFERENCES iam.user_account (organization_id, id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS delivery_status_idx ON operations.delivery (organization_id, status, updated_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS delivery_owner_user_idx ON operations.delivery (organization_id, owner_user_id, status, updated_at DESC, id);
CREATE INDEX IF NOT EXISTS delivery_owner_group_idx ON operations.delivery (organization_id, owner_group_id, status, updated_at DESC, id);
CREATE INDEX IF NOT EXISTS delivery_order_fk_idx ON operations.delivery (organization_id, order_id);
CREATE INDEX IF NOT EXISTS delivery_created_by_fk_idx ON operations.delivery (organization_id, created_by, id);
CREATE INDEX IF NOT EXISTS delivery_updated_by_fk_idx ON operations.delivery (organization_id, updated_by, id);

CREATE TABLE IF NOT EXISTS operations.delivery_milestone (
  id uuid PRIMARY KEY,
  organization_id uuid NOT NULL,
  delivery_id uuid NOT NULL,
  code text NOT NULL CHECK (length(code) BETWEEN 1 AND 128),
  sequence_no integer NOT NULL CHECK (sequence_no > 0),
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'COMPLETED', 'SKIPPED')),
  planned_at timestamptz,
  actual_at timestamptz,
  location text,
  note text,
  completed_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, id),
  UNIQUE (delivery_id, code),
  UNIQUE (delivery_id, sequence_no),
  FOREIGN KEY (organization_id, delivery_id) REFERENCES operations.delivery (organization_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (organization_id, completed_by) REFERENCES iam.user_account (organization_id, id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS delivery_milestone_delivery_idx ON operations.delivery_milestone (organization_id, delivery_id, sequence_no, id);
CREATE INDEX IF NOT EXISTS delivery_milestone_pending_idx ON operations.delivery_milestone (organization_id, planned_at, id) WHERE status = 'PENDING';
CREATE INDEX IF NOT EXISTS delivery_milestone_completed_by_fk_idx ON operations.delivery_milestone (organization_id, completed_by, id) WHERE completed_by IS NOT NULL;

CREATE TABLE IF NOT EXISTS operations.delivery_exception (
  id uuid PRIMARY KEY,
  organization_id uuid NOT NULL,
  delivery_id uuid NOT NULL,
  category text NOT NULL CHECK (length(category) BETWEEN 1 AND 128),
  severity text NOT NULL CHECK (severity IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
  summary text NOT NULL CHECK (length(summary) BETWEEN 1 AND 512),
  details text,
  status text NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'ACKNOWLEDGED', 'RESOLVED', 'CANCELLED')),
  resolution text,
  reported_by uuid NOT NULL,
  reported_at timestamptz NOT NULL DEFAULT now(),
  resolved_by uuid,
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, id),
  FOREIGN KEY (organization_id, delivery_id) REFERENCES operations.delivery (organization_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (organization_id, reported_by) REFERENCES iam.user_account (organization_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (organization_id, resolved_by) REFERENCES iam.user_account (organization_id, id) ON DELETE RESTRICT,
  CHECK ((status = 'RESOLVED' AND resolved_at IS NOT NULL AND resolved_by IS NOT NULL) OR status <> 'RESOLVED')
);
CREATE INDEX IF NOT EXISTS delivery_exception_delivery_idx ON operations.delivery_exception (organization_id, delivery_id, status, created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS delivery_exception_open_severity_idx ON operations.delivery_exception (organization_id, severity, created_at DESC, id) WHERE status IN ('OPEN', 'ACKNOWLEDGED');
CREATE INDEX IF NOT EXISTS delivery_exception_reported_by_fk_idx ON operations.delivery_exception (organization_id, reported_by, id);
CREATE INDEX IF NOT EXISTS delivery_exception_resolved_by_fk_idx ON operations.delivery_exception (organization_id, resolved_by, id) WHERE resolved_by IS NOT NULL;

CREATE TABLE IF NOT EXISTS operations.delivery_event (
  id uuid PRIMARY KEY,
  organization_id uuid NOT NULL,
  delivery_id uuid NOT NULL,
  event_type text NOT NULL CHECK (length(event_type) BETWEEN 1 AND 128),
  payload jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(payload) = 'object'),
  actor_user_id uuid,
  source_event_id uuid,
  request_id uuid,
  trace_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, id),
  FOREIGN KEY (organization_id, delivery_id) REFERENCES operations.delivery (organization_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (organization_id, actor_user_id) REFERENCES iam.user_account (organization_id, id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS delivery_event_delivery_idx ON operations.delivery_event (organization_id, delivery_id, created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS delivery_event_actor_fk_idx ON operations.delivery_event (organization_id, actor_user_id, id) WHERE actor_user_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS delivery_event_source_unique_idx ON operations.delivery_event (organization_id, delivery_id, source_event_id) WHERE source_event_id IS NOT NULL;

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
CREATE INDEX IF NOT EXISTS task_organization_status_due_idx ON operations.task (organization_id, status, due_at, id);
CREATE INDEX IF NOT EXISTS task_organization_assignee_idx ON operations.task (organization_id, assignee_user_id, status, due_at, id);
CREATE INDEX IF NOT EXISTS task_organization_group_idx ON operations.task (organization_id, owner_group_id, status, due_at, id);
CREATE INDEX IF NOT EXISTS task_source_idx ON operations.task (organization_id, source_type, source_id, id);
CREATE INDEX IF NOT EXISTS task_created_by_fk_idx ON operations.task (organization_id, created_by, id);
CREATE INDEX IF NOT EXISTS task_updated_by_fk_idx ON operations.task (organization_id, updated_by, id);
CREATE INDEX IF NOT EXISTS task_overdue_idx ON operations.task (organization_id, due_at, id) WHERE due_at IS NOT NULL AND status IN ('TODO', 'IN_PROGRESS');
CREATE UNIQUE INDEX IF NOT EXISTS task_system_occurrence_idx ON operations.task (organization_id, rule_key, source_type, source_id, occurrence_key) WHERE origin = 'SYSTEM' AND rule_key IS NOT NULL AND source_type IS NOT NULL AND source_id IS NOT NULL AND occurrence_key IS NOT NULL;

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
CREATE INDEX IF NOT EXISTS task_dependency_task_idx ON operations.task_dependency (organization_id, task_id, depends_on_task_id);
CREATE INDEX IF NOT EXISTS task_dependency_target_idx ON operations.task_dependency (organization_id, depends_on_task_id, task_id);
CREATE INDEX IF NOT EXISTS task_dependency_created_by_idx ON operations.task_dependency (organization_id, created_by, created_at DESC, task_id, depends_on_task_id);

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
CREATE INDEX IF NOT EXISTS task_comment_task_idx ON operations.task_comment (organization_id, task_id, created_at, id);
CREATE INDEX IF NOT EXISTS task_comment_author_fk_idx ON operations.task_comment (organization_id, author_user_id, id);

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
CREATE INDEX IF NOT EXISTS task_activity_task_idx ON operations.task_activity (organization_id, task_id, occurred_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS task_activity_actor_fk_idx ON operations.task_activity (organization_id, actor_user_id, id) WHERE actor_user_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS operations.reminder_rule (
  id uuid PRIMARY KEY,
  organization_id uuid REFERENCES org.organization(id) ON DELETE RESTRICT,
  rule_key text NOT NULL CHECK (length(rule_key) BETWEEN 1 AND 128),
  manifest_version integer NOT NULL CHECK (manifest_version > 0),
  enabled boolean NOT NULL DEFAULT true,
  config jsonb NOT NULL CHECK (jsonb_typeof(config) = 'object'),
  effective_from timestamptz NOT NULL,
  effective_to timestamptz,
  version bigint NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (effective_to IS NULL OR effective_to > effective_from)
);
CREATE UNIQUE INDEX IF NOT EXISTS reminder_rule_active_uq ON operations.reminder_rule (organization_id, rule_key) WHERE enabled AND effective_to IS NULL;
CREATE INDEX IF NOT EXISTS reminder_rule_effective_idx ON operations.reminder_rule (organization_id, rule_key, effective_from DESC, id);

CREATE TABLE IF NOT EXISTS operations.scheduled_job (
  id uuid PRIMARY KEY,
  job_type text NOT NULL CHECK (length(job_type) BETWEEN 1 AND 128),
  dedupe_key text NOT NULL CHECK (length(dedupe_key) BETWEEN 1 AND 256),
  payload jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(payload) = 'object'),
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'RUNNING', 'RETRY', 'SUCCEEDED', 'FAILED', 'CANCELLED')),
  run_at timestamptz NOT NULL,
  attempt integer NOT NULL DEFAULT 0 CHECK (attempt >= 0),
  max_attempts integer NOT NULL DEFAULT 5 CHECK (max_attempts > 0),
  lease_owner text,
  lease_expires_at timestamptz,
  last_error_code text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (job_type, dedupe_key),
  CHECK (attempt <= max_attempts)
);
CREATE INDEX IF NOT EXISTS scheduled_job_ready_idx ON operations.scheduled_job (run_at, id) WHERE status IN ('PENDING', 'RETRY');
CREATE INDEX IF NOT EXISTS scheduled_job_lease_idx ON operations.scheduled_job (lease_expires_at, id) WHERE status = 'RUNNING';
CREATE INDEX IF NOT EXISTS scheduled_job_status_idx ON operations.scheduled_job (status, updated_at DESC, id);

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

CREATE TEMP TABLE joyho40_new_role_grants ON COMMIT DROP AS
SELECT role.id AS role_id, permission.id AS permission_id
FROM iam.role
JOIN iam.permission ON permission.code = ANY (ARRAY['delivery.progress', 'delivery.evidence', 'task.start', 'task.dependency', 'organization.tree.read', 'user.list', 'access.grantable.read'])
WHERE role.code = 'SUPER_ADMIN' AND role.is_system
  AND NOT EXISTS (SELECT 1 FROM iam.role_permission existing WHERE existing.role_id = role.id AND existing.permission_id = permission.id);
INSERT INTO iam.role_permission (role_id, permission_id)
SELECT role.id, permission.id
FROM iam.role
JOIN iam.permission ON permission.code = ANY (ARRAY['delivery.progress', 'delivery.evidence', 'task.start', 'task.dependency', 'organization.tree.read', 'user.list', 'access.grantable.read'])
WHERE role.code = 'SUPER_ADMIN' AND role.is_system
ON CONFLICT DO NOTHING;
INSERT INTO joyho40_new_role_grants (role_id, permission_id)
SELECT role.id, permission.id
FROM iam.role
JOIN iam.permission ON permission.code = ANY (ARRAY['organization.tree.read', 'user.list'])
WHERE role.code IN ('GROUP_LEADER', 'SALES') AND role.is_system
  AND NOT EXISTS (SELECT 1 FROM iam.role_permission existing WHERE existing.role_id = role.id AND existing.permission_id = permission.id);
INSERT INTO iam.role_permission (role_id, permission_id)
SELECT role.id, permission.id
FROM iam.role
JOIN iam.permission ON permission.code = ANY (ARRAY['organization.tree.read', 'user.list'])
WHERE role.code IN ('GROUP_LEADER', 'SALES') AND role.is_system
ON CONFLICT DO NOTHING;

CREATE TEMP TABLE joyho40_super_admin_scope_backfill ON COMMIT DROP AS
SELECT DISTINCT u.organization_id, u.id AS user_id
FROM iam.user_account u
JOIN iam.user_role_binding binding ON binding.organization_id = u.organization_id AND binding.user_id = u.id
JOIN iam.role role ON role.id = binding.role_id
LEFT JOIN iam.user_data_scope scope ON scope.organization_id = u.organization_id AND scope.user_id = u.id AND scope.resource_type = 'DELIVERY'
WHERE u.status = 'ACTIVE' AND role.is_system AND role.code = 'SUPER_ADMIN'
  AND binding.valid_from <= now() AND (binding.valid_to IS NULL OR binding.valid_to > now())
  AND (scope.id IS NULL OR scope.scope_type <> 'ALL_ORG');
CREATE TEMP TABLE joyho40_affected_authz_users ON COMMIT DROP AS
SELECT DISTINCT binding.organization_id, binding.user_id
FROM iam.user_role_binding binding
JOIN joyho40_new_role_grants grant_change ON grant_change.role_id = binding.role_id
JOIN iam.user_account user_account ON user_account.organization_id = binding.organization_id AND user_account.id = binding.user_id
WHERE user_account.status = 'ACTIVE'
  AND binding.valid_from <= now() AND (binding.valid_to IS NULL OR binding.valid_to > now())
UNION
SELECT organization_id, user_id FROM joyho40_super_admin_scope_backfill;
INSERT INTO iam.user_data_scope (id, organization_id, user_id, resource_type, scope_type, version)
SELECT gen_random_uuid(), organization_id, user_id, 'DELIVERY', 'ALL_ORG', 1 FROM joyho40_super_admin_scope_backfill
ON CONFLICT (organization_id, user_id, resource_type) DO UPDATE
SET scope_type = 'ALL_ORG', version = iam.user_data_scope.version + 1, updated_at = now();
UPDATE iam.user_account user_account
SET authz_version = user_account.authz_version + 1, session_epoch = user_account.session_epoch + 1, updated_at = now()
FROM joyho40_affected_authz_users affected
WHERE user_account.organization_id = affected.organization_id AND user_account.id = affected.user_id;
UPDATE iam.session session
SET authz_version = user_account.authz_version, session_epoch = user_account.session_epoch, revoked_at = COALESCE(session.revoked_at, now())
FROM iam.user_account user_account
JOIN joyho40_affected_authz_users affected ON affected.organization_id = user_account.organization_id AND affected.user_id = user_account.id
WHERE session.organization_id = user_account.organization_id AND session.user_id = user_account.id;

COMMIT;
