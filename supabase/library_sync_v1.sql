-- Additive, private per-account text library. Existing progress table is unchanged.
create table public.wordflow_library_v1 (
 user_id uuid not null references auth.users(id) on delete cascade,
 kind text not null check (kind in ('card','block')),
 item_id text not null check (length(item_id) between 1 and 512),
 revision bigint not null check (revision > 0),
 payload jsonb check (payload is null or (jsonb_typeof(payload)='object' and octet_length(payload::text)<=65536)),
 primary key(user_id,kind,item_id),
 unique(user_id,revision)
);
alter table public.wordflow_library_v1 enable row level security;
revoke all on public.wordflow_library_v1 from public, anon, authenticated;
grant select,insert,update on public.wordflow_library_v1 to authenticated;
create policy library_read_own on public.wordflow_library_v1 for select to authenticated using ((select auth.uid())=user_id);
create policy library_insert_own on public.wordflow_library_v1 for insert to authenticated with check ((select auth.uid())=user_id);
create policy library_update_own on public.wordflow_library_v1 for update to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
-- Per-account serialization prevents a committed change from arriving behind a client's cursor.
create function public.wordflow_library_push_v1(p_changes jsonb)
returns table(kind text,item_id text,revision bigint,payload jsonb)
language plpgsql security invoker set search_path = ''
as $$
declare
 uid uuid := auth.uid();
 c jsonb;
 old_revision bigint;
 next_revision bigint;
 k text;
 ident text;
 val jsonb;
 expected bigint;
begin
 if uid is null then raise exception 'Sign in required' using errcode='42501'; end if;
 if jsonb_typeof(p_changes) is distinct from 'array' or jsonb_array_length(p_changes)>100 or octet_length(p_changes::text)>1500000 then
   raise exception 'Invalid library batch' using errcode='22023';
 end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(uid::text,74193));
 select coalesce(max(t.revision),0) into next_revision from public.wordflow_library_v1 t where t.user_id=uid;
 for c in select value from jsonb_array_elements(p_changes) loop
  k:=c->>'kind'; ident:=c->>'item_id'; expected:=coalesce((c->>'expected')::bigint,0);
  val:=nullif(c->'payload','null'::jsonb);
  if k is null or k not in ('card','block') or ident is null or length(ident) not between 1 and 512 or expected<0
    or not (c ? 'payload') then raise exception 'Invalid library item' using errcode='22023'; end if;
  select t.revision into old_revision from public.wordflow_library_v1 t where t.user_id=uid and t.kind=k and t.item_id=ident;
  if coalesce(old_revision,0)<>expected then raise exception 'Library changed concurrently; compare again' using errcode='40001'; end if;
  next_revision:=next_revision+1;
  insert into public.wordflow_library_v1 as t(user_id,kind,item_id,revision,payload) values(uid,k,ident,next_revision,val)
  on conflict on constraint wordflow_library_v1_pkey do update set revision=excluded.revision,payload=excluded.payload;
  kind:=k;item_id:=ident;revision:=next_revision;payload:=val;return next;
 end loop;
end
$$;
revoke all on function public.wordflow_library_push_v1(jsonb) from public, anon, authenticated;
grant execute on function public.wordflow_library_push_v1(jsonb) to authenticated;
