alter table public.stc_comments add column deleted_at timestamptz;
grant update(deleted_at) on public.stc_comments to authenticated;
create or replace function stc_private.guard_comment_edit() returns trigger language plpgsql set search_path='' as $$
begin
 if tg_op='INSERT' then
   new.deleted_at=null;new.edited_at=null;new.version=1;return new;
 end if;
 if old.deleted_at is not null then raise exception 'Removed notes cannot be changed';end if;
 if (to_jsonb(new)-'body'-'version'-'edited_at'-'deleted_at') is distinct from (to_jsonb(old)-'body'-'version'-'edited_at'-'deleted_at') then raise exception 'Comment identity cannot be changed';end if;
 if new.deleted_at is not null then
   if new.body is distinct from old.body then raise exception 'Removal must be a separate operation';end if;
   new.deleted_at=clock_timestamp();
 end if;
 new.version=old.version+1;new.edited_at=clock_timestamp();return new;
end;$$;
create trigger stc_comment_insert_guard before insert on public.stc_comments for each row execute function stc_private.guard_comment_edit();
alter policy stc_team_comment_edit on public.stc_comments
using (
  deleted_at is null and (author_id=(select auth.uid()) or stc_private.can_access_team_member(author_id))
  and exists(select 1 from public.stc_tasks t where t.id=task_id and t.deleted_at is null and t.status<>'approved' and stc_private.can_access_team_member(t.assignee_id))
);