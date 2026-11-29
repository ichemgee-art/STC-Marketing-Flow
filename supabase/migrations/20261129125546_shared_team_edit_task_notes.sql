alter table public.stc_comments add column version integer not null default 1, add column edited_at timestamptz;
grant update(body) on public.stc_comments to authenticated;
create policy stc_team_comment_edit on public.stc_comments for update to authenticated
using (
  (author_id=(select auth.uid()) or stc_private.can_access_team_member(author_id))
  and exists(select 1 from public.stc_tasks t where t.id=task_id and t.deleted_at is null and t.status<>'approved' and stc_private.can_access_team_member(t.assignee_id))
)
with check (
  (author_id=(select auth.uid()) or stc_private.can_access_team_member(author_id))
  and exists(select 1 from public.stc_tasks t where t.id=task_id and t.deleted_at is null and t.status<>'approved' and stc_private.can_access_team_member(t.assignee_id))
);
create function stc_private.guard_comment_edit() returns trigger language plpgsql set search_path='' as $$
begin
 if (to_jsonb(new)-'body'-'version'-'edited_at') is distinct from (to_jsonb(old)-'body'-'version'-'edited_at') then raise exception 'Comment identity cannot be changed';end if;
 new.version=old.version+1;new.edited_at=clock_timestamp();return new;
end;$$;
create trigger stc_comment_edit_guard before update on public.stc_comments for each row execute function stc_private.guard_comment_edit();
CREATE OR REPLACE FUNCTION stc_private.guard_task()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM public.stc_members WHERE id=new.assignee_id AND active) THEN
   RAISE EXCEPTION 'Inactive or invalid assignee';
 END IF;
 IF tg_op='INSERT' THEN
   IF new.status <> 'todo' THEN RAISE EXCEPTION 'New tasks must start To Do'; END IF;
   new.created_by=auth.uid(); new.created_at=now(); new.updated_at=now(); new.version=1;
   RETURN new;
 END IF;
 IF new.id IS DISTINCT FROM old.id OR new.created_by IS DISTINCT FROM old.created_by OR new.created_at IS DISTINCT FROM old.created_at THEN
   RAISE EXCEPTION 'Immutable task fields';
 END IF;
 IF old.deleted_at IS NOT NULL THEN RAISE EXCEPTION 'Removed tasks cannot be changed'; END IF;
 IF new.deleted_at IS DISTINCT FROM old.deleted_at THEN
   IF NOT stc_private.is_manager() OR new.deleted_at IS NULL OR new.deleted_by IS DISTINCT FROM auth.uid() THEN
     RAISE EXCEPTION 'Only a manager can remove tasks';
   END IF;
   IF (to_jsonb(new) - 'deleted_at' - 'deleted_by' - 'updated_at' - 'version') IS DISTINCT FROM
      (to_jsonb(old) - 'deleted_at' - 'deleted_by' - 'updated_at' - 'version') THEN
      RAISE EXCEPTION 'Removal must be a separate operation';
   END IF;
   new.version=old.version+1; new.updated_at=clock_timestamp(); RETURN new;
 END IF;
 IF new.deleted_by IS DISTINCT FROM old.deleted_by OR new.deleted_at IS NOT NULL THEN
   RAISE EXCEPTION 'Invalid removal metadata';
 END IF;
 IF NOT stc_private.is_manager() AND (
   new.title<>old.title OR new.description<>old.description OR
   new.assignee_id<>old.assignee_id OR new.due_date IS DISTINCT FROM old.due_date OR
   new.priority<>old.priority OR new.review_note<>old.review_note
 ) THEN RAISE EXCEPTION 'Only a manager can edit assignment and review fields'; END IF;
 IF NOT stc_private.is_manager() AND (new.report_brand is distinct from old.report_brand or new.report_category is distinct from old.report_category or new.requested_quantity is distinct from old.requested_quantity or (new.actual_quantity is distinct from old.actual_quantity and new.status<>'waiting_review')) THEN RAISE EXCEPTION 'Invalid reporting metadata change'; END IF;
 IF old.status='approved' THEN
  IF NOT stc_private.is_manager() OR (to_jsonb(new)-'report_brand'-'report_category'-'requested_quantity'-'actual_quantity'-'version'-'updated_at') IS DISTINCT FROM (to_jsonb(old)-'report_brand'-'report_category'-'requested_quantity'-'actual_quantity'-'version'-'updated_at') THEN RAISE EXCEPTION 'Approved tasks are immutable'; END IF;
  new.version=old.version+1;new.updated_at=clock_timestamp();return new;
 END IF;
 -- Shared content team may correct only the submission note while review is pending.
 IF old.status='waiting_review' AND new.status=old.status
    AND stc_private.can_access_team_member(old.assignee_id)
    AND (to_jsonb(new)-'submission_note'-'updated_at'-'version') IS NOT DISTINCT FROM
        (to_jsonb(old)-'submission_note'-'updated_at'-'version') THEN
   new.version=old.version+1; new.updated_at=clock_timestamp(); return new;
 END IF;
 IF old.status='waiting_review' AND
    (NOT stc_private.is_manager() OR new.status NOT IN ('waiting_review','approved','changes_requested')) THEN
    RAISE EXCEPTION 'Submission is locked during review';
 END IF;
 IF new.status IS DISTINCT FROM old.status THEN
   IF new.status IN ('approved','changes_requested') THEN
     IF NOT stc_private.is_manager() OR old.status<>'waiting_review' THEN
       RAISE EXCEPTION 'Manager review required';
     END IF;
   ELSIF old.status='waiting_review' THEN RAISE EXCEPTION 'Submission awaits manager review';
   END IF;
   IF new.status='tomorrow' THEN new.planned_for=((now() AT TIME ZONE 'Africa/Cairo')::date+1); END IF;
 END IF;
 new.version=old.version+1; new.updated_at=clock_timestamp(); RETURN new;
END;
$function$
;