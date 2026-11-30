-- Team may read aggregate project capacity only, never private file metadata.
create function public.stc_team_usage_snapshot() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare stored bigint; db bigint;
begin
 if auth.uid() is null or not stc_private.is_member() or not exists(select 1 from public.stc_members m where m.id=auth.uid() and m.active and m.shared_team) then
   raise exception 'STC shared team access required' using errcode='42501';
 end if;
 select coalesce(sum(case when (o.metadata->>'size') ~ '^[0-9]{1,18}$' then (o.metadata->>'size')::bigint else 0 end),0)::bigint into stored from storage.objects o where o.archived_at is null and not coalesce(o.is_delete_marker,false) and o.name<>'.emptyFolderPlaceholder';
 select sum(pg_catalog.pg_database_size(d.datname))::bigint into db from pg_catalog.pg_database d;
 return jsonb_build_object('storage_bytes',stored,'database_bytes',db,'measured_at',clock_timestamp());
end;$$;
revoke all on function public.stc_team_usage_snapshot() from public,anon,authenticated;
grant execute on function public.stc_team_usage_snapshot() to authenticated;
