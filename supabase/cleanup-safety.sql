-- SongBank V1.1.1: transactional audio deletion queue. Apply once as postgres.
BEGIN;
SET LOCAL lock_timeout = '10s';
-- Block concurrent idea writes during registry backfill and trigger installation.
LOCK TABLE public.ideas IN SHARE ROW EXCLUSIVE MODE;

CREATE TABLE public.songbank_audio_purge (
  audio_path text PRIMARY KEY CHECK (audio_path ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.mp3$'),
  queued_at timestamptz,
  completed_at timestamptz,
  CHECK (completed_at IS NULL OR queued_at IS NOT NULL)
);
ALTER TABLE public.songbank_audio_purge ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.songbank_audio_purge FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, UPDATE ON public.songbank_audio_purge TO service_role;
INSERT INTO public.songbank_audio_purge(audio_path)
SELECT audio_path FROM public.ideas WHERE audio_path IS NOT NULL;

-- Keep paths reserved permanently; normal uploads always generate a fresh UUID.
-- An AFTER INSERT is used so the registry reflects only a successful idea insert.
CREATE FUNCTION songbank_private.register_audio_path() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.audio_path IS NOT NULL THEN
    INSERT INTO public.songbank_audio_purge(audio_path) VALUES (NEW.audio_path);
  END IF;
  RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION songbank_private.register_audio_path() FROM PUBLIC, anon, authenticated, service_role;
CREATE TRIGGER songbank_register_audio AFTER INSERT ON public.ideas
FOR EACH ROW EXECUTE FUNCTION songbank_private.register_audio_path();

CREATE FUNCTION songbank_private.queue_audio_purge() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF OLD.audio_path IS NOT NULL THEN
    UPDATE public.songbank_audio_purge SET queued_at = clock_timestamp()
      WHERE audio_path = OLD.audio_path AND queued_at IS NULL;
    IF NOT FOUND THEN RAISE EXCEPTION 'Audio registry inconsistent'; END IF;
  END IF;
  RETURN OLD;
END; $$;
REVOKE ALL ON FUNCTION songbank_private.queue_audio_purge() FROM PUBLIC, anon, authenticated, service_role;
CREATE TRIGGER songbank_queue_audio AFTER DELETE ON public.ideas
FOR EACH ROW EXECUTE FUNCTION songbank_private.queue_audio_purge();

-- An old browser must not remove audio while any idea still references it.
-- Keep deletion of unreferenced failed uploads available to workspace members.
CREATE POLICY songbank_keep_referenced_audio ON storage.objects AS RESTRICTIVE
FOR DELETE TO authenticated USING (
  bucket_id <> 'songbank-audio' OR NOT EXISTS (
    SELECT 1 FROM public.ideas i WHERE i.audio_path = name
  )
);
-- Centralize hard deletion of the three main tables; other DELETE rights unchanged.
REVOKE DELETE ON public.ideas, public.songs, public.albums FROM PUBLIC, anon, authenticated;
DROP POLICY IF EXISTS expired_delete ON public.ideas;
DROP POLICY IF EXISTS expired_delete ON public.songs;
DROP POLICY IF EXISTS expired_delete ON public.albums;

-- Database clock, final eligibility recheck, bounded batches, one transaction per call.
-- SECURITY INVOKER: only the service role may call; no privilege escalation.
CREATE FUNCTION public.songbank_purge_batch(preview boolean DEFAULT true)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  cutoff timestamptz := now() - interval '30 days';
  ni bigint; ns bigint; na bigint; nq bigint;
BEGIN
  IF preview IS DISTINCT FROM false THEN
    SELECT count(*) INTO ni FROM public.ideas WHERE deleted_at <= cutoff;
    SELECT count(*) INTO ns FROM public.songs WHERE deleted_at <= cutoff;
    SELECT count(*) INTO na FROM public.albums WHERE deleted_at <= cutoff;
  ELSE
    DELETE FROM public.ideas WHERE id IN (SELECT id FROM public.ideas WHERE deleted_at <= cutoff ORDER BY id LIMIT 100) AND deleted_at <= cutoff;
    GET DIAGNOSTICS ni = ROW_COUNT;
    DELETE FROM public.songs WHERE id IN (SELECT id FROM public.songs WHERE deleted_at <= cutoff ORDER BY id LIMIT 100) AND deleted_at <= cutoff;
    GET DIAGNOSTICS ns = ROW_COUNT;
    DELETE FROM public.albums WHERE id IN (SELECT a.id FROM public.albums a WHERE a.deleted_at <= cutoff AND NOT EXISTS (SELECT 1 FROM public.songs s WHERE s.album_id = a.id) ORDER BY a.id LIMIT 100) AND deleted_at <= cutoff AND NOT EXISTS (SELECT 1 FROM public.songs s WHERE s.album_id = albums.id);
    GET DIAGNOSTICS na = ROW_COUNT;
  END IF;
  SELECT count(*) INTO nq FROM public.songbank_audio_purge WHERE queued_at IS NOT NULL AND completed_at IS NULL;
  RETURN jsonb_build_object('ideas',ni,'songs',ns,'albums',na,'pending_audio',nq);
END; $$;
REVOKE ALL ON FUNCTION public.songbank_purge_batch(boolean) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.songbank_purge_batch(boolean) TO service_role;
GRANT SELECT, DELETE ON public.ideas, public.songs, public.albums TO service_role;
NOTIFY pgrst, 'reload schema';
COMMIT;
