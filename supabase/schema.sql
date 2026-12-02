-- Run once in a NEW Supabase project as postgres (SQL Editor).
-- Then add exactly the two Auth user UUIDs to public.profiles (see README).
begin;
create table public.profiles(id uuid primary key references auth.users(id) on delete cascade, display_name text not null check(length(trim(display_name)) between 1 and 100));
create function public.is_member() returns boolean language sql stable security definer set search_path='' as $$select exists(select 1 from public.profiles where id=auth.uid())$$;
revoke all on function public.is_member() from public;
grant execute on function public.is_member() to authenticated;
create table public.albums(id uuid primary key default gen_random_uuid(),title text not null check(length(trim(title)) between 1 and 300),description text not null default '',created_at timestamptz not null default now(),updated_at timestamptz not null default now(),version bigint not null default 1,deleted_at timestamptz);
create table public.ideas(id uuid primary key default gen_random_uuid(),no bigint generated always as identity unique,author_id uuid not null references public.profiles(id),title text not null default '' check(length(title)<=300),category text not null default 'Uncategorized' check(category in ('Uncategorized','Melody','Chord progression','Riff','Bassline','Rhythm','Lyrics','Lyric concept','Song title','Arrangement','Sound concept','Song concept','Other')),body text not null default '',tags text[] not null default '{}',audio_path text unique,original_name text, audio_bytes bigint check(audio_bytes>=0),created_at timestamptz not null default now(),updated_at timestamptz not null default now(),version bigint not null default 1,archived_at timestamptz,deleted_at timestamptz,check(audio_path is not null or length(trim(body))>0 or length(trim(title))>0),check(audio_path is null or audio_path=id::text||'.mp3'));
create table public.songs(id uuid primary key default gen_random_uuid(),no bigint generated always as identity unique,album_id uuid not null references public.albums(id) on delete restrict,title text not null default '',concept text not null default '',working_lyrics text not null default '',status text not null default 'Concept' check(status in ('Concept','In development','Demo','Finished','On hold')),created_at timestamptz not null default now(),updated_at timestamptz not null default now(),version bigint not null default 1,deleted_at timestamptz);
create table public.song_ideas(id uuid primary key default gen_random_uuid(),song_id uuid not null references public.songs(id) on delete cascade,idea_id uuid not null references public.ideas(id) on delete cascade,section text not null default 'Unassigned' check(section in ('Unassigned','Intro','Verse','Pre-chorus','Chorus','Bridge','Solo','Outro','Lyrics','Song title','General concept')),position integer not null default 0,notes text not null default '',unique(song_id,idea_id));
create table public.comments(id uuid primary key default gen_random_uuid(),idea_id uuid references public.ideas(id) on delete cascade,song_id uuid references public.songs(id) on delete cascade,author_id uuid not null references public.profiles(id),body text not null check(length(trim(body))>0),created_at timestamptz not null default now(),check(num_nonnulls(idea_id,song_id)=1));
create table public.favorites(id uuid primary key default gen_random_uuid(),user_id uuid not null references public.profiles(id) on delete cascade,idea_id uuid not null references public.ideas(id) on delete cascade,unique(user_id,idea_id));
create index songs_album_idx on public.songs(album_id);create index links_idea_idx on public.song_ideas(idea_id);create index comments_idea_idx on public.comments(idea_id);create index comments_song_idx on public.comments(song_id);
-- Server-side timestamps, optimistic locking, immutable provenance, and 30-day restore deadline.
create function public.touch_record() returns trigger language plpgsql set search_path='' as $$begin
 if tg_op='INSERT' then new.created_at=now();new.updated_at=now();new.version=1;new.deleted_at=null;return new;end if;
 if old.deleted_at is not null and old.deleted_at<=now()-interval '30 days' then raise exception 'Trash retention expired';end if;
 new.id=old.id;new.created_at=old.created_at;new.updated_at=now();new.version=old.version+1;
 if old.deleted_at is null and new.deleted_at is not null then new.deleted_at=now();elsif old.deleted_at is not null and new.deleted_at is not null then new.deleted_at=old.deleted_at;end if;
 return new;end$$;
create function public.idea_identity() returns trigger language plpgsql set search_path='' as $$begin
 if tg_op='INSERT' then new.author_id=auth.uid();else new.author_id=old.author_id;new.no=old.no;new.audio_path=old.audio_path;new.original_name=old.original_name;new.audio_bytes=old.audio_bytes;end if;return new;end$$;
