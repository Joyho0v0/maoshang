BEGIN;
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '30s';

LOCK TABLE org.organization IN SHARE MODE;
LOCK TABLE inventory.lifecycle_run IN SHARE MODE;
LOCK TABLE inventory.lifecycle_run_state IN SHARE MODE;
LOCK TABLE inventory.lifecycle_run_batch IN SHARE MODE;
LOCK TABLE inventory.lifecycle_reconciliation_mismatch IN SHARE MODE;
LOCK TABLE inventory.lifecycle_alert_incident IN SHARE MODE;
LOCK TABLE inventory.lifecycle_alert_event IN SHARE MODE;

-- Fail before any expand step when already-persisted facts cannot satisfy the
-- successor tenant/run-kind contract. The transaction must leave 013 intact.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM inventory.lifecycle_run
     WHERE (status = 'SUCCEEDED' AND failure_code IS NOT NULL)
        OR (status IN ('FAILED', 'UNHEALTHY') AND failure_code IS NULL)
        OR (status = 'UNHEALTHY' AND run_kind <> 'RECONCILIATION')
        OR (status = 'RUNNING' AND (failure_code IS NOT NULL OR completed_at IS NOT NULL))
        OR (status <> 'RUNNING' AND completed_at IS NULL)
  ) THEN
    RAISE EXCEPTION 'invalid lifecycle run terminal fact' USING ERRCODE = '23514';
  END IF;
  IF EXISTS (
    SELECT 1
      FROM inventory.lifecycle_run_state s
     WHERE s.active_run_id IS NOT NULL
       AND NOT EXISTS (
         SELECT 1 FROM inventory.lifecycle_run r
          WHERE r.organization_id=s.organization_id
            AND r.id=s.active_run_id
            AND r.run_kind=s.run_kind
       )
  ) THEN
    RAISE EXCEPTION 'lifecycle state points to a different or missing run' USING ERRCODE = '23503';
  END IF;
  IF EXISTS (
    SELECT 1
      FROM inventory.lifecycle_run_batch b
      JOIN inventory.lifecycle_run r ON r.organization_id=b.organization_id AND r.id=b.run_id
     WHERE b.run_kind <> r.run_kind
  ) THEN
    RAISE EXCEPTION 'lifecycle batch run kind differs from parent' USING ERRCODE = '23514';
  END IF;
  IF EXISTS (
    SELECT 1
      FROM inventory.lifecycle_reconciliation_mismatch m
      JOIN inventory.lifecycle_run r ON r.organization_id=m.organization_id AND r.id=m.run_id
     WHERE r.run_kind <> 'RECONCILIATION'
  ) THEN
    RAISE EXCEPTION 'reconciliation mismatch is attached to a non-reconciliation run' USING ERRCODE = '23514';
  END IF;
  IF EXISTS (
    SELECT 1
      FROM inventory.lifecycle_alert_event e
     WHERE NOT EXISTS (SELECT 1 FROM inventory.lifecycle_alert_incident i WHERE i.organization_id=e.organization_id AND i.id=e.incident_id)
        OR (e.run_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM inventory.lifecycle_run r WHERE r.organization_id=e.organization_id AND r.id=e.run_id))
        OR (e.outbox_event_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM integration.outbox_event o WHERE o.organization_id=e.organization_id AND o.id=e.outbox_event_id))
  ) THEN
    RAISE EXCEPTION 'lifecycle alert event crosses or loses a tenant parent' USING ERRCODE = '23503';
  END IF;
END;
$$;

ALTER TABLE inventory.lifecycle_run_batch
  ADD COLUMN IF NOT EXISTS full_mismatch_count integer DEFAULT 0;
UPDATE inventory.lifecycle_run_batch
   SET full_mismatch_count = COALESCE(mismatch_count, 0)
 WHERE full_mismatch_count IS NULL;
ALTER TABLE inventory.lifecycle_run_batch
  ALTER COLUMN full_mismatch_count SET NOT NULL;

