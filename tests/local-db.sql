-- Local PostgreSQL security/transaction test; run on a disposable database AFTER the migration.
-- The local harness supplies auth.uid(), Supabase roles and an empty realtime publication.
begin;
do $$ declare t text; begin
 foreach t in array array['band_authorized_accounts','songs','song_versions','song_notes','programs','program_songs'] loop
  if not exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname=t and c.relrowsecurity) then raise exception 'RLS missing on %', t; end if;
 end loop;
 if exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename in ('songs','song_versions','song_notes','programs','program_songs')) then raise exception 'private tables exposed to Postgres Changes'; end if;
 if has_function_privilege('anon','public.get_band_snapshot()','execute') or has_function_privilege('authenticated','public.notify_band_change()','execute') or has_function_privilege('anon','public.save_program(uuid,integer,text,timestamptz,text,text,jsonb)','execute') or has_function_privilege('anon','public.save_song(uuid,integer,text,text,text,integer,uuid,integer,text,text,text,text,text[])','execute') or has_function_privilege('anon','public.save_song_notes(uuid,text,text,integer)','execute') or has_function_privilege('anon','public.is_band_member()','execute') or has_function_privilege('authenticated','public.bump_revision()','execute') then raise exception 'function execution privilege leaked'; end if;
 if has_table_privilege('authenticated','public.band_authorized_accounts','select') or has_table_privilege('authenticated','public.songs','update') or has_table_privilege('authenticated','public.program_songs','insert') or has_table_privilege('authenticated','public.song_notes','insert') or has_table_privilege('authenticated','public.song_notes','update') or has_table_privilege('authenticated','public.song_notes','delete') or has_table_privilege('anon','public.song_notes','select') then raise exception 'direct table privilege leaked'; end if;
 if (select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='save_song')<>1 then raise exception 'more than one save_song: existing calls would be ambiguous'; end if;
 if not has_table_privilege('authenticated','public.songs','select') then raise exception 'authorized role cannot select songs'; end if;
