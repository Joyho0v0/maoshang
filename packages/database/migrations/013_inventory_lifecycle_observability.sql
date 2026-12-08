BEGIN;
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '30s';

-- This successor migration is intentionally additive.  Lock the organization
-- catalog before creating any object so a deployment rehearsal can prove that
-- lock_timeout aborts the whole transaction without partial observability
-- schema.  No historical inventory ledger is rewritten.
LOCK TABLE org.organization IN SHARE MODE;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
      FROM iam.service_principal p
     WHERE p.service_code = 'INVENTORY_LIFECYCLE_WORKER'
       AND p.id <> iam.inventory_service_principal_uuid(p.organization_id, p.service_code)
  ) THEN
    RAISE EXCEPTION 'inventory lifecycle service principal identity is not stable';
  END IF;
END;
$$;

CREATE TABLE IF NOT EXISTS inventory.lifecycle_run (
  id uuid PRIMARY KEY,
  organization_id uuid NOT NULL REFERENCES org.organization(id) ON DELETE RESTRICT,
  run_kind text NOT NULL CHECK (run_kind IN ('EXPIRY', 'RECONCILIATION')),
  worker_run_id uuid NOT NULL,
  request_id uuid NOT NULL,
  actor_service_principal_id uuid,
  observed_service_principal_id uuid,
  status text NOT NULL CHECK (status IN ('RUNNING', 'SUCCEEDED', 'UNHEALTHY', 'FAILED')),
  failure_code text CHECK (failure_code IS NULL OR failure_code IN (
    'SERVICE_PRINCIPAL_MISSING', 'SERVICE_PRINCIPAL_DISABLED', 'SERVICE_PRINCIPAL_INVALID',
    'LEASE_EXPIRED', 'EXPIRY_EXECUTION_FAILED', 'RECONCILIATION_EXECUTION_FAILED',
    'RECONCILIATION_MISMATCH', 'ALERT_SINK_UNAVAILABLE'
  )),
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  started_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, id),
  UNIQUE (organization_id, run_kind, worker_run_id),
  FOREIGN KEY (organization_id, actor_service_principal_id)
    REFERENCES iam.service_principal (organization_id, id) ON DELETE RESTRICT,
  CHECK (
    ((status IN ('RUNNING', 'SUCCEEDED', 'UNHEALTHY')) AND actor_service_principal_id IS NOT NULL)
    OR (status = 'FAILED')
  ),
  CHECK ((status = 'RUNNING' AND completed_at IS NULL) OR (status <> 'RUNNING' AND completed_at IS NOT NULL))
);

CREATE INDEX IF NOT EXISTS inventory_lifecycle_run_keyset_idx
  ON inventory.lifecycle_run (organization_id, run_kind, started_at DESC, id);
CREATE INDEX IF NOT EXISTS inventory_lifecycle_run_cleanup_idx
  ON inventory.lifecycle_run (completed_at, id)
  WHERE status <> 'RUNNING';

CREATE TABLE IF NOT EXISTS inventory.lifecycle_run_state (
  organization_id uuid NOT NULL REFERENCES org.organization(id) ON DELETE RESTRICT,
  run_kind text NOT NULL CHECK (run_kind IN ('EXPIRY', 'RECONCILIATION')),
  version bigint NOT NULL DEFAULT 1 CHECK (version > 0),
  active_run_id uuid,
  claim_owner_token bytea,
  claim_expires_at timestamptz,
  consecutive_failure_count integer NOT NULL DEFAULT 0 CHECK (consecutive_failure_count >= 0),
  total_failure_count integer NOT NULL DEFAULT 0 CHECK (total_failure_count >= 0),
  last_started_at timestamptz,
  last_success_at timestamptz,
  last_failure_at timestamptz,
  last_failure_code text CHECK (last_failure_code IS NULL OR last_failure_code IN (
    'SERVICE_PRINCIPAL_MISSING', 'SERVICE_PRINCIPAL_DISABLED', 'SERVICE_PRINCIPAL_INVALID',
    'LEASE_EXPIRED', 'EXPIRY_EXECUTION_FAILED', 'RECONCILIATION_EXECUTION_FAILED',
    'RECONCILIATION_MISMATCH', 'ALERT_SINK_UNAVAILABLE'
  )),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id, run_kind),
  CHECK (
    (active_run_id IS NULL AND claim_owner_token IS NULL AND claim_expires_at IS NULL)
    OR (active_run_id IS NOT NULL AND claim_owner_token IS NOT NULL AND claim_expires_at IS NOT NULL AND octet_length(claim_owner_token) >= 16)
  )
);
CREATE INDEX IF NOT EXISTS inventory_lifecycle_run_state_claim_idx
  ON inventory.lifecycle_run_state (claim_expires_at, organization_id, run_kind)
  WHERE active_run_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS inventory.lifecycle_run_batch (
  id uuid PRIMARY KEY,
  organization_id uuid NOT NULL,
  run_id uuid NOT NULL,
  run_kind text NOT NULL CHECK (run_kind IN ('EXPIRY', 'RECONCILIATION')),
  sequence integer NOT NULL CHECK (sequence > 0),
  status text NOT NULL CHECK (status IN ('SUCCEEDED', 'UNHEALTHY', 'FAILED')),
  examined integer,
  released integer,
  skipped integer,
  checked integer,
  mismatch_count integer,
  details_truncated boolean NOT NULL DEFAULT false,
  failure_code text CHECK (failure_code IS NULL OR failure_code IN (
    'SERVICE_PRINCIPAL_MISSING', 'SERVICE_PRINCIPAL_DISABLED', 'SERVICE_PRINCIPAL_INVALID',
    'LEASE_EXPIRED', 'EXPIRY_EXECUTION_FAILED', 'RECONCILIATION_EXECUTION_FAILED',
    'RECONCILIATION_MISMATCH', 'ALERT_SINK_UNAVAILABLE'
  )),
  started_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, run_id, sequence),
  FOREIGN KEY (organization_id, run_id)
    REFERENCES inventory.lifecycle_run (organization_id, id) ON DELETE RESTRICT,
  CHECK (
    (run_kind = 'EXPIRY'
      AND examined IS NOT NULL AND released IS NOT NULL AND skipped IS NOT NULL
      AND examined >= 0 AND released >= 0 AND skipped >= 0 AND examined = released + skipped
      AND checked IS NULL AND mismatch_count IS NULL)
    OR
    (run_kind = 'RECONCILIATION'
      AND checked IS NOT NULL AND mismatch_count IS NOT NULL
      AND checked >= 0 AND mismatch_count >= 0 AND mismatch_count <= checked
      AND examined IS NULL AND released IS NULL AND skipped IS NULL)
  )
);

