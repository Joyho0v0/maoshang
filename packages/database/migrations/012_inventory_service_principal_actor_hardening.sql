BEGIN;
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '30s';

-- LEGACY_UNATTRIBUTED is a truthful classification for rows that existed
-- before migration 011. It is not a valid actor for a new audit event. Keep
-- the 011 shape check readable for history and enforce the write-time rule at
-- the database boundary so every writer receives the same failure.
CREATE OR REPLACE FUNCTION audit.reject_new_unattributed_actor()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.actor_kind = 'LEGACY_UNATTRIBUTED'
     AND NEW.actor_user_id IS NULL
     AND NEW.actor_service_principal_id IS NULL THEN
    RAISE EXCEPTION 'new audit events require an attributed actor'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS audit_event_require_attributed_actor ON audit.audit_event;
CREATE TRIGGER audit_event_require_attributed_actor
  BEFORE INSERT ON audit.audit_event
  FOR EACH ROW EXECUTE FUNCTION audit.reject_new_unattributed_actor();

COMMIT;
