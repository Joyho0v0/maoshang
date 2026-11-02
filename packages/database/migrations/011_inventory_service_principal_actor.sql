BEGIN;
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '30s';

-- Service principals are IAM-owned, non-login identities.  The UUID is a
-- stable function of the organization and the one supported worker code so a
-- backfill, an organization mirror insert, and an explicit owner call all
-- converge on the same identity without replacing an existing row.
CREATE TABLE IF NOT EXISTS iam.service_principal (
  id uuid PRIMARY KEY,
  organization_id uuid NOT NULL REFERENCES org.organization(id) ON DELETE RESTRICT,
  service_code text NOT NULL CHECK (service_code = 'INVENTORY_LIFECYCLE_WORKER'),
  display_name text NOT NULL CHECK (length(display_name) BETWEEN 1 AND 256),
  status text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'DISABLED')),
  version bigint NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, id),
  UNIQUE (organization_id, service_code)
);
CREATE INDEX IF NOT EXISTS service_principal_organization_code_idx
  ON iam.service_principal (organization_id, service_code, id);

CREATE OR REPLACE FUNCTION iam.inventory_service_principal_uuid(p_organization_id uuid, p_service_code text)
RETURNS uuid
LANGUAGE plpgsql
IMMUTABLE
STRICT
AS $$
DECLARE
  digest text;
BEGIN
  digest := md5('multica:service-principal:' || p_organization_id::text || ':' || p_service_code);
  RETURN (substr(digest, 1, 8) || '-' || substr(digest, 9, 4) || '-5' || substr(digest, 14, 3) || '-a' || substr(digest, 18, 3) || '-' || substr(digest, 21, 12))::uuid;
END;
$$;

CREATE OR REPLACE FUNCTION iam.provision_inventory_lifecycle_principal(p_organization_id uuid)
RETURNS uuid
LANGUAGE plpgsql
AS $$
DECLARE
  principal_id uuid := iam.inventory_service_principal_uuid(p_organization_id, 'INVENTORY_LIFECYCLE_WORKER');
BEGIN
  INSERT INTO iam.service_principal (id, organization_id, service_code, display_name)
  VALUES (principal_id, p_organization_id, 'INVENTORY_LIFECYCLE_WORKER', 'Inventory lifecycle worker')
  ON CONFLICT (organization_id, service_code) DO NOTHING;
  RETURN principal_id;
END;
$$;

CREATE OR REPLACE FUNCTION iam.provision_inventory_lifecycle_principal_on_org_insert()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  PERFORM iam.provision_inventory_lifecycle_principal(NEW.id);
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS organization_inventory_service_principal ON org.organization;
CREATE TRIGGER organization_inventory_service_principal
  AFTER INSERT ON org.organization
  FOR EACH ROW EXECUTE FUNCTION iam.provision_inventory_lifecycle_principal_on_org_insert();

-- Preflight stable identity collisions before any backfill.  A conflicting
-- existing service row is not silently replaced; the entire migration rolls
-- back and an operator must choose an explicit forward fix.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
      FROM iam.service_principal p
     WHERE p.service_code = 'INVENTORY_LIFECYCLE_WORKER'
       AND p.id <> iam.inventory_service_principal_uuid(p.organization_id, p.service_code)
  ) THEN
    RAISE EXCEPTION 'service principal stable UUID collision';
  END IF;
  IF EXISTS (
    SELECT 1
      FROM iam.user_account u
     WHERE u.id = iam.inventory_service_principal_uuid(u.organization_id, 'INVENTORY_LIFECYCLE_WORKER')
  ) THEN
    RAISE EXCEPTION 'service principal stable UUID collides with a user identity';
  END IF;
END;
$$;

INSERT INTO iam.service_principal (id, organization_id, service_code, display_name)
SELECT iam.inventory_service_principal_uuid(o.id, 'INVENTORY_LIFECYCLE_WORKER'), o.id,
       'INVENTORY_LIFECYCLE_WORKER', 'Inventory lifecycle worker'
  FROM org.organization o
ON CONFLICT (organization_id, service_code) DO NOTHING;

ALTER TABLE inventory.operation
  ADD COLUMN IF NOT EXISTS actor_kind text,
  ADD COLUMN IF NOT EXISTS actor_service_principal_id uuid;
UPDATE inventory.operation SET actor_kind = 'USER' WHERE actor_kind IS NULL;
ALTER TABLE inventory.operation ALTER COLUMN actor_user_id DROP NOT NULL;
ALTER TABLE inventory.operation ALTER COLUMN actor_kind SET DEFAULT 'USER';
ALTER TABLE inventory.operation ALTER COLUMN actor_kind SET NOT NULL;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM inventory.operation
     WHERE NOT (
       (actor_kind = 'USER' AND actor_user_id IS NOT NULL AND actor_service_principal_id IS NULL)
       OR (actor_kind = 'SERVICE' AND actor_user_id IS NULL AND actor_service_principal_id IS NOT NULL)
     )
  ) THEN
    RAISE EXCEPTION 'inventory operation contains an invalid actor shape';
  END IF;
