BEGIN;
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '30s';

-- 008 is intentionally immutable. All follow-up integrity and lifecycle changes
-- are additive here so an already-applied 008 remains upgradeable and auditable.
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
      ) NOT VALID;
  END IF;
END;
$$;
ALTER TABLE receivables.review VALIDATE CONSTRAINT receivables_review_status_check;

ALTER TABLE inventory.operation
  ADD COLUMN IF NOT EXISTS reason_code text,
  ADD COLUMN IF NOT EXISTS note text,
  ADD COLUMN IF NOT EXISTS reservation_id uuid,
  ADD COLUMN IF NOT EXISTS reversal_of_operation_id uuid;
ALTER TABLE inventory.movement
  ADD COLUMN IF NOT EXISTS reservation_line_id uuid,
  ADD COLUMN IF NOT EXISTS on_hand_delta numeric(18,6),
  ADD COLUMN IF NOT EXISTS reserved_delta numeric(18,6);

-- 008 makes the ledger immutable for application writes. This one-time,
-- transactional schema backfill is the only migration-owned exception; the
-- trigger is restored before the migration commits (and transaction rollback
-- restores it automatically on failure).
ALTER TABLE inventory.movement DISABLE TRIGGER movement_immutable;
UPDATE inventory.movement
   SET on_hand_delta = CASE movement_type
     WHEN 'RECEIPT' THEN quantity
     -- Legacy v1 ISSUE stores the signed on-hand delta in quantity.
     WHEN 'ISSUE' THEN quantity
     WHEN 'ADJUSTMENT' THEN quantity
     WHEN 'RESERVATION' THEN 0
     WHEN 'RELEASE' THEN 0
     WHEN 'EXPIRY_RELEASE' THEN 0
     WHEN 'REVERSAL' THEN CASE WHEN reservation_id IS NULL THEN quantity ELSE 0 END
     ELSE quantity
   END,
       reserved_delta = CASE movement_type
     WHEN 'RESERVATION' THEN quantity
     -- Legacy v1 RELEASE/EXPIRY_RELEASE also stores the signed reserved
     -- delta in quantity, so backfill the value without negating it.
     WHEN 'RELEASE' THEN quantity
     WHEN 'EXPIRY_RELEASE' THEN quantity
     WHEN 'REVERSAL' THEN CASE WHEN reservation_id IS NULL THEN 0 ELSE quantity END
     ELSE 0
   END
 WHERE on_hand_delta IS NULL OR reserved_delta IS NULL;
ALTER TABLE inventory.movement ENABLE TRIGGER movement_immutable;
ALTER TABLE inventory.movement
  ALTER COLUMN on_hand_delta SET NOT NULL,
  ALTER COLUMN reserved_delta SET NOT NULL;

CREATE INDEX IF NOT EXISTS inventory_movement_reservation_line_idx
  ON inventory.movement (organization_id, reservation_line_id, occurred_at DESC, id)
  WHERE reservation_line_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS inventory_operation_reservation_idx
  ON inventory.operation (organization_id, reservation_id, created_at DESC, id)
  WHERE reservation_id IS NOT NULL;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
      FROM inventory.movement m
     WHERE m.reservation_line_id IS NOT NULL
       AND NOT EXISTS (
         SELECT 1 FROM inventory.reservation_line rl
          WHERE rl.organization_id = m.organization_id AND rl.id = m.reservation_line_id
       )
  ) THEN
    RAISE EXCEPTION 'inventory.movement contains orphan reservation_line_id values; repair before validating migration 009';
  END IF;
  IF EXISTS (
    SELECT 1
      FROM inventory.operation o
     WHERE o.reservation_id IS NOT NULL
       AND NOT EXISTS (
         SELECT 1 FROM inventory.reservation r
          WHERE r.organization_id = o.organization_id AND r.id = o.reservation_id
       )
  ) THEN
    RAISE EXCEPTION 'inventory.operation contains orphan reservation_id values; repair before validating migration 009';
  END IF;
  IF EXISTS (
    SELECT 1
      FROM inventory.operation o
     WHERE o.reversal_of_operation_id IS NOT NULL
       AND NOT EXISTS (
         SELECT 1 FROM inventory.operation parent
          WHERE parent.organization_id = o.organization_id AND parent.id = o.reversal_of_operation_id
       )
  ) THEN
    RAISE EXCEPTION 'inventory.operation contains orphan reversal_of_operation_id values; repair before validating migration 009';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'inventory_movement_organization_reservation_line_fk'
       AND conrelid = 'inventory.movement'::regclass
  ) THEN
    ALTER TABLE inventory.movement
      ADD CONSTRAINT inventory_movement_organization_reservation_line_fk
      FOREIGN KEY (organization_id, reservation_line_id)
      REFERENCES inventory.reservation_line (organization_id, id)
      ON DELETE RESTRICT
      NOT VALID;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'inventory_operation_organization_reservation_fk'
       AND conrelid = 'inventory.operation'::regclass
  ) THEN
    ALTER TABLE inventory.operation
      ADD CONSTRAINT inventory_operation_organization_reservation_fk
      FOREIGN KEY (organization_id, reservation_id)
      REFERENCES inventory.reservation (organization_id, id)
      ON DELETE RESTRICT
      NOT VALID;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'inventory_operation_organization_reversal_fk'
       AND conrelid = 'inventory.operation'::regclass
  ) THEN
    ALTER TABLE inventory.operation
      ADD CONSTRAINT inventory_operation_organization_reversal_fk
      FOREIGN KEY (organization_id, reversal_of_operation_id)
      REFERENCES inventory.operation (organization_id, id)
      ON DELETE RESTRICT
      NOT VALID;
  END IF;
