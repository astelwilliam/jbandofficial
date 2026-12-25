-- Notes for each instrument on a song, such as what the drummer plays in the second verse.
-- Forward-only: run once, as a whole, after 202612250001_song_links.sql.
-- App versions without instrument notes keep working after this is applied.
create table public.song_notes (
 song_id uuid not null references public.songs(id) on delete cascade, instrument text not null check(instrument in ('vocal','guitar','piano','bass','drums')), notes text not null default '' check(length(notes)<=5000), created_at timestamptz not null default now(), updated_at timestamptz not null default now(), revision integer not null default 1, primary key(song_id,instrument)
);
create trigger revision before update on public.song_notes for each row execute function public.bump_revision();
create trigger band_notify after insert or update or delete on public.song_notes for each statement execute function public.notify_band_change();
alter table public.song_notes enable row level security;
create policy band_only on public.song_notes for all to authenticated using (public.is_band_member()) with check (public.is_band_member());
revoke all on public.song_notes from public, anon, authenticated;
grant select on public.song_notes to authenticated;
do $$ begin
 if exists(select 1 from pg_catalog.pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='song_notes') then
  raise exception 'Private band tables must not be in the Postgres Changes publication';
 end if;
end $$;
-- Save one instrument's notes. p_revision is 0 when that instrument has no notes yet.
-- Notes have their own revision, so saving them never conflicts with someone editing the song.
create function public.save_song_notes(p_song_id uuid,p_instrument text,p_notes text,p_revision integer) returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.is_band_member() then raise exception 'Not authorized' using errcode='42501'; end if;
 perform 1 from public.songs where id=p_song_id for key share;
 if not found then raise exception 'CONFLICT: song was deleted; reload and review'; end if;
 if p_revision=0 then
  insert into public.song_notes(song_id,instrument,notes) values(p_song_id,p_instrument,p_notes) on conflict do nothing;
 else
  update public.song_notes set notes=p_notes where song_id=p_song_id and instrument=p_instrument and revision=p_revision;
 end if;
 if not found then raise exception 'CONFLICT: these notes were changed by someone else; reload and review'; end if;
end $$;
revoke all on function public.save_song_notes(uuid,text,text,integer) from public, anon, authenticated;
grant execute on function public.save_song_notes(uuid,text,text,integer) to authenticated;
-- The same snapshot as before, plus the instrument notes.
create or replace function public.get_band_snapshot() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not public.is_band_member() then raise exception 'Not authorized' using errcode='42501'; end if;
 return jsonb_build_object(
  'songs',coalesce((select jsonb_agg(to_jsonb(s) order by s.title) from public.songs s),'[]'::jsonb),
  'song_versions',coalesce((select jsonb_agg(to_jsonb(v)) from public.song_versions v),'[]'::jsonb),
  'song_notes',coalesce((select jsonb_agg(to_jsonb(n)) from public.song_notes n),'[]'::jsonb),
  'programs',coalesce((select jsonb_agg(to_jsonb(p) order by p.starts_at) from public.programs p),'[]'::jsonb),
  'program_songs',coalesce((select jsonb_agg(to_jsonb(i) order by i.position) from public.program_songs i),'[]'::jsonb)
 );
end $$;
-- Tell the Supabase API about the new function.
notify pgrst, 'reload schema';
