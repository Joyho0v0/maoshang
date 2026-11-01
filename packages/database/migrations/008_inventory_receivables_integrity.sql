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

COMMIT;
