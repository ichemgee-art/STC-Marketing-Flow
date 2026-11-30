-- Separate tab leases; older account heartbeat remains intact for rolling deployments.
create table public.stc_presence_sessions (
 session_id uuid primary key,
 member_id uuid not null references public.stc_members(id),
 last_seen timestamptz not null default clock_timestamp(),
 active boolean not null default true,
 revision bigint not null check(revision >= 0)
);
create index stc_presence_sessions_member_seen on public.stc_presence_sessions(member_id,last_seen desc);
alter table public.stc_presence_sessions enable row level security;
revoke all on public.stc_presence_sessions from public,anon,authenticated;
grant select,insert,update(active,revision) on public.stc_presence_sessions to authenticated;
create policy stc_presence_sessions_read on public.stc_presence_sessions for select to authenticated using ((select stc_private.is_member()) and (member_id=(select auth.uid()) or (select stc_private.is_manager())));
create policy stc_presence_sessions_insert on public.stc_presence_sessions for insert to authenticated with check (member_id=(select auth.uid()) and (select stc_private.is_member()));
create policy stc_presence_sessions_update on public.stc_presence_sessions for update to authenticated using (member_id=(select auth.uid()) and (select stc_private.is_member())) with check (member_id=(select auth.uid()) and (select stc_private.is_member()));
create function stc_private.touch_presence_session() returns trigger language plpgsql set search_path='' as $$
begin
 if tg_op='UPDATE' and new.revision<=old.revision then return null; end if;
 new.last_seen=clock_timestamp();return new;
end;$$;
create trigger stc_presence_session_touch before insert or update on public.stc_presence_sessions for each row execute function stc_private.touch_presence_session();
revoke all on function stc_private.touch_presence_session() from public,anon,authenticated;
create function public.stc_presence_beat(p_session uuid,p_revision bigint,p_active boolean) returns void language sql security invoker set search_path='' as $$
 insert into public.stc_presence_sessions(session_id,member_id,revision,active)
 values(p_session,auth.uid(),p_revision,p_active)
 on conflict(session_id) do update set revision=excluded.revision,active=excluded.active;
$$;
revoke all on function public.stc_presence_beat(uuid,bigint,boolean) from public,anon,authenticated;
grant execute on function public.stc_presence_beat(uuid,bigint,boolean) to authenticated;
create function public.stc_presence_summary() returns table(member_id uuid,last_seen timestamptz,online boolean) language sql stable security invoker set search_path='' as $$
 select p.member_id,max(p.last_seen),bool_or(p.active and p.last_seen>now()-interval '80 seconds') from public.stc_presence_sessions p group by p.member_id;
$$;
revoke all on function public.stc_presence_summary() from public,anon,authenticated;
grant execute on function public.stc_presence_summary() to authenticated;
alter publication supabase_realtime add table public.stc_presence_sessions;
-- Privileged measurement only; no raw data or credentials exposed.
create function public.stc_database_usage_snapshot() returns bigint language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not stc_private.can_view_storage() then raise exception 'STC authorized storage viewer access required' using errcode='42501';end if;
 return (select sum(pg_catalog.pg_database_size(d.datname))::bigint from pg_catalog.pg_database d);
end;$$;
revoke all on function public.stc_database_usage_snapshot() from public,anon,authenticated;
grant execute on function public.stc_database_usage_snapshot() to authenticated;
