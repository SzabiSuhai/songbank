-- Archival migration for V1.1. Applied to production on 2026-12-02.
-- For a new installation: run AFTER schema.sql and realtime.sql.
-- Do not run these older migrations again on the existing production project.
BEGIN;
DO $$ BEGIN
 IF to_regprocedure('public.rls_auto_enable()') IS NOT NULL THEN
  REVOKE EXECUTE ON FUNCTION public.rls_auto_enable() FROM PUBLIC, anon, authenticated;
 END IF;
END $$;
CREATE SCHEMA IF NOT EXISTS songbank_private;
REVOKE ALL ON SCHEMA songbank_private FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA songbank_private TO authenticated;
DO $$ BEGIN
 IF to_regprocedure('public.is_member()') IS NOT NULL THEN
  ALTER FUNCTION public.is_member() SET SCHEMA songbank_private;
 END IF;
END $$;
REVOKE ALL ON FUNCTION songbank_private.is_member() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION songbank_private.is_member() TO authenticated;
COMMIT;
-- Dashboard configuration (not applied by SQL):
-- Auth: public signups, anonymous sign-ins and manual linking disabled;
-- Email provider enabled. Realtime: Allow public access disabled.
-- Create the two Auth accounts and provision public.profiles separately.
-- Do not expose songbank_private through the Data API.