end $$;
-- Capability check on disposable local PostgreSQL only; never publish private tables in Supabase.
alter publication supabase_realtime add table public.songs,public.song_versions,public.programs,public.program_songs;
do $$ begin if (select count(*) from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename in ('songs','song_versions','programs','program_songs'))<>4 then raise exception 'local publication capability check failed';end if;end $$;
alter publication supabase_realtime drop table public.songs,public.song_versions,public.programs,public.program_songs;
insert into auth.users(id) values ('11111111-1111-1111-1111-111111111111'),('22222222-2222-2222-2222-222222222222');
insert into public.band_authorized_accounts values ('11111111-1111-1111-1111-111111111111');
select set_config('realtime.test.topic','jband-changes',true);
-- Simulate Supabase projects where anon has default SELECT grants; RLS still blocks rows.
grant select on public.songs,public.song_versions,public.programs,public.program_songs to anon;
set local role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111',true);
do $$ declare sid uuid; vid uuid; pid uuid; saved uuid; n integer; bad text; begin
 if not public.is_band_member() then raise exception 'authorized user rejected'; end if;
 if jsonb_array_length(public.get_band_snapshot()->'songs')<>0 then raise exception 'snapshot should start empty';end if;
 sid:=public.save_song(null,0,'Grace','Artist','G',120,null,0,'Original','G','G   Em\nMy song','raw');
 select id into vid from public.song_versions where song_id=sid;
 if vid is null then raise exception 'version not created'; end if;
 saved:=public.save_song(sid,1,'Amazing Grace','Artist','G',120,vid,1,'Original','G','G\nAmazing','raw');
 if saved<>sid or not exists(select 1 from public.songs where title ilike '%grace%' and revision=2) then raise exception 'edit/search failed'; end if;
 begin perform public.save_song(sid,1,'LOST','Artist','G',120,vid,1,'Original','G','lost','raw');raise exception 'stale song write allowed'; exception when raise_exception then if sqlerrm not like 'CONFLICT:%' then raise; end if; end;
 begin perform public.save_song(sid,null,'LOST','Artist','G',120,vid,2,'Original','G','lost','raw');raise exception 'null revision allowed'; exception when raise_exception then if sqlerrm not like 'CONFLICT:%' then raise; end if; end;
 begin update public.songs set title='bypass' where id=sid;raise exception 'direct writes allowed'; exception when insufficient_privilege then null; end;
 pid:=public.save_program(null,0,'Fort Kochi','2026-12-05 12:30:00+00','Fort Kochi','',jsonb_build_array(jsonb_build_object('song_id',sid,'song_version_id',vid,'display_key','A'),jsonb_build_object('song_id',sid,'song_version_id',vid,'display_key','G')));
 if (select count(*) from public.program_songs where program_id=pid)<>2 then raise exception 'setlist insert failed'; end if;
 begin insert into public.program_songs(program_id,song_id,song_version_id,position,display_key) values(pid,sid,vid,9,'C');raise exception 'direct setlist write allowed'; exception when insufficient_privilege then null; end;
 begin perform public.save_program(pid,1,'PARTIAL','2026-12-05 12:30:00+00','','',jsonb_build_array(jsonb_build_object('song_id',sid,'song_version_id','33333333-3333-3333-3333-333333333333','display_key','G')));raise exception 'invalid version accepted'; exception when foreign_key_violation then null; end;
 if (select title from public.programs where id=pid)<>'Fort Kochi' or (select count(*) from public.program_songs where program_id=pid)<>2 then raise exception 'failed program save was not atomic'; end if;
 saved:=public.save_program(pid,1,'Updated','2026-12-05 12:30:00+00','','',jsonb_build_array(jsonb_build_object('song_id',sid,'song_version_id',vid,'display_key','G'),jsonb_build_object('song_id',sid,'song_version_id',vid,'display_key','A')));
 if (select display_key from public.program_songs where program_id=pid and position=0)<>'G' then raise exception 'reorder failed';end if;
 if (public.get_band_snapshot()->'programs'->0->>'revision')::int<>2 or public.get_band_snapshot()->'program_songs'->0->>'display_key'<>'G' then raise exception 'snapshot mismatch';end if;
 begin perform public.save_program(pid,1,'LOST','2026-12-05 12:30:00+00','','','[]');raise exception 'stale program write allowed'; exception when raise_exception then if sqlerrm not like 'CONFLICT:%' then raise; end if; end;
 begin perform public.delete_band_item('songs',sid,2);raise exception 'referenced song deleted'; exception when foreign_key_violation then null; end;
 if public.delete_band_item('programs',pid,1) then raise exception 'stale delete allowed'; end if;
 select count(*) into n from realtime.messages;
 if not public.delete_band_item('programs',pid,2) then raise exception 'program delete failed';end if;
 if (select count(*) from realtime.messages)<=n then raise exception 'delete invalidation missing';end if;
 if not public.delete_band_item('songs',sid,2) then raise exception 'song delete failed';end if;
 if exists(select 1 from public.song_versions where song_id=sid) then raise exception 'version not cascaded'; end if;
 if not exists(select 1 from realtime.messages where event='changed' and private and payload='{}'::jsonb) then raise exception 'private invalidation missing'; end if;
 -- Reference links. The calls above send no links, like the first released app version.
 sid:=public.save_song(null,0,'Links','','C',null,null,0,'Original','C','C','C');
 select id into vid from public.song_versions where song_id=sid;
 if (select links from public.songs where id=sid)<>'{}' then raise exception 'links should start empty'; end if;
 perform public.save_song(sid,1,'Links','','C',null,vid,1,'Original','C','C','C',array['https://youtu.be/a','http://example.com/b?x=1&y=2']);
 if public.get_band_snapshot()->'songs'->0->'links'<>'["https://youtu.be/a","http://example.com/b?x=1&y=2"]'::jsonb then raise exception 'links not saved in order or missing from snapshot'; end if;
 perform public.save_song(p_id=>sid,p_revision=>2,p_title=>'Old app edit',p_artist=>'',p_original_key=>'C',p_tempo=>null,p_version_id=>vid,p_version_revision=>2,p_version_name=>'Original',p_version_key=>'C',p_content=>'C',p_raw_import=>'C');
 if (select cardinality(links) from public.songs where id=sid and title='Old app edit')<>2 then raise exception 'old app version erased links'; end if;
 foreach bad in array array['javascript:alert(1)','data:text/html,x','youtu.be/a','https://a b','','https://'||repeat('a',1000),E'https://a.com\njavascript:x'] loop
  begin perform public.save_song(sid,3,'BAD','','C',null,vid,3,'Original','C','C','C',array['https://ok.example',bad]);raise exception 'bad link accepted: %',bad; exception when raise_exception then if sqlerrm not like 'Reference links must be%' then raise; end if; end;
 end loop;
 begin perform public.save_song(sid,3,'BAD','','C',null,vid,3,'Original','C','C','C',array[null]::text[]);raise exception 'null link accepted'; exception when raise_exception then if sqlerrm not like 'Reference links must be%' then raise; end if; end;
 begin perform public.save_song(sid,3,'BAD','','C',null,vid,3,'Original','C','C','C',array_fill('https://a.example'::text,array[11]));raise exception '11 links accepted'; exception when raise_exception then if sqlerrm not like 'A song can have up to 10%' then raise; end if; end;
 begin perform public.save_song(sid,2,'LOST','','C',null,vid,3,'Original','C','C','C','{}');raise exception 'stale link write allowed'; exception when raise_exception then if sqlerrm not like 'CONFLICT:%' then raise; end if; end;
 if (select title||cardinality(links) from public.songs where id=sid)<>'Old app edit2' then raise exception 'refused save changed the song'; end if;
 perform public.save_song(sid,3,'Links','','C',null,vid,3,'Original','C','C','C','{}');
 if (select links from public.songs where id=sid)<>'{}' then raise exception 'links not cleared'; end if;
 if not public.delete_band_item('songs',sid,4) then raise exception 'song with links not deleted'; end if;
 -- Instrument notes, saved apart from the song.
 sid:=public.save_song(null,0,'Notes','','C',null,null,0,'Original','C','C','C');
 select id into vid from public.song_versions where song_id=sid;
 if public.get_band_snapshot()->'song_notes'<>'[]'::jsonb then raise exception 'notes should start empty'; end if;
 select count(*) into n from realtime.messages;
 perform public.save_song_notes(sid,'drums',E'Verse 2: half time\nഎന്റെ ഗാനം',0);
 if (select count(*) from realtime.messages)<=n then raise exception 'notes invalidation missing'; end if;
 perform public.save_song_notes(sid,'bass','Root notes only',0);
 if jsonb_array_length(public.get_band_snapshot()->'song_notes')<>2 or not exists(select 1 from jsonb_array_elements(public.get_band_snapshot()->'song_notes') x where x->>'song_id'=sid::text and x->>'instrument'='drums' and x->>'notes'=E'Verse 2: half time\nഎന്റെ ഗാനം' and x->>'revision'='1') then raise exception 'notes missing from snapshot'; end if;
 if (select revision from public.songs where id=sid)<>1 then raise exception 'saving notes changed the song revision'; end if;
 perform public.save_song(sid,1,'Notes edited','','C',null,vid,1,'Original','C','C','C');
 if (select count(*) from public.song_notes where song_id=sid)<>2 then raise exception 'editing the song lost notes'; end if;
 perform public.save_song_notes(sid,'drums','Straight',1);
 if (select notes||revision from public.song_notes where song_id=sid and instrument='drums')<>'Straight2' then raise exception 'notes not updated'; end if;
 foreach n in array array[0,1,3,null] loop
  begin perform public.save_song_notes(sid,'drums','LOST',n);raise exception 'stale notes write allowed: %',n; exception when raise_exception then if sqlerrm not like 'CONFLICT:%' then raise; end if; end;
 end loop;
 begin perform public.save_song_notes('33333333-3333-3333-3333-333333333333','drums','LOST',0);raise exception 'notes saved for a missing song'; exception when raise_exception then if sqlerrm not like 'CONFLICT:%' then raise; end if; end;
 begin perform public.save_song_notes(sid,'violin','x',0);raise exception 'unknown instrument accepted'; exception when check_violation then null; end;
 begin perform public.save_song_notes(sid,'piano',repeat('a',5001),0);raise exception 'long notes accepted'; exception when check_violation then null; end;
 begin perform public.save_song_notes(sid,'piano',null,0);raise exception 'null notes accepted'; exception when not_null_violation then null; end;
 begin update public.song_notes set notes='bypass' where song_id=sid;raise exception 'direct notes write allowed'; exception when insufficient_privilege then null; end;
 if (select notes||revision from public.song_notes where song_id=sid and instrument='drums')<>'Straight2' then raise exception 'refused save changed the notes'; end if;
 perform public.save_song_notes(sid,'drums','',2);
 if (select notes from public.song_notes where song_id=sid and instrument='drums')<>'' then raise exception 'notes not cleared'; end if;
 if not public.delete_band_item('songs',sid,2) then raise exception 'song with notes not deleted'; end if;
 if exists(select 1 from public.song_notes where song_id=sid) then raise exception 'notes not deleted with the song'; end if;
 -- Leave a row to check RLS below.
 sid:=public.save_song(null,0,'Private','', 'C',null,null,0,'Original','C','C','C');
 select id into vid from public.song_versions where song_id=sid;
 perform public.save_song_notes(sid,'vocal','Private notes',0);
 perform public.save_program(null,0,'Private program',now(),'','',jsonb_build_array(jsonb_build_object('song_id',sid,'song_version_id',vid,'display_key','C')));
