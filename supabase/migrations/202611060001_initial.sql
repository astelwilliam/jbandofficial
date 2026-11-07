-- Apply only to an approved Supabase project. Configure the authorized account separately.
create extension if not exists pgcrypto;
create table public.band_authorized_accounts (user_id uuid primary key references auth.users(id) on delete cascade);
alter table public.band_authorized_accounts enable row level security;
revoke all on public.band_authorized_accounts from public, anon, authenticated;
create function public.is_band_member() returns boolean language sql stable security definer set search_path = '' as $$
 select exists(select 1 from public.band_authorized_accounts where user_id = auth.uid());
$$;
revoke all on function public.is_band_member() from public, anon, authenticated;
grant execute on function public.is_band_member() to authenticated;
create table public.songs (
 id uuid primary key default gen_random_uuid(), title text not null check(length(trim(title)) between 1 and 200), artist text not null default '' check(length(artist)<=200), original_key text not null, tempo integer check(tempo between 20 and 300), created_at timestamptz not null default now(), updated_at timestamptz not null default now(), revision integer not null default 1
);
create table public.song_versions (
 id uuid primary key default gen_random_uuid(), song_id uuid not null references public.songs(id) on delete cascade, name text not null check(length(trim(name)) between 1 and 100), key text not null, content text not null default '', raw_import text not null default '', created_at timestamptz not null default now(), updated_at timestamptz not null default now(), revision integer not null default 1, unique(id,song_id)
);
create table public.programs (
 id uuid primary key default gen_random_uuid(), title text not null check(length(trim(title)) between 1 and 200), starts_at timestamptz not null, location text not null default '', notes text not null default '', created_at timestamptz not null default now(), updated_at timestamptz not null default now(), revision integer not null default 1
);
create table public.program_songs (
 id uuid primary key default gen_random_uuid(), program_id uuid not null references public.programs(id) on delete cascade, song_id uuid not null, song_version_id uuid not null, position integer not null check(position>=0), display_key text not null, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), revision integer not null default 1, foreign key(song_version_id,song_id) references public.song_versions(id,song_id) on delete restrict, unique(program_id,position)
);
create index on public.song_versions(song_id); create index on public.program_songs(program_id,position); create index on public.programs(starts_at); create index on public.songs(title);
create function public.bump_revision() returns trigger language plpgsql set search_path = '' as $$ begin new.revision=old.revision+1; new.updated_at=now(); return new; end $$;
revoke all on function public.bump_revision() from public, anon, authenticated;
do $$ declare t text; begin foreach t in array array['songs','song_versions','programs','program_songs'] loop
 execute format('create trigger revision before update on public.%I for each row execute function public.bump_revision()',t);
 execute format('alter table public.%I enable row level security',t);
 execute format('create policy band_only on public.%I for all to authenticated using (public.is_band_member()) with check (public.is_band_member())',t);
 end loop; end $$;
-- Force browser writes through checked transactional functions.
revoke insert, update, delete, truncate, references, trigger on public.songs, public.song_versions, public.programs, public.program_songs from public, anon, authenticated;
grant select on public.songs, public.song_versions, public.programs, public.program_songs to authenticated;
-- Save a program and its entire ordered setlist in one transaction. Lock and check the revision first.
create function public.save_program(p_id uuid,p_revision integer,p_title text,p_starts_at timestamptz,p_location text,p_notes text,p_songs jsonb) returns uuid language plpgsql security definer set search_path = '' as $$
declare result_id uuid; actual_revision integer; item jsonb; n integer:=0;
begin
 if not public.is_band_member() then raise exception 'Not authorized' using errcode='42501'; end if;
 if p_id is null then
  insert into public.programs(title,starts_at,location,notes) values(p_title,p_starts_at,p_location,p_notes) returning id into result_id;
 else
  select revision into actual_revision from public.programs where id=p_id for update;
  if actual_revision is null or actual_revision is distinct from p_revision then raise exception 'CONFLICT: program changed or was deleted'; end if;
  update public.programs set title=p_title,starts_at=p_starts_at,location=p_location,notes=p_notes where id=p_id;
  result_id:=p_id;
  delete from public.program_songs where program_id=result_id;
 end if;
 for item in select * from jsonb_array_elements(p_songs) loop
  insert into public.program_songs(program_id,song_id,song_version_id,position,display_key) values(result_id,(item->>'song_id')::uuid,(item->>'song_version_id')::uuid,n,item->>'display_key'); n:=n+1;
 end loop;
 return result_id;
end $$;
revoke all on function public.save_program(uuid,integer,text,timestamptz,text,text,jsonb) from public, anon, authenticated;
grant execute on function public.save_program(uuid,integer,text,timestamptz,text,text,jsonb) to authenticated;
-- Never expose these tables through Postgres Changes: DELETE events are not row-filtered by RLS.
-- Require a fresh project whose publication does not include them (including FOR ALL TABLES).
do $$ begin
 if exists(select 1 from pg_catalog.pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename in ('songs','song_versions','programs','program_songs')) then
  raise exception 'Private band tables must not be in the Postgres Changes publication';
 end if;