ALTER TABLE inventory.lifecycle_reconciliation_mismatch
  ADD COLUMN IF NOT EXISTS run_kind text DEFAULT 'RECONCILIATION';
UPDATE inventory.lifecycle_reconciliation_mismatch
   SET run_kind = 'RECONCILIATION'
 WHERE run_kind IS NULL;
ALTER TABLE inventory.lifecycle_reconciliation_mismatch
  ALTER COLUMN run_kind SET NOT NULL;

ALTER TABLE inventory.lifecycle_alert_event
  ADD COLUMN IF NOT EXISTS run_kind text;
UPDATE inventory.lifecycle_alert_event e
   SET run_kind = r.run_kind
  FROM inventory.lifecycle_run r
 WHERE e.organization_id=r.organization_id
   AND e.run_id=r.id
   AND e.run_kind IS NULL;

ALTER TABLE inventory.lifecycle_alert_event
  ADD COLUMN IF NOT EXISTS delivery_status text NOT NULL DEFAULT 'PENDING',
  ADD COLUMN IF NOT EXISTS delivery_attempts integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_delivery_error text,
  ADD COLUMN IF NOT EXISTS delivery_claimed_at timestamptz,
  ADD COLUMN IF NOT EXISTS delivery_claim_owner_token bytea,
  ADD COLUMN IF NOT EXISTS delivery_claim_expires_at timestamptz,
  ADD COLUMN IF NOT EXISTS published_at timestamptz,
  ADD COLUMN IF NOT EXISTS next_attempt_at timestamptz;
UPDATE inventory.lifecycle_alert_event e
   SET delivery_status = CASE WHEN o.status = 'PUBLISHED' THEN 'PUBLISHED' WHEN o.status = 'FAILED' THEN 'FAILED' ELSE 'PENDING' END,
       published_at = CASE WHEN o.status = 'PUBLISHED' THEN o.published_at ELSE NULL END,
       last_delivery_error = CASE WHEN o.status = 'FAILED' THEN o.last_error_code ELSE NULL END,
       delivery_attempts = COALESCE(o.attempts, 0),
       next_attempt_at = CASE WHEN o.status = 'PUBLISHED' THEN NULL ELSE COALESCE(o.available_at, clock_timestamp()) END
  FROM integration.outbox_event o
 WHERE e.outbox_event_id=o.id;

CREATE UNIQUE INDEX IF NOT EXISTS inventory_lifecycle_run_org_id_kind_uq
  ON inventory.lifecycle_run (organization_id, id, run_kind);
CREATE UNIQUE INDEX IF NOT EXISTS inventory_lifecycle_incident_org_id_uq
  ON inventory.lifecycle_alert_incident (organization_id, id);
CREATE UNIQUE INDEX IF NOT EXISTS outbox_event_organization_id_uq
  ON integration.outbox_event (organization_id, id);

CREATE INDEX IF NOT EXISTS inventory_lifecycle_run_service_principal_idx
  ON inventory.lifecycle_run (organization_id, actor_service_principal_id, started_at DESC, id);
CREATE INDEX IF NOT EXISTS inventory_lifecycle_run_state_active_idx
  ON inventory.lifecycle_run_state (organization_id, active_run_id, run_kind);
CREATE INDEX IF NOT EXISTS inventory_lifecycle_mismatch_run_keyset_idx
  ON inventory.lifecycle_reconciliation_mismatch (organization_id, run_id, observed_at, balance_id);
CREATE INDEX IF NOT EXISTS inventory_lifecycle_mismatch_sku_idx
  ON inventory.lifecycle_reconciliation_mismatch (organization_id, sku_id, observed_at DESC, run_id, balance_id);
CREATE INDEX IF NOT EXISTS inventory_lifecycle_mismatch_location_idx
  ON inventory.lifecycle_reconciliation_mismatch (organization_id, location_id, observed_at DESC, run_id, balance_id);