END;
$$;
ALTER TABLE inventory.movement VALIDATE CONSTRAINT inventory_movement_organization_reservation_line_fk;
ALTER TABLE inventory.operation VALIDATE CONSTRAINT inventory_operation_organization_reservation_fk;
ALTER TABLE inventory.operation VALIDATE CONSTRAINT inventory_operation_organization_reversal_fk;

ALTER TABLE receivables.payment
  ADD COLUMN IF NOT EXISTS submitted_at timestamptz;

ALTER TABLE inventory.observation
  ADD COLUMN IF NOT EXISTS actor_user_id uuid,
  ADD COLUMN IF NOT EXISTS metadata jsonb NOT NULL DEFAULT '{}'::jsonb;
CREATE INDEX IF NOT EXISTS inventory_observation_actor_idx
  ON inventory.observation (organization_id, actor_user_id, observed_at DESC, id);

-- Reservation lifecycle needs to retain both consumption and release facts.
-- Existing rows are valid with zero consumption; active_quantity is derived so
-- callers cannot persist a second, drifting projection.
ALTER TABLE inventory.reservation_line
  ADD COLUMN IF NOT EXISTS consumed_quantity numeric(18,6) NOT NULL DEFAULT 0;
ALTER TABLE inventory.reservation_line
  ADD COLUMN IF NOT EXISTS active_quantity numeric(18,6)
  GENERATED ALWAYS AS (quantity - consumed_quantity - released_quantity) STORED;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'inventory_reservation_line_quantity_components_check'
       AND conrelid = 'inventory.reservation_line'::regclass
  ) THEN
    ALTER TABLE inventory.reservation_line
      ADD CONSTRAINT inventory_reservation_line_quantity_components_check
      CHECK (
        consumed_quantity >= 0
        AND released_quantity >= 0
        AND consumed_quantity + released_quantity <= quantity
      ) NOT VALID;
  END IF;
END;
$$;
ALTER TABLE inventory.reservation_line VALIDATE CONSTRAINT inventory_reservation_line_quantity_components_check;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'reservation_status_check'
       AND conrelid = 'inventory.reservation'::regclass
  ) THEN
    ALTER TABLE inventory.reservation DROP CONSTRAINT reservation_status_check;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'inventory_reservation_status_check'
       AND conrelid = 'inventory.reservation'::regclass
  ) THEN
    ALTER TABLE inventory.reservation
      ADD CONSTRAINT inventory_reservation_status_check
      CHECK (status IN ('ACTIVE', 'PARTIALLY_CONSUMED', 'RELEASED', 'EXPIRED', 'CONSUMED')) NOT VALID;
  END IF;
END;
$$;
ALTER TABLE inventory.reservation VALIDATE CONSTRAINT inventory_reservation_status_check;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'operation_operation_type_check'
       AND conrelid = 'inventory.operation'::regclass
  ) THEN
    ALTER TABLE inventory.operation DROP CONSTRAINT operation_operation_type_check;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'inventory_operation_type_check'
       AND conrelid = 'inventory.operation'::regclass
  ) THEN
    ALTER TABLE inventory.operation
      ADD CONSTRAINT inventory_operation_type_check
      CHECK (operation_type IN ('INITIAL_RECEIPT', 'RECEIPT', 'ADJUSTMENT', 'ISSUE', 'RESERVATION', 'RELEASE', 'EXPIRY_RELEASE', 'REVERSAL')) NOT VALID;
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'movement_movement_type_check'
       AND conrelid = 'inventory.movement'::regclass
  ) THEN
    ALTER TABLE inventory.movement DROP CONSTRAINT movement_movement_type_check;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'inventory_movement_type_check'
       AND conrelid = 'inventory.movement'::regclass
  ) THEN
    ALTER TABLE inventory.movement
      ADD CONSTRAINT inventory_movement_type_check
      CHECK (movement_type IN ('RECEIPT', 'ISSUE', 'ADJUSTMENT', 'RESERVATION', 'RELEASE', 'EXPIRY_RELEASE', 'REVERSAL')) NOT VALID;
  END IF;
END;
$$;
ALTER TABLE inventory.operation VALIDATE CONSTRAINT inventory_operation_type_check;
ALTER TABLE inventory.movement VALIDATE CONSTRAINT inventory_movement_type_check;

COMMIT;