END;
$$;

CREATE INDEX IF NOT EXISTS inventory_operation_service_actor_idx
  ON inventory.operation (organization_id, actor_service_principal_id, created_at DESC, id);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'inventory_operation_organization_service_actor_fk'
       AND conrelid = 'inventory.operation'::regclass
  ) THEN
    ALTER TABLE inventory.operation
      ADD CONSTRAINT inventory_operation_organization_service_actor_fk
      FOREIGN KEY (organization_id, actor_service_principal_id)
      REFERENCES iam.service_principal (organization_id, id)
      ON DELETE RESTRICT NOT VALID;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'inventory_operation_actor_shape_check'
       AND conrelid = 'inventory.operation'::regclass
  ) THEN
    ALTER TABLE inventory.operation
      ADD CONSTRAINT inventory_operation_actor_shape_check
      CHECK (
        (actor_kind = 'USER' AND actor_user_id IS NOT NULL AND actor_service_principal_id IS NULL)
        OR (actor_kind = 'SERVICE' AND actor_user_id IS NULL AND actor_service_principal_id IS NOT NULL)
      ) NOT VALID;
  END IF;
END;
$$;
ALTER TABLE inventory.operation VALIDATE CONSTRAINT inventory_operation_organization_service_actor_fk;
ALTER TABLE inventory.operation VALIDATE CONSTRAINT inventory_operation_actor_shape_check;

ALTER TABLE audit.audit_event
  ADD COLUMN IF NOT EXISTS actor_kind text,
  ADD COLUMN IF NOT EXISTS actor_service_principal_id uuid;
-- Historical null actors are facts, not users.  Temporarily suspend only the
-- append-only guard for this migration-owned one-time classification update;
-- transaction rollback restores the trigger state and all rows.
ALTER TABLE audit.audit_event DISABLE TRIGGER audit_event_immutable;
UPDATE audit.audit_event
   SET actor_kind = CASE WHEN actor_user_id IS NULL THEN 'LEGACY_UNATTRIBUTED' ELSE 'USER' END
 WHERE actor_kind IS NULL;
ALTER TABLE audit.audit_event ENABLE TRIGGER audit_event_immutable;
ALTER TABLE audit.audit_event ALTER COLUMN actor_kind SET DEFAULT 'USER';
ALTER TABLE audit.audit_event ALTER COLUMN actor_kind SET NOT NULL;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM audit.audit_event
     WHERE NOT (
       (actor_kind = 'USER' AND actor_user_id IS NOT NULL AND actor_service_principal_id IS NULL)
       OR (actor_kind = 'SERVICE' AND actor_user_id IS NULL AND actor_service_principal_id IS NOT NULL)
       OR (actor_kind = 'LEGACY_UNATTRIBUTED' AND actor_user_id IS NULL AND actor_service_principal_id IS NULL)
     )
  ) THEN
    RAISE EXCEPTION 'audit event contains an invalid actor shape';
  END IF;
END;
$$;

CREATE INDEX IF NOT EXISTS audit_event_service_actor_idx
  ON audit.audit_event (organization_id, actor_service_principal_id, created_at DESC, id);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'audit_event_organization_service_actor_fk'
       AND conrelid = 'audit.audit_event'::regclass
  ) THEN
    ALTER TABLE audit.audit_event
      ADD CONSTRAINT audit_event_organization_service_actor_fk
      FOREIGN KEY (organization_id, actor_service_principal_id)
      REFERENCES iam.service_principal (organization_id, id)
      ON DELETE RESTRICT NOT VALID;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'audit_event_actor_shape_check'
       AND conrelid = 'audit.audit_event'::regclass
  ) THEN
    ALTER TABLE audit.audit_event
      ADD CONSTRAINT audit_event_actor_shape_check
      CHECK (
        (actor_kind = 'USER' AND actor_user_id IS NOT NULL AND actor_service_principal_id IS NULL)
        OR (actor_kind = 'SERVICE' AND actor_user_id IS NULL AND actor_service_principal_id IS NOT NULL)
        OR (actor_kind = 'LEGACY_UNATTRIBUTED' AND actor_user_id IS NULL AND actor_service_principal_id IS NULL)
      ) NOT VALID;
  END IF;
END;
$$;
ALTER TABLE audit.audit_event VALIDATE CONSTRAINT audit_event_organization_service_actor_fk;
ALTER TABLE audit.audit_event VALIDATE CONSTRAINT audit_event_actor_shape_check;

COMMIT;