create function public.song_identity() returns trigger language plpgsql set search_path='' as $$begin new.no=old.no;return new;end$$;
create trigger a_identity before insert or update on public.ideas for each row execute function public.idea_identity();
create trigger a_identity before update on public.songs for each row execute function public.song_identity();
create trigger z_touch before insert or update on public.ideas for each row execute function public.touch_record();
create trigger z_touch before insert or update on public.songs for each row execute function public.touch_record();
create trigger z_touch before insert or update on public.albums for each row execute function public.touch_record();
-- Prevent removing an album until all its songs have been moved or purged.
create function public.album_guard() returns trigger language plpgsql set search_path='' as $$begin if old.deleted_at is null and new.deleted_at is not null and exists(select 1 from public.songs where album_id=old.id) then raise exception 'Move or purge all songs before trashing this album';end if;return new;end$$;
create trigger b_album_guard before update on public.albums for each row execute function public.album_guard();
create function public.song_album_guard() returns trigger language plpgsql set search_path='' as $$begin if not exists(select 1 from public.albums where id=new.album_id and deleted_at is null for update) then raise exception 'Album unavailable';end if;return new;end$$;
create trigger b_album_guard before insert or update of album_id on public.songs for each row execute function public.song_album_guard();
-- A member may edit all ideas and songs. No anonymous or non-member access.
do $$declare t text;begin foreach t in array array['albums','ideas','songs','song_ideas','comments','favorites','profiles'] loop execute format('alter table public.%I enable row level security',t);execute format('revoke all on public.%I from anon, authenticated',t);end loop;end$$;
grant select on public.profiles to authenticated;
create policy members_read_profiles on public.profiles for select to authenticated using ((select public.is_member()));
do $$declare t text;begin foreach t in array array['albums','ideas','songs'] loop
 execute format('grant select,insert,update,delete on public.%I to authenticated',t);
 execute format('create policy member_read on public.%I for select to authenticated using ((select public.is_member()))',t);
 execute format('create policy member_insert on public.%I for insert to authenticated with check ((select public.is_member()))',t);
 execute format('create policy member_update on public.%I for update to authenticated using ((select public.is_member())) with check ((select public.is_member()))',t);
 execute format('create policy expired_delete on public.%I for delete to authenticated using ((select public.is_member()) and deleted_at<=now()-interval ''30 days'')',t);
 end loop;end$$;
grant usage,select on sequence public.ideas_no_seq,public.songs_no_seq to authenticated;
grant select,insert,update,delete on public.song_ideas to authenticated;
create policy member_links on public.song_ideas for all to authenticated using ((select public.is_member())) with check ((select public.is_member()) and exists(select 1 from public.ideas i where i.id=idea_id and i.deleted_at is null) and exists(select 1 from public.songs s where s.id=song_id and s.deleted_at is null));
grant select,insert,delete on public.comments to authenticated;
create policy member_comment_read on public.comments for select to authenticated using ((select public.is_member()));
create policy member_comment_add on public.comments for insert to authenticated with check ((select public.is_member()) and author_id=(select auth.uid()) and ((idea_id is not null and exists(select 1 from public.ideas i where i.id=idea_id and i.deleted_at is null)) or (song_id is not null and exists(select 1 from public.songs s where s.id=song_id and s.deleted_at is null))));
create policy member_comment_delete on public.comments for delete to authenticated using ((select public.is_member()));
grant select,insert,delete on public.favorites to authenticated;
create policy own_favorites on public.favorites for all to authenticated using ((select public.is_member()) and user_id=(select auth.uid())) with check ((select public.is_member()) and user_id=(select auth.uid()));
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('songbank-audio','songbank-audio',false,52428800,array['audio/mpeg']);
create policy songbank_read_audio on storage.objects for select to authenticated using(bucket_id='songbank-audio' and (select public.is_member()));
create policy songbank_upload_audio on storage.objects for insert to authenticated with check(bucket_id='songbank-audio' and (select public.is_member()) and name ~ '^[0-9a-f-]{36}\.mp3$');
-- Permit cleanup of expired ideas and unused uploads only; no in-place audio overwrite.
create policy songbank_delete_audio on storage.objects for delete to authenticated using(bucket_id='songbank-audio' and (select public.is_member()) and not exists(select 1 from public.ideas i where i.audio_path=name and (i.deleted_at is null or i.deleted_at>now()-interval '30 days')));
grant all on public.profiles,public.albums,public.ideas,public.songs,public.song_ideas,public.comments,public.favorites to service_role;
grant usage,select on sequence public.ideas_no_seq,public.songs_no_seq to service_role;
commit;
