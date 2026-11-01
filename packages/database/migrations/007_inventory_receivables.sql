BEGIN;
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '30s';

CREATE SCHEMA IF NOT EXISTS inventory;
CREATE SCHEMA IF NOT EXISTS receivables;

CREATE TABLE IF NOT EXISTS inventory.location (
  id uuid PRIMARY KEY,
  organization_id uuid NOT NULL REFERENCES org.organization(id) ON DELETE RESTRICT,
  code text NOT NULL CHECK (length(code) BETWEEN 1 AND 64),
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 256),
  status text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'INACTIVE')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, id),
  UNIQUE (organization_id, code)
);
CREATE UNIQUE INDEX IF NOT EXISTS inventory_location_active_default_uq
  ON inventory.location (organization_id) WHERE code = 'DEFAULT' AND status = 'ACTIVE';
CREATE INDEX IF NOT EXISTS inventory_location_organization_status_idx
  ON inventory.location (organization_id, status, updated_at DESC, id);

CREATE TABLE IF NOT EXISTS inventory.balance (
  id uuid PRIMARY KEY,
  organization_id uuid NOT NULL REFERENCES org.organization(id) ON DELETE RESTRICT,
  sku_id uuid NOT NULL,
  location_id uuid NOT NULL,
  on_hand numeric(18,6) NOT NULL DEFAULT 0 CHECK (on_hand >= 0),
  reserved numeric(18,6) NOT NULL DEFAULT 0 CHECK (reserved >= 0 AND reserved <= on_hand),
  below_threshold boolean NOT NULL DEFAULT false,
  unit text NOT NULL CHECK (length(unit) BETWEEN 1 AND 32),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, id),
  UNIQUE (organization_id, sku_id, location_id),
  FOREIGN KEY (organization_id, sku_id) REFERENCES catalog.sku (organization_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (organization_id, location_id) REFERENCES inventory.location (organization_id, id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS inventory_balance_sku_idx ON inventory.balance (organization_id, sku_id, location_id, id);
CREATE INDEX IF NOT EXISTS inventory_balance_location_idx ON inventory.balance (organization_id, location_id, updated_at DESC, id);
CREATE INDEX IF NOT EXISTS inventory_balance_keyset_idx ON inventory.balance (organization_id, updated_at DESC, id);
ALTER TABLE inventory.balance ADD COLUMN IF NOT EXISTS below_threshold boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS inventory.operation (
  id uuid PRIMARY KEY,
  organization_id uuid NOT NULL REFERENCES org.organization(id) ON DELETE RESTRICT,
  operation_type text NOT NULL CHECK (operation_type IN ('INITIAL_RECEIPT', 'RECEIPT', 'ADJUSTMENT', 'ISSUE', 'RESERVATION', 'RELEASE', 'REVERSAL')),
  status text NOT NULL DEFAULT 'POSTED' CHECK (status IN ('POSTED', 'REVERSED')),
  reason text CHECK (reason IS NULL OR length(reason) BETWEEN 1 AND 2048),
  actor_user_id uuid NOT NULL,
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, id),
  FOREIGN KEY (organization_id, actor_user_id) REFERENCES iam.user_account (organization_id, id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS inventory_operation_org_time_idx ON inventory.operation (organization_id, created_at DESC, id);

CREATE TABLE IF NOT EXISTS inventory.operation_reversal (
  organization_id uuid NOT NULL,
  operation_id uuid NOT NULL,
  reversal_operation_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id, operation_id),
  UNIQUE (organization_id, reversal_operation_id),
  FOREIGN KEY (organization_id, operation_id) REFERENCES inventory.operation (organization_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (organization_id, reversal_operation_id) REFERENCES inventory.operation (organization_id, id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS inventory_operation_reversal_reversal_idx
  ON inventory.operation_reversal (organization_id, reversal_operation_id);

CREATE TABLE IF NOT EXISTS inventory.reservation (
  id uuid PRIMARY KEY,
  organization_id uuid NOT NULL REFERENCES org.organization(id) ON DELETE RESTRICT,
  order_id uuid,
  payment_id uuid,
  status text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'RELEASED', 'EXPIRED', 'CONSUMED')),
  expires_at timestamptz,
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, id)
);
CREATE INDEX IF NOT EXISTS inventory_reservation_status_idx ON inventory.reservation (organization_id, status, updated_at DESC, id);
CREATE INDEX IF NOT EXISTS inventory_reservation_keyset_idx ON inventory.reservation (organization_id, updated_at DESC, id);
CREATE INDEX IF NOT EXISTS inventory_reservation_expiry_idx ON inventory.reservation (organization_id, expires_at, id) WHERE status = 'ACTIVE' AND expires_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS inventory_reservation_order_idx ON inventory.reservation (organization_id, order_id, status, id);
CREATE INDEX IF NOT EXISTS inventory_reservation_payment_idx ON inventory.reservation (organization_id, payment_id, status, id);

CREATE TABLE IF NOT EXISTS inventory.reservation_line (
  id uuid PRIMARY KEY,
  organization_id uuid NOT NULL REFERENCES org.organization(id) ON DELETE RESTRICT,
  reservation_id uuid NOT NULL,
  sku_id uuid NOT NULL,
  location_id uuid NOT NULL,
  quantity numeric(18,6) NOT NULL CHECK (quantity > 0),
  unit text NOT NULL CHECK (length(unit) BETWEEN 1 AND 32),
  released_quantity numeric(18,6) NOT NULL DEFAULT 0 CHECK (released_quantity >= 0 AND released_quantity <= quantity),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, id),
  UNIQUE (organization_id, reservation_id, sku_id, location_id),
  FOREIGN KEY (organization_id, reservation_id) REFERENCES inventory.reservation (organization_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (organization_id, sku_id) REFERENCES catalog.sku (organization_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (organization_id, location_id) REFERENCES inventory.location (organization_id, id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS inventory_reservation_line_reservation_idx ON inventory.reservation_line (organization_id, reservation_id, id);
CREATE INDEX IF NOT EXISTS inventory_reservation_line_sku_idx ON inventory.reservation_line (organization_id, sku_id, location_id, id);
CREATE INDEX IF NOT EXISTS inventory_reservation_line_sku_fk_idx ON inventory.reservation_line (organization_id, sku_id, id);

CREATE TABLE IF NOT EXISTS inventory.movement (
  id uuid PRIMARY KEY,
  organization_id uuid NOT NULL REFERENCES org.organization(id) ON DELETE RESTRICT,
  sku_id uuid NOT NULL,
  location_id uuid NOT NULL,
  operation_id uuid NOT NULL,
  reservation_id uuid,
  movement_type text NOT NULL CHECK (movement_type IN ('RECEIPT', 'ISSUE', 'ADJUSTMENT', 'RESERVATION', 'RELEASE', 'REVERSAL')),
  quantity numeric(18,6) NOT NULL CHECK (quantity <> 0),
  unit text NOT NULL CHECK (length(unit) BETWEEN 1 AND 32),
  occurred_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, id),
  FOREIGN KEY (organization_id, operation_id) REFERENCES inventory.operation (organization_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (organization_id, reservation_id) REFERENCES inventory.reservation (organization_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (organization_id, sku_id) REFERENCES catalog.sku (organization_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (organization_id, location_id) REFERENCES inventory.location (organization_id, id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS inventory_movement_keyset_idx ON inventory.movement (organization_id, created_at DESC, id);
CREATE INDEX IF NOT EXISTS inventory_movement_sku_idx ON inventory.movement (organization_id, sku_id, location_id, occurred_at DESC, id);
CREATE INDEX IF NOT EXISTS inventory_movement_operation_idx ON inventory.movement (organization_id, operation_id, id);
CREATE INDEX IF NOT EXISTS inventory_movement_reservation_idx ON inventory.movement (organization_id, reservation_id, id) WHERE reservation_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS inventory.observation (
  id uuid PRIMARY KEY,
  organization_id uuid NOT NULL REFERENCES org.organization(id) ON DELETE RESTRICT,
  sku_id uuid NOT NULL,
  location_id uuid NOT NULL,
  observed_at timestamptz NOT NULL DEFAULT now(),
  on_hand numeric(18,6) NOT NULL CHECK (on_hand >= 0),
  reserved numeric(18,6) NOT NULL CHECK (reserved >= 0 AND reserved <= on_hand),
  unit text NOT NULL CHECK (length(unit) BETWEEN 1 AND 32),
  source text NOT NULL CHECK (source IN ('COUNT', 'IMPORT', 'INTEGRATION', 'ADJUSTMENT')),
  note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, id),
  FOREIGN KEY (organization_id, sku_id) REFERENCES catalog.sku (organization_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (organization_id, location_id) REFERENCES inventory.location (organization_id, id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS inventory_observation_keyset_idx ON inventory.observation (organization_id, observed_at DESC, id);
CREATE INDEX IF NOT EXISTS inventory_observation_sku_idx ON inventory.observation (organization_id, sku_id, location_id, observed_at DESC, id);

CREATE TABLE IF NOT EXISTS receivables.payment (
  id uuid PRIMARY KEY,
  organization_id uuid NOT NULL REFERENCES org.organization(id) ON DELETE RESTRICT,
  order_id uuid NOT NULL,
  payment_type text NOT NULL DEFAULT 'DEPOSIT' CHECK (payment_type IN ('DEPOSIT', 'BALANCE', 'REFUND')),
  amount numeric(19,4) NOT NULL CHECK (amount > 0),
  currency char(3) NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  method text NOT NULL CHECK (method IN ('BANK_TRANSFER', 'CASH', 'CARD', 'OTHER')),
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'PENDING_REVIEW', 'APPROVED', 'REJECTED', 'REVERSED')),
  submitted_by uuid NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, id),
  FOREIGN KEY (organization_id, order_id) REFERENCES orders.order_header (organization_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (organization_id, submitted_by) REFERENCES iam.user_account (organization_id, id) ON DELETE RESTRICT
);
ALTER TABLE receivables.payment ADD COLUMN IF NOT EXISTS metadata jsonb NOT NULL DEFAULT '{}'::jsonb;
CREATE INDEX IF NOT EXISTS receivables_payment_keyset_idx ON receivables.payment (organization_id, updated_at DESC, id);
CREATE INDEX IF NOT EXISTS receivables_payment_order_idx ON receivables.payment (organization_id, order_id, status, updated_at DESC, id);
CREATE INDEX IF NOT EXISTS receivables_payment_status_idx ON receivables.payment (organization_id, status, updated_at DESC, id);

CREATE TABLE IF NOT EXISTS receivables.payment_proof (
  id uuid PRIMARY KEY,
  organization_id uuid NOT NULL REFERENCES org.organization(id) ON DELETE RESTRICT,
  payment_id uuid NOT NULL,
  file_id uuid NOT NULL,
  attached_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, payment_id, file_id),
  FOREIGN KEY (organization_id, payment_id) REFERENCES receivables.payment (organization_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (organization_id, attached_by) REFERENCES iam.user_account (organization_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (organization_id, file_id) REFERENCES files.file_object (organization_id, id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS receivables_payment_proof_payment_idx ON receivables.payment_proof (organization_id, payment_id, created_at DESC, id);
CREATE INDEX IF NOT EXISTS receivables_payment_proof_file_idx ON receivables.payment_proof (organization_id, file_id, id);

CREATE TABLE IF NOT EXISTS receivables.review (
  id uuid PRIMARY KEY,
  organization_id uuid NOT NULL REFERENCES org.organization(id) ON DELETE RESTRICT,
  payment_id uuid NOT NULL,
  from_status text NOT NULL,
  to_status text NOT NULL,
  reviewer_user_id uuid NOT NULL,
  reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, id),
  FOREIGN KEY (organization_id, payment_id) REFERENCES receivables.payment (organization_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (organization_id, reviewer_user_id) REFERENCES iam.user_account (organization_id, id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS receivables_review_payment_idx ON receivables.review (organization_id, payment_id, created_at DESC, id);
CREATE INDEX IF NOT EXISTS receivables_review_reviewer_idx ON receivables.review (organization_id, reviewer_user_id, created_at DESC, id);

CREATE OR REPLACE FUNCTION inventory.prevent_ledger_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'inventory movement ledger is append-only' USING ERRCODE = '42501';
END;
$$;
DROP TRIGGER IF EXISTS movement_immutable ON inventory.movement;
CREATE TRIGGER movement_immutable BEFORE UPDATE OR DELETE ON inventory.movement FOR EACH ROW EXECUTE FUNCTION inventory.prevent_ledger_mutation();

CREATE OR REPLACE FUNCTION inventory.guard_balance_invariant() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.on_hand < 0 OR NEW.reserved < 0 OR NEW.reserved > NEW.on_hand THEN
    RAISE EXCEPTION 'inventory balance invariant violated' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS balance_invariant_guard ON inventory.balance;
CREATE TRIGGER balance_invariant_guard BEFORE INSERT OR UPDATE ON inventory.balance FOR EACH ROW EXECUTE FUNCTION inventory.guard_balance_invariant();

INSERT INTO iam.permission (id, code, description, is_system) VALUES
  ('00000000-0000-4000-8000-000000002027', 'inventory.adjust', 'Post and adjust inventory', true),
  ('00000000-0000-4000-8000-000000002028', 'payment.create', 'Create receivables payments', true),
  ('00000000-0000-4000-8000-000000002029', 'payment.review', 'Review receivables payments', true)
ON CONFLICT (code) DO NOTHING;
INSERT INTO iam.role_permission (role_id, permission_id)
SELECT role.id, permission.id FROM iam.role CROSS JOIN iam.permission
WHERE role.code = 'SUPER_ADMIN' AND role.is_system AND permission.code IN ('inventory.adjust', 'payment.create', 'payment.review')
ON CONFLICT DO NOTHING;
INSERT INTO iam.role_permission (role_id, permission_id)
SELECT role.id, permission.id FROM iam.role JOIN iam.permission ON permission.code IN ('inventory.adjust', 'payment.create', 'payment.review')
WHERE role.code = 'GROUP_LEADER' AND role.is_system
ON CONFLICT DO NOTHING;
INSERT INTO iam.role_permission (role_id, permission_id)
SELECT role.id, permission.id FROM iam.role JOIN iam.permission ON permission.code IN ('inventory.adjust', 'payment.create')
WHERE role.code = 'SALES' AND role.is_system
ON CONFLICT DO NOTHING;

COMMIT;
