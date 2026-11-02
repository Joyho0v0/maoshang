BEGIN;
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '30s';

LOCK TABLE inventory.lifecycle_alert_event IN SHARE MODE;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
      FROM inventory.lifecycle_alert_event
     WHERE delivery_status NOT IN ('PENDING', 'CLAIMED', 'PUBLISHED', 'FAILED')
        OR delivery_attempts < 0
        OR (delivery_status = 'PENDING' AND (
          delivery_claimed_at IS NOT NULL OR delivery_claim_owner_token IS NOT NULL
          OR delivery_claim_expires_at IS NOT NULL OR published_at IS NOT NULL
          OR last_delivery_error IS NOT NULL OR next_attempt_at IS NULL
        ))
        OR (delivery_status = 'CLAIMED' AND (
          delivery_claimed_at IS NULL OR delivery_claim_owner_token IS NULL
          OR delivery_claim_expires_at IS NULL OR published_at IS NOT NULL
          OR next_attempt_at IS NOT NULL
        ))
        OR (delivery_status = 'PUBLISHED' AND (
          delivery_claimed_at IS NOT NULL OR delivery_claim_owner_token IS NOT NULL
          OR delivery_claim_expires_at IS NOT NULL OR published_at IS NULL
          OR last_delivery_error IS NOT NULL OR next_attempt_at IS NOT NULL
        ))
        OR (delivery_status = 'FAILED' AND (
          delivery_claimed_at IS NOT NULL OR delivery_claim_owner_token IS NOT NULL
          OR delivery_claim_expires_at IS NOT NULL OR published_at IS NOT NULL
          OR last_delivery_error IS NULL OR next_attempt_at IS NULL
        ))
  ) THEN
    RAISE EXCEPTION 'invalid lifecycle alert delivery state' USING ERRCODE = '23514';
  END IF;
END;
$$;

ALTER TABLE inventory.lifecycle_alert_event
  DROP CONSTRAINT IF EXISTS lifecycle_alert_event_delivery_shape_check,
  DROP CONSTRAINT IF EXISTS lifecycle_alert_event_delivery_status_check;

ALTER TABLE inventory.lifecycle_alert_event
  ADD CONSTRAINT lifecycle_alert_event_delivery_status_check CHECK (
    delivery_status IN ('PENDING', 'CLAIMED', 'PUBLISHED', 'FAILED')
  ) NOT VALID,
  ADD CONSTRAINT lifecycle_alert_event_delivery_shape_check CHECK (
    (delivery_status = 'PENDING'
      AND delivery_claimed_at IS NULL
      AND delivery_claim_owner_token IS NULL
      AND delivery_claim_expires_at IS NULL
      AND published_at IS NULL
      AND last_delivery_error IS NULL
      AND next_attempt_at IS NOT NULL)
    OR
    (delivery_status = 'CLAIMED'
      AND delivery_claimed_at IS NOT NULL
      AND delivery_claim_owner_token IS NOT NULL
      AND delivery_claim_expires_at IS NOT NULL
      AND published_at IS NULL
      AND next_attempt_at IS NULL)
    OR
    (delivery_status = 'PUBLISHED'
      AND delivery_claimed_at IS NULL
      AND delivery_claim_owner_token IS NULL
      AND delivery_claim_expires_at IS NULL
      AND published_at IS NOT NULL
      AND last_delivery_error IS NULL
      AND next_attempt_at IS NULL)
    OR
    (delivery_status = 'FAILED'
      AND delivery_claimed_at IS NULL
      AND delivery_claim_owner_token IS NULL
      AND delivery_claim_expires_at IS NULL
      AND published_at IS NULL
      AND last_delivery_error IS NOT NULL
      AND next_attempt_at IS NOT NULL)
  ) NOT VALID;

ALTER TABLE inventory.lifecycle_alert_event
  VALIDATE CONSTRAINT lifecycle_alert_event_delivery_status_check;
ALTER TABLE inventory.lifecycle_alert_event
  VALIDATE CONSTRAINT lifecycle_alert_event_delivery_shape_check;

COMMIT;