end $$;
-- Authorize only the shared account on the private, payload-free invalidation topic.
-- Existing permissive policies on realtime.messages can grant broader access: review them before release.
create policy jband_private_broadcast_receive on realtime.messages for select to authenticated
 using ((select realtime.topic()) = 'jband-changes' and extension = 'broadcast' and (select public.is_band_member()));
create function public.notify_band_change() returns trigger language plpgsql security definer set search_path='' as $$
begin
 perform realtime.send('{}'::jsonb, 'changed', 'jband-changes', true);
 return null;
end $$;
revoke all on function public.notify_band_change() from public, anon, authenticated;
do $$ declare t text; begin foreach t in array array['songs','song_versions','programs','program_songs'] loop
 execute format('create trigger band_notify after insert or update or delete on public.%I for each statement execute function public.notify_band_change()',t);
end loop; end $$;
-- Song metadata and one version are saved atomically, with independent revision checks.
create function public.save_song(p_id uuid,p_revision integer,p_title text,p_artist text,p_original_key text,p_tempo integer,p_version_id uuid,p_version_revision integer,p_version_name text,p_version_key text,p_content text,p_raw_import text) returns uuid language plpgsql security definer set search_path='' as $$
declare sid uuid; r integer;
begin
 if not public.is_band_member() then raise exception 'Not authorized' using errcode='42501'; end if;
 if p_id is null then
  insert into public.songs(title,artist,original_key,tempo) values(p_title,p_artist,p_original_key,p_tempo) returning id into sid;
 else
  select revision into r from public.songs where id=p_id for update;
  if r is null or r is distinct from p_revision then raise exception 'CONFLICT: song changed or was deleted; reload and review'; end if;
  update public.songs set title=p_title,artist=p_artist,original_key=p_original_key,tempo=p_tempo where id=p_id; sid:=p_id;
 end if;
 if p_version_id is null then
  insert into public.song_versions(song_id,name,key,content,raw_import) values(sid,p_version_name,p_version_key,p_content,p_raw_import);
 else
  select revision into r from public.song_versions where id=p_version_id and song_id=sid for update;
  if r is null or r is distinct from p_version_revision then raise exception 'CONFLICT: version changed or was deleted; reload and review'; end if;
  update public.song_versions set name=p_version_name,key=p_version_key,content=p_content,raw_import=p_raw_import where id=p_version_id;
 end if;
 return sid;
end $$;
revoke all on function public.save_song(uuid,integer,text,text,text,integer,uuid,integer,text,text,text,text) from public, anon, authenticated;
grant execute on function public.save_song(uuid,integer,text,text,text,integer,uuid,integer,text,text,text,text) to authenticated;

-- Only the whitelisted table names can be deleted, and only at the version read by the client.
create function public.delete_band_item(p_table text,p_id uuid,p_revision integer) returns boolean language plpgsql security definer set search_path='' as $$
declare affected integer;
begin
 if not public.is_band_member() then raise exception 'Not authorized' using errcode='42501'; end if;
 if p_id is null or p_revision is null then raise exception 'Missing id or revision'; end if;
 case p_table
  when 'songs' then delete from public.songs where id=p_id and revision=p_revision;
  when 'song_versions' then delete from public.song_versions where id=p_id and revision=p_revision;
  when 'programs' then delete from public.programs where id=p_id and revision=p_revision;
  else raise exception 'Invalid deletion target';
 end case;
 get diagnostics affected = row_count;
 return affected=1;
end $$;
revoke all on function public.delete_band_item(text,uuid,integer) from public, anon, authenticated;
grant execute on function public.delete_band_item(text,uuid,integer) to authenticated;
-- Fetch all four lists under one statement snapshot; avoids pairing a new program revision
-- with an older setlist when changes occur between separate HTTP requests.
create function public.get_band_snapshot() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not public.is_band_member() then raise exception 'Not authorized' using errcode='42501'; end if;
 return jsonb_build_object(
  'songs',coalesce((select jsonb_agg(to_jsonb(s) order by s.title) from public.songs s),'[]'::jsonb),
  'song_versions',coalesce((select jsonb_agg(to_jsonb(v)) from public.song_versions v),'[]'::jsonb),
  'programs',coalesce((select jsonb_agg(to_jsonb(p) order by p.starts_at) from public.programs p),'[]'::jsonb),
  'program_songs',coalesce((select jsonb_agg(to_jsonb(i) order by i.position) from public.program_songs i),'[]'::jsonb)
 );
end $$;
revoke all on function public.get_band_snapshot() from public, anon, authenticated;
grant execute on function public.get_band_snapshot() to authenticated;
