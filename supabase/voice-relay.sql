create extension if not exists pg_cron;
create table public.wordflow_voice_relay (
 owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 id uuid not null, clip_key text not null check(length(clip_key) between 1 and 8192),
 text_hash text not null check(text_hash ~ '^[0-9a-f]{64}$'),
 mime text not null check(mime ~ '^audio/[A-Za-z0-9.+;-]+' and length(mime)<120),
 audio text not null check(length(audio) between 4 and 5592408 and audio !~ '[^a-zA-Z0-9+/=]'),
 created_at timestamptz not null default now(), primary key(owner_id,id)
);
create index wordflow_voice_expiry on public.wordflow_voice_relay(created_at);
alter table public.wordflow_voice_relay enable row level security;
revoke all on public.wordflow_voice_relay from public,anon,authenticated;
grant select,insert(id,clip_key,text_hash,mime,audio) on public.wordflow_voice_relay to authenticated;
create policy read_recent_own on public.wordflow_voice_relay for select to authenticated
 using (owner_id=(select auth.uid()) and created_at > now()-interval '7 days');
create policy add_own on public.wordflow_voice_relay for insert to authenticated
 with check (owner_id=(select auth.uid()));
select cron.schedule('wf-expire-voice-relay','*/10 * * * *',$$delete from public.wordflow_voice_relay where created_at <= now()-interval '7 days'$$);
