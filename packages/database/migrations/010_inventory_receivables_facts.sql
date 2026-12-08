BEGIN;
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '30s';

-- 008 remains byte-identical. This additive migration separates payment
-- creation facts from the later review submission and retains review notes.
ALTER TABLE receivables.payment
  ADD COLUMN IF NOT EXISTS created_by uuid;

UPDATE receivables.payment
   SET created_by = submitted_by
 WHERE created_by IS NULL;

ALTER TABLE receivables.payment
  ALTER COLUMN created_by SET NOT NULL;

-- A payment is created before submission. The immutable creation actor is
-- distinct from the later submitter, which is populated by submit-review.
ALTER TABLE receivables.payment
  ALTER COLUMN submitted_by DROP NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'receivables_payment_organization_created_by_fk'
       AND conrelid = 'receivables.payment'::regclass
  ) THEN
    ALTER TABLE receivables.payment
      ADD CONSTRAINT receivables_payment_organization_created_by_fk
      FOREIGN KEY (organization_id, created_by)
      REFERENCES iam.user_account (organization_id, id)
      ON DELETE RESTRICT
      NOT VALID;
  END IF;
END;
$$;
ALTER TABLE receivables.payment
  VALIDATE CONSTRAINT receivables_payment_organization_created_by_fk;

ALTER TABLE receivables.review
  ADD COLUMN IF NOT EXISTS note text;

CREATE INDEX IF NOT EXISTS receivables_payment_created_by_idx
  ON receivables.payment (organization_id, created_by, updated_at DESC, id);

CREATE INDEX IF NOT EXISTS receivables_review_note_idx
  ON receivables.review (organization_id, payment_id, created_at DESC, id);

COMMIT;