CREATE INDEX IF NOT EXISTS inventory_lifecycle_alert_event_incident_idx
  ON inventory.lifecycle_alert_event (organization_id, incident_id, sequence);
CREATE INDEX IF NOT EXISTS inventory_lifecycle_alert_event_run_idx
  ON inventory.lifecycle_alert_event (organization_id, run_id, run_kind, sequence);
CREATE INDEX IF NOT EXISTS inventory_lifecycle_alert_event_outbox_idx
  ON inventory.lifecycle_alert_event (organization_id, outbox_event_id);
CREATE INDEX IF NOT EXISTS inventory_lifecycle_alert_incident_keyset_idx
  ON inventory.lifecycle_alert_incident (organization_id, status, last_seen_at DESC, id);

ALTER TABLE inventory.lifecycle_run_state
  DROP CONSTRAINT IF EXISTS lifecycle_run_state_active_run_kind_fk;
ALTER TABLE inventory.lifecycle_run_state
  ADD CONSTRAINT lifecycle_run_state_active_run_kind_fk
  FOREIGN KEY (organization_id, active_run_id, run_kind)
  REFERENCES inventory.lifecycle_run (organization_id, id, run_kind)
  ON DELETE RESTRICT NOT VALID;

ALTER TABLE inventory.lifecycle_run_batch
  DROP CONSTRAINT IF EXISTS lifecycle_run_batch_organization_id_run_id_fkey,
  DROP CONSTRAINT IF EXISTS lifecycle_run_batch_parent_kind_fk,
  DROP CONSTRAINT IF EXISTS lifecycle_run_batch_terminal_shape_check,
  DROP CONSTRAINT IF EXISTS lifecycle_run_batch_full_mismatch_check,
  DROP CONSTRAINT IF EXISTS lifecycle_run_batch_failure_code_kind_check;
ALTER TABLE inventory.lifecycle_run_batch
  ADD CONSTRAINT lifecycle_run_batch_parent_kind_fk
  FOREIGN KEY (organization_id, run_id, run_kind)
  REFERENCES inventory.lifecycle_run (organization_id, id, run_kind)
  ON DELETE RESTRICT NOT VALID;

ALTER TABLE inventory.lifecycle_reconciliation_mismatch
  DROP CONSTRAINT IF EXISTS lifecycle_reconciliation_mismatch_organization_id_run_id_fkey,
  DROP CONSTRAINT IF EXISTS lifecycle_reconciliation_mismatch_parent_kind_fk,
  DROP CONSTRAINT IF EXISTS lifecycle_mismatch_run_kind_check;
ALTER TABLE inventory.lifecycle_reconciliation_mismatch
  ADD CONSTRAINT lifecycle_reconciliation_mismatch_parent_kind_fk
  FOREIGN KEY (organization_id, run_id, run_kind)
  REFERENCES inventory.lifecycle_run (organization_id, id, run_kind)
  ON DELETE RESTRICT NOT VALID;

ALTER TABLE inventory.lifecycle_alert_event
  DROP CONSTRAINT IF EXISTS lifecycle_alert_event_incident_id_fkey,
  DROP CONSTRAINT IF EXISTS lifecycle_alert_event_organization_id_run_id_fkey,
  DROP CONSTRAINT IF EXISTS lifecycle_alert_event_outbox_event_id_fkey,
  DROP CONSTRAINT IF EXISTS lifecycle_alert_event_incident_org_fk,
  DROP CONSTRAINT IF EXISTS lifecycle_alert_event_run_kind_fk,
  DROP CONSTRAINT IF EXISTS lifecycle_alert_event_outbox_org_fk,
  DROP CONSTRAINT IF EXISTS lifecycle_alert_event_run_kind_check,
  DROP CONSTRAINT IF EXISTS lifecycle_alert_event_delivery_attempts_check,
  DROP CONSTRAINT IF EXISTS lifecycle_alert_event_delivery_shape_check;
