-- SongBank V1.1: additive, repeatable migration for an existing V1.0 project.
-- No workspace rows, media, grants or existing policies are removed.
begin;
-- Fail early if the managed project's database Broadcast helper is unavailable.
do $$begin
  if to_regprocedure('realtime.send(jsonb,text,text,boolean)') is null then
    raise exception 'Supabase realtime.send(jsonb,text,text,boolean) is unavailable';
  end if;
end$$;
-- Private receive-only topic, available exclusively to existing workspace members.
drop policy if exists songbank_live_receive on realtime.messages;
create policy songbank_live_receive on realtime.messages
  for select to authenticated
  using (realtime.topic() = 'songbank-workspace-v1'
         and extension = 'broadcast'
         and (select public.is_member()));

-- Only an invalidation, never song text, IDs, filenames or user information.
create or replace function public.songbank_notify_change()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  perform realtime.send('{}'::jsonb, 'changed', 'songbank-workspace-v1', true);
  return null;
exception when others then
  -- A temporarily unavailable notification service must not prevent a save.
  raise warning 'SongBank realtime notification deferred (SQLSTATE %)', SQLSTATE;
  return null;
end;
$$;
revoke all on function public.songbank_notify_change() from public, anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array['ideas','songs','albums','song_ideas','comments','favorites','profiles'] loop
    execute format('drop trigger if exists songbank_live_change on public.%I',t);
    execute format('create trigger songbank_live_change after insert or update or delete on public.%I for each statement execute function public.songbank_notify_change()',t);
  end loop;
end;
$$;
commit;
