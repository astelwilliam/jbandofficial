-- Disposable local PostgreSQL harness ONLY. Never apply to a Supabase project.
create role anon nologin;
create role authenticated nologin;
create schema auth;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
create schema realtime;
create table realtime.messages (id bigint generated always as identity, extension text, topic text, payload jsonb, event text, private boolean);
alter table realtime.messages enable row level security;
create function realtime.topic() returns text language sql stable as $$ select current_setting('realtime.test.topic',true) $$;
create function realtime.send(payload jsonb,event text,topic text,private boolean) returns void language sql security definer as $$ insert into realtime.messages(extension,topic,payload,event,private) values('broadcast',topic,payload,event,private) $$;
grant usage on schema public,auth,realtime to anon, authenticated;
grant select on realtime.messages to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant execute on functions to anon, authenticated;
create publication supabase_realtime;
