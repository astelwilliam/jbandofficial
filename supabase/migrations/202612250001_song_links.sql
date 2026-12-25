-- Reference links (YouTube and similar) saved with each song.
-- Forward-only: run once, as a whole, on a project that already has 202611060001_initial.sql.
-- Apply this BEFORE deploying the app version that sends p_links.
-- App versions that do not send p_links keep working and leave a song's links unchanged.
alter table public.songs add column links text[] not null default '{}' constraint songs_links_limit check (cardinality(links) <= 10);

-- Replace save_song instead of adding a second one: two versions would make existing calls ambiguous.
drop function public.save_song(uuid,integer,text,text,text,integer,uuid,integer,text,text,text,text);
create function public.save_song(p_id uuid,p_revision integer,p_title text,p_artist text,p_original_key text,p_tempo integer,p_version_id uuid,p_version_revision integer,p_version_name text,p_version_key text,p_content text,p_raw_import text,p_links text[] default null) returns uuid language plpgsql security definer set search_path='' as $$
declare sid uuid; r integer;
begin
 if not public.is_band_member() then raise exception 'Not authorized' using errcode='42501'; end if;
 if cardinality(p_links) > 10 then raise exception 'A song can have up to 10 reference links'; end if;
 -- Only web addresses: these are opened as links in the app.
 if exists(select 1 from unnest(p_links) as l where l is null or length(l) > 1000 or l !~* '^https?://[^[:space:]]+$') then raise exception 'Reference links must be web addresses starting with http:// or https://'; end if;
 if p_id is null then
  insert into public.songs(title,artist,original_key,tempo,links) values(p_title,p_artist,p_original_key,p_tempo,coalesce(p_links,'{}')) returning id into sid;
 else
  select revision into r from public.songs where id=p_id for update;
  if r is null or r is distinct from p_revision then raise exception 'CONFLICT: song changed or was deleted; reload and review'; end if;
  update public.songs set title=p_title,artist=p_artist,original_key=p_original_key,tempo=p_tempo,links=coalesce(p_links,links) where id=p_id; sid:=p_id;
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
revoke all on function public.save_song(uuid,integer,text,text,text,integer,uuid,integer,text,text,text,text,text[]) from public, anon, authenticated;
grant execute on function public.save_song(uuid,integer,text,text,text,integer,uuid,integer,text,text,text,text,text[]) to authenticated;
-- Tell the Supabase API about the new column and parameter.
notify pgrst, 'reload schema';