ALTER TABLE inventory.lifecycle_alert_event
  ADD CONSTRAINT lifecycle_alert_event_incident_org_fk
  FOREIGN KEY (organization_id, incident_id)
  REFERENCES inventory.lifecycle_alert_incident (organization_id, id)
  ON DELETE RESTRICT NOT VALID,
  ADD CONSTRAINT lifecycle_alert_event_run_kind_fk
  FOREIGN KEY (organization_id, run_id, run_kind)
  REFERENCES inventory.lifecycle_run (organization_id, id, run_kind)
  ON DELETE RESTRICT NOT VALID,
  ADD CONSTRAINT lifecycle_alert_event_outbox_org_fk
  FOREIGN KEY (organization_id, outbox_event_id)
  REFERENCES integration.outbox_event (organization_id, id)
  ON DELETE RESTRICT NOT VALID;

ALTER TABLE inventory.lifecycle_run
  DROP CONSTRAINT IF EXISTS lifecycle_run_terminal_shape_check,
  DROP CONSTRAINT IF EXISTS lifecycle_run_failure_code_kind_check;
ALTER TABLE inventory.lifecycle_run
  ADD CONSTRAINT lifecycle_run_terminal_shape_check CHECK (
    (status = 'RUNNING' AND failure_code IS NULL AND completed_at IS NULL)
    OR (status = 'SUCCEEDED' AND failure_code IS NULL AND completed_at IS NOT NULL)
    OR (status = 'UNHEALTHY' AND run_kind = 'RECONCILIATION' AND failure_code = 'RECONCILIATION_MISMATCH' AND completed_at IS NOT NULL)
    OR (status = 'FAILED' AND failure_code IS NOT NULL AND completed_at IS NOT NULL)
  ) NOT VALID,
  ADD CONSTRAINT lifecycle_run_failure_code_kind_check CHECK (
    failure_code IS NULL
    OR (run_kind = 'EXPIRY' AND failure_code IN (
      'SERVICE_PRINCIPAL_MISSING', 'SERVICE_PRINCIPAL_DISABLED', 'SERVICE_PRINCIPAL_INVALID',
      'LEASE_EXPIRED', 'EXPIRY_EXECUTION_FAILED', 'ALERT_SINK_UNAVAILABLE'
    ))
    OR (run_kind = 'RECONCILIATION' AND failure_code IN (
      'SERVICE_PRINCIPAL_MISSING', 'SERVICE_PRINCIPAL_DISABLED', 'SERVICE_PRINCIPAL_INVALID',
      'LEASE_EXPIRED', 'RECONCILIATION_EXECUTION_FAILED', 'RECONCILIATION_MISMATCH', 'ALERT_SINK_UNAVAILABLE'
    ))
  ) NOT VALID;

ALTER TABLE inventory.lifecycle_run_batch
  ADD CONSTRAINT lifecycle_run_batch_terminal_shape_check CHECK (
    (status = 'SUCCEEDED' AND failure_code IS NULL)
    OR (status = 'UNHEALTHY' AND run_kind = 'RECONCILIATION' AND failure_code = 'RECONCILIATION_MISMATCH')
    OR (status = 'FAILED' AND failure_code IS NOT NULL)
  ) NOT VALID,
  ADD CONSTRAINT lifecycle_run_batch_full_mismatch_check CHECK (
    full_mismatch_count >= 0 AND (run_kind <> 'RECONCILIATION' OR (mismatch_count IS NOT NULL AND mismatch_count >= 0 AND mismatch_count <= full_mismatch_count))
  ) NOT VALID,
  ADD CONSTRAINT lifecycle_run_batch_failure_code_kind_check CHECK (
    failure_code IS NULL
    OR (run_kind = 'EXPIRY' AND failure_code IN (
      'SERVICE_PRINCIPAL_MISSING', 'SERVICE_PRINCIPAL_DISABLED', 'SERVICE_PRINCIPAL_INVALID',
      'LEASE_EXPIRED', 'EXPIRY_EXECUTION_FAILED', 'ALERT_SINK_UNAVAILABLE'
    ))
    OR (run_kind = 'RECONCILIATION' AND failure_code IN (
      'SERVICE_PRINCIPAL_MISSING', 'SERVICE_PRINCIPAL_DISABLED', 'SERVICE_PRINCIPAL_INVALID',
      'LEASE_EXPIRED', 'RECONCILIATION_EXECUTION_FAILED', 'RECONCILIATION_MISMATCH', 'ALERT_SINK_UNAVAILABLE'
    ))
  ) NOT VALID;

