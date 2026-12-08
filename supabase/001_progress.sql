-- WordFlow phase 1: one revision-controlled progress snapshot per authenticated account.
begin;
create table if not exists public.wordflow_progress_v1 (
  user_id uuid primary key references auth.users(id) on delete cascade,
  revision bigint not null check (revision >= 1),
  payload jsonb not null check (jsonb_typeof(payload) = 'object' and octet_length(payload::text) <= 5000000),
  updated_at timestamptz not null default now()
);
alter table public.wordflow_progress_v1 enable row level security;
revoke all on public.wordflow_progress_v1 from public, anon, authenticated;
grant select, insert, update on public.wordflow_progress_v1 to authenticated;
drop policy if exists wordflow_read_own on public.wordflow_progress_v1;
create policy wordflow_read_own on public.wordflow_progress_v1 for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists wordflow_insert_own on public.wordflow_progress_v1;
create policy wordflow_insert_own on public.wordflow_progress_v1 for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists wordflow_update_own on public.wordflow_progress_v1;
create policy wordflow_update_own on public.wordflow_progress_v1 for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
notify pgrst, 'reload schema';
commit;