end $$;
select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222',true);
do $$ begin
 if public.is_band_member() then raise exception 'nonmember authorized'; end if;
 begin perform public.get_band_snapshot();raise exception 'nonmember snapshot access';exception when insufficient_privilege then null;end;
 if exists(select 1 from realtime.messages) then raise exception 'nonmember broadcast access'; end if;
 if exists(select 1 from public.songs) or exists(select 1 from public.song_versions) or exists(select 1 from public.programs) or exists(select 1 from public.program_songs) or exists(select 1 from public.song_notes) then raise exception 'RLS leaked rows'; end if;
 begin perform public.save_song_notes((select '11111111-1111-1111-1111-111111111111'::uuid),'drums','bad',0);raise exception 'nonmember notes write';exception when insufficient_privilege then null;end;
 begin perform public.save_program(null,0,'bad',now(),'','','[]'::jsonb);raise exception 'nonmember program write';exception when insufficient_privilege then null;end;
 begin perform public.delete_band_item('songs','11111111-1111-1111-1111-111111111111',1);raise exception 'nonmember delete';exception when insufficient_privilege then null;end;
 begin perform public.save_song(null,0,'bad','','C',null,null,0,'Original','C','C','C');raise exception 'nonmember wrote'; exception when insufficient_privilege then null;end;
end $$;
reset role;
set local role anon;
do $$ begin
 if exists(select 1 from public.songs) or exists(select 1 from public.song_versions) or exists(select 1 from public.programs) or exists(select 1 from public.program_songs) then raise exception 'anonymous read leaked'; end if;
 begin perform public.get_band_snapshot();raise exception 'anonymous snapshot access';exception when insufficient_privilege then null;end;
 if exists(select 1 from realtime.messages) then raise exception 'anonymous broadcast access'; end if;
 begin perform 1 from public.song_notes; raise exception 'anonymous notes read'; exception when insufficient_privilege then null;end;
 begin perform public.is_band_member(); raise exception 'anon executed member check'; exception when insufficient_privilege then null;end;
end $$;
rollback;