ALTER TABLE inventory.lifecycle_reconciliation_mismatch
  ADD CONSTRAINT lifecycle_mismatch_run_kind_check CHECK (run_kind = 'RECONCILIATION') NOT VALID;

ALTER TABLE inventory.lifecycle_alert_event
  ADD CONSTRAINT lifecycle_alert_event_run_kind_check CHECK (
    (run_id IS NULL AND run_kind IS NULL)
    OR (run_id IS NOT NULL AND run_kind IS NOT NULL)
  ) NOT VALID,
  ADD CONSTRAINT lifecycle_alert_event_delivery_attempts_check CHECK (delivery_attempts >= 0) NOT VALID,
  ADD CONSTRAINT lifecycle_alert_event_delivery_shape_check CHECK (
    (delivery_status = 'CLAIMED' AND delivery_claimed_at IS NOT NULL AND delivery_claim_owner_token IS NOT NULL AND delivery_claim_expires_at IS NOT NULL)
    OR (delivery_status <> 'CLAIMED' AND delivery_claimed_at IS NULL AND delivery_claim_owner_token IS NULL AND delivery_claim_expires_at IS NULL)
  ) NOT VALID;

ALTER TABLE inventory.lifecycle_run_state VALIDATE CONSTRAINT lifecycle_run_state_active_run_kind_fk;
ALTER TABLE inventory.lifecycle_run_batch VALIDATE CONSTRAINT lifecycle_run_batch_parent_kind_fk;
ALTER TABLE inventory.lifecycle_reconciliation_mismatch VALIDATE CONSTRAINT lifecycle_reconciliation_mismatch_parent_kind_fk;
ALTER TABLE inventory.lifecycle_alert_event VALIDATE CONSTRAINT lifecycle_alert_event_incident_org_fk;
ALTER TABLE inventory.lifecycle_alert_event VALIDATE CONSTRAINT lifecycle_alert_event_run_kind_fk;
ALTER TABLE inventory.lifecycle_alert_event VALIDATE CONSTRAINT lifecycle_alert_event_outbox_org_fk;
ALTER TABLE inventory.lifecycle_run VALIDATE CONSTRAINT lifecycle_run_terminal_shape_check;
ALTER TABLE inventory.lifecycle_run VALIDATE CONSTRAINT lifecycle_run_failure_code_kind_check;
ALTER TABLE inventory.lifecycle_run_batch VALIDATE CONSTRAINT lifecycle_run_batch_terminal_shape_check;
ALTER TABLE inventory.lifecycle_run_batch VALIDATE CONSTRAINT lifecycle_run_batch_full_mismatch_check;
ALTER TABLE inventory.lifecycle_run_batch VALIDATE CONSTRAINT lifecycle_run_batch_failure_code_kind_check;
ALTER TABLE inventory.lifecycle_reconciliation_mismatch VALIDATE CONSTRAINT lifecycle_mismatch_run_kind_check;
ALTER TABLE inventory.lifecycle_alert_event VALIDATE CONSTRAINT lifecycle_alert_event_run_kind_check;
ALTER TABLE inventory.lifecycle_alert_event VALIDATE CONSTRAINT lifecycle_alert_event_delivery_attempts_check;
ALTER TABLE inventory.lifecycle_alert_event VALIDATE CONSTRAINT lifecycle_alert_event_delivery_shape_check;

COMMIT;