CREATE TABLE IF NOT EXISTS inventory.lifecycle_reconciliation_mismatch (
  organization_id uuid NOT NULL,
  run_id uuid NOT NULL,
  balance_id uuid NOT NULL,
  sku_id uuid NOT NULL,
  location_id uuid NOT NULL,
  actual_on_hand numeric(18,6) NOT NULL,
  expected_on_hand numeric(18,6) NOT NULL,
  actual_reserved numeric(18,6) NOT NULL,
  movement_reserved numeric(18,6) NOT NULL,
  active_reserved numeric(18,6) NOT NULL,
  observed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id, run_id, balance_id),
  FOREIGN KEY (organization_id, run_id)
    REFERENCES inventory.lifecycle_run (organization_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (organization_id, balance_id)
    REFERENCES inventory.balance (organization_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (organization_id, sku_id)
    REFERENCES catalog.sku (organization_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (organization_id, location_id)
    REFERENCES inventory.location (organization_id, id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS inventory_lifecycle_mismatch_balance_idx
  ON inventory.lifecycle_reconciliation_mismatch (organization_id, balance_id, observed_at DESC, run_id);

CREATE TABLE IF NOT EXISTS inventory.lifecycle_alert_incident (
  id uuid PRIMARY KEY,
  organization_id uuid NOT NULL REFERENCES org.organization(id) ON DELETE RESTRICT,
  alert_type text NOT NULL CHECK (alert_type IN (
    'SERVICE_PRINCIPAL_MISSING', 'SERVICE_PRINCIPAL_DISABLED', 'SERVICE_PRINCIPAL_INVALID',
    'EXPIRY_EXECUTION_FAILED', 'RECONCILIATION_EXECUTION_FAILED',
    'RECONCILIATION_MISMATCH', 'STALE_LEASE'
  )),
  subject_key text NOT NULL CHECK (length(subject_key) BETWEEN 1 AND 256),
  status text NOT NULL CHECK (status IN ('OPEN', 'RESOLVED')),
  severity text NOT NULL CHECK (severity IN ('WARNING', 'ERROR', 'CRITICAL')),
  episode integer NOT NULL DEFAULT 1 CHECK (episode > 0),
  occurrence_count integer NOT NULL DEFAULT 1 CHECK (occurrence_count > 0),
  first_seen_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  next_notification_at timestamptz,
  version bigint NOT NULL DEFAULT 1 CHECK (version > 0),
  UNIQUE (organization_id, alert_type, subject_key),
  CHECK ((status = 'OPEN' AND resolved_at IS NULL) OR (status = 'RESOLVED' AND resolved_at IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS inventory_lifecycle_alert_open_idx
  ON inventory.lifecycle_alert_incident (status, next_notification_at, organization_id, id)
  WHERE status = 'OPEN';

CREATE TABLE IF NOT EXISTS inventory.lifecycle_alert_event (
  id uuid PRIMARY KEY,
  organization_id uuid NOT NULL REFERENCES org.organization(id) ON DELETE RESTRICT,
  incident_id uuid NOT NULL REFERENCES inventory.lifecycle_alert_incident(id) ON DELETE RESTRICT,
  run_id uuid,
  outbox_event_id uuid,
  sequence integer NOT NULL CHECK (sequence > 0),
  transition text NOT NULL CHECK (transition IN ('OPENED', 'REMINDER', 'RESOLVED')),
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, incident_id, sequence),
  FOREIGN KEY (organization_id, run_id)
    REFERENCES inventory.lifecycle_run (organization_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (outbox_event_id)
    REFERENCES integration.outbox_event (id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS inventory_lifecycle_alert_event_idx
  ON inventory.lifecycle_alert_event (organization_id, created_at DESC, id);

COMMIT;
