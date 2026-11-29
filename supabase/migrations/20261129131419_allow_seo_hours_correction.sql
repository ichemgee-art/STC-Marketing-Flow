create schema if not exists extensions;
create extension if not exists btree_gist with schema extensions;
alter table public.stc_seo_hours
 add column version integer not null default 1,
 add column edited_at timestamptz,
 add constraint stc_seo_hours_no_overlap exclude using gist
 (profile_id with =, work_date with =, int4range(start_minutes,end_minutes,'[)') with &&);
revoke update on public.stc_seo_hours from authenticated;
grant update(start_minutes,end_minutes) on public.stc_seo_hours to authenticated;
create policy stc_seo_hours_edit on public.stc_seo_hours for update to authenticated
 using (stc_private.is_member() and not stc_private.is_manager() and created_by=(select auth.uid()) and exists(select 1 from public.stc_seo_profiles p where p.id=profile_id and p.member_id=(select auth.uid())))
 with check (stc_private.is_member() and not stc_private.is_manager() and created_by=(select auth.uid()) and exists(select 1 from public.stc_seo_profiles p where p.id=profile_id and p.member_id=(select auth.uid())));
create function stc_private.guard_seo_hours_edit() returns trigger language plpgsql set search_path='' as $$
begin
 if tg_op='INSERT' then new.version=1;new.edited_at=null;return new;end if;
 if (to_jsonb(new)-'start_minutes'-'end_minutes'-'version'-'edited_at') is distinct from (to_jsonb(old)-'start_minutes'-'end_minutes'-'version'-'edited_at') then raise exception 'Only work times can be edited';end if;
 new.version=old.version+1;new.edited_at=clock_timestamp();return new;
end;$$;
create trigger stc_seo_hours_edit_guard before insert or update on public.stc_seo_hours for each row execute function stc_private.guard_seo_hours_edit();
revoke all on function stc_private.guard_seo_hours_edit() from public,anon,authenticated;