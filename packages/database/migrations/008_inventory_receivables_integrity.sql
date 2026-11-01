BEGIN;
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '30s';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
      FROM pg_constraint
     WHERE conname = 'inventory_reservation_organization_order_fk'
       AND conrelid = 'inventory.reservation'::regclass
  ) THEN
    ALTER TABLE inventory.reservation
      ADD CONSTRAINT inventory_reservation_organization_order_fk
      FOREIGN KEY (organization_id, order_id)
      REFERENCES orders.order_header (organization_id, id)
      ON DELETE RESTRICT;
  END IF;

  IF NOT EXISTS (
    SELECT 1
      FROM pg_constraint
     WHERE conname = 'inventory_reservation_organization_payment_fk'
       AND conrelid = 'inventory.reservation'::regclass
  ) THEN
    ALTER TABLE inventory.reservation
      ADD CONSTRAINT inventory_reservation_organization_payment_fk
      FOREIGN KEY (organization_id, payment_id)
      REFERENCES receivables.payment (organization_id, id)
      ON DELETE RESTRICT;
  END IF;
END;
$$;

CREATE INDEX IF NOT EXISTS inventory_operation_actor_idx
  ON inventory.operation (organization_id, actor_user_id, created_at DESC, id);
CREATE INDEX IF NOT EXISTS inventory_reservation_line_location_idx
  ON inventory.reservation_line (organization_id, location_id, reservation_id, id);
CREATE INDEX IF NOT EXISTS inventory_movement_location_idx
  ON inventory.movement (organization_id, location_id, occurred_at DESC, id);
CREATE INDEX IF NOT EXISTS inventory_observation_location_idx
  ON inventory.observation (organization_id, location_id, observed_at DESC, id);
CREATE INDEX IF NOT EXISTS receivables_payment_submitter_idx
  ON receivables.payment (organization_id, submitted_by, updated_at DESC, id);
CREATE INDEX IF NOT EXISTS receivables_payment_proof_attached_by_idx
  ON receivables.payment_proof (organization_id, attached_by, created_at DESC, id);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
      FROM pg_constraint
     WHERE conname = 'receivables_review_status_check'
       AND conrelid = 'receivables.review'::regclass
  ) THEN
    ALTER TABLE receivables.review
      ADD CONSTRAINT receivables_review_status_check
      CHECK (
        from_status IN ('PENDING', 'PENDING_REVIEW', 'APPROVED', 'REJECTED', 'REVERSED')
        AND to_status IN ('PENDING', 'PENDING_REVIEW', 'APPROVED', 'REJECTED', 'REVERSED')
      );
  END IF;
END;
$$;

COMMIT;
