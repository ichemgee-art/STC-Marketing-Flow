alter table public.stc_media_submissions add column actual_spend numeric check(actual_spend between 0 and 100000000),add column results_count integer check(results_count between 0 and 1000000000),add column result_label text not null default '' check(length(result_label)<=100);
alter policy stc_media_submissions_update on public.stc_media_submissions using (
 (select stc_private.is_manager()) or (submitted_by=(select auth.uid()) and status in ('approved','changes_requested') and exists(select 1 from public.stc_media_briefs b join public.stc_media_profiles p on p.id=b.profile_id where b.id=brief_id and b.deleted_at is null and p.member_id=(select auth.uid())))
);
create table public.stc_media_submission_history(id uuid primary key default gen_random_uuid(),submission_id uuid not null references public.stc_media_submissions(id) on delete restrict,brief_id uuid not null references public.stc_media_briefs(id),snapshot jsonb not null,archived_at timestamptz not null default now());
alter table public.stc_media_submission_history enable row level security;
revoke all on public.stc_media_submission_history from public,anon,authenticated;
grant select on public.stc_media_submission_history to authenticated;
create policy stc_media_history_read on public.stc_media_submission_history for select to authenticated using ((select stc_private.is_member()) and ((select stc_private.is_manager()) or exists(select 1 from public.stc_media_briefs b join public.stc_media_profiles p on p.id=b.profile_id where b.id=brief_id and b.deleted_at is null and p.member_id=(select auth.uid()))));
create index stc_media_history_brief_idx on public.stc_media_submission_history(brief_id,archived_at desc);
create function stc_private.archive_media_submission() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if old.status in ('approved','changes_requested') and new.status='pending_review' then insert into public.stc_media_submission_history(submission_id,brief_id,snapshot) values(old.id,old.brief_id,to_jsonb(old));end if;
 return new;
end;$$;
create trigger stc_media_history_archive after update on public.stc_media_submissions for each row execute function stc_private.archive_media_submission();
revoke all on function stc_private.archive_media_submission() from public,anon,authenticated;
CREATE OR REPLACE FUNCTION stc_private.guard_media_submission()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE owner_id uuid;
DECLARE deleted timestamptz;
DECLARE mgr boolean:=stc_private.is_manager();
BEGIN
 SELECT p.member_id,b.deleted_at INTO owner_id,deleted FROM public.stc_media_briefs b
 JOIN public.stc_media_profiles p ON p.id=b.profile_id
 WHERE b.id=NEW.brief_id;
 IF auth.uid() IS NULL OR owner_id IS NULL OR deleted IS NOT NULL THEN
  RAISE EXCEPTION 'Campaign is unavailable';
 END IF;
 IF TG_OP='INSERT' THEN
  IF mgr OR owner_id IS DISTINCT FROM auth.uid() OR NEW.submitted_by IS DISTINCT FROM auth.uid()
   OR NEW.status<>'pending_review' OR NEW.review_note<>'' OR NEW.reviewed_by IS NOT NULL THEN
   RAISE EXCEPTION 'Only Ahmed can submit a campaign report';
  END IF;
 ELSE
  IF NEW.id IS DISTINCT FROM OLD.id OR NEW.brief_id IS DISTINCT FROM OLD.brief_id
   OR NEW.submitted_by IS DISTINCT FROM OLD.submitted_by OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
   RAISE EXCEPTION 'Campaign report identity cannot be changed';
  END IF;
  IF mgr THEN
   IF OLD.status<>'pending_review' OR NEW.status NOT IN ('approved','changes_requested')
    OR NEW.campaign_post IS DISTINCT FROM OLD.campaign_post
    OR NEW.campaign_goal IS DISTINCT FROM OLD.campaign_goal
    OR NEW.daily_budget IS DISTINCT FROM OLD.daily_budget
    OR NEW.currency IS DISTINCT FROM OLD.currency
    OR NEW.start_date IS DISTINCT FROM OLD.start_date
    OR NEW.end_date IS DISTINCT FROM OLD.end_date
    OR NEW.results IS DISTINCT FROM OLD.results
    OR NEW.note IS DISTINCT FROM OLD.note
    OR NEW.actual_spend IS DISTINCT FROM OLD.actual_spend OR NEW.results_count IS DISTINCT FROM OLD.results_count OR NEW.result_label IS DISTINCT FROM OLD.result_label THEN
    RAISE EXCEPTION 'Manager may only review a submitted report';
   END IF;
   IF NEW.status='changes_requested' AND trim(NEW.review_note)='' THEN
    RAISE EXCEPTION 'Review feedback is required for requested changes';
   END IF;
   NEW.reviewed_by:=auth.uid();
  ELSIF owner_id=auth.uid() THEN
   IF OLD.status NOT IN ('changes_requested','approved') OR NEW.status<>'pending_review'
    OR NEW.review_note<>'' OR NEW.reviewed_by IS NOT NULL THEN
    RAISE EXCEPTION 'Only a returned report can be resubmitted';
   END IF;
  ELSE
   RAISE EXCEPTION 'Not authorized to update this report';
  END IF;
  NEW.updated_at:=clock_timestamp();
 END IF;
 RETURN NEW;
END
$function$
;
CREATE OR REPLACE FUNCTION stc_private.guard_nonempty_media_submission()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
 if new.status='pending_review' and (tg_op='INSERT' or old.status in ('changes_requested','approved')) and btrim(new.campaign_post)='' and btrim(new.campaign_goal)='' and new.daily_budget is null and new.start_date is null and new.end_date is null and btrim(new.results)='' and btrim(new.note)='' and new.actual_spend is null and new.results_count is null then raise exception 'Campaign report cannot be empty';end if;
 return new;
end;$function$
;
create table public.stc_account_presence(member_id uuid primary key references public.stc_members(id),last_seen timestamptz not null default now());
alter table public.stc_account_presence enable row level security;
revoke all on public.stc_account_presence from public,anon,authenticated;
grant select,insert,update(last_seen) on public.stc_account_presence to authenticated;
create policy stc_presence_read on public.stc_account_presence for select to authenticated using((select stc_private.is_member()) and (member_id=(select auth.uid()) or (select stc_private.is_manager())));
create policy stc_presence_insert on public.stc_account_presence for insert to authenticated with check(member_id=(select auth.uid()) and (select stc_private.is_member()));
create policy stc_presence_update on public.stc_account_presence for update to authenticated using(member_id=(select auth.uid()) and (select stc_private.is_member())) with check(member_id=(select auth.uid()) and (select stc_private.is_member()));
create function stc_private.touch_account_presence() returns trigger language plpgsql set search_path='' as $$begin new.last_seen=clock_timestamp();return new;end;$$;
create trigger stc_presence_touch before insert or update on public.stc_account_presence for each row execute function stc_private.touch_account_presence();
revoke all on function stc_private.touch_account_presence() from public,anon,authenticated;
