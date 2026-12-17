-- Keep earlier reports intact. An approved plan is not a final approval.
alter table public.stc_media_submissions
 add column final_status text not null default 'not_submitted' check(final_status in ('not_submitted','pending_review','changes_requested','approved')),
 add column final_views integer check(final_views between 0 and 1000000000),
 add column final_calls integer check(final_calls between 0 and 1000000000),
 add column final_followers integer check(final_followers between 0 and 1000000000),
 add column final_messages integer check(final_messages between 0 and 1000000000),
 add column final_engagement_rate numeric(5,2) check(final_engagement_rate between 0 and 100),
 add column final_actual_spend numeric check(final_actual_spend between 0 and 100000000),
 add column final_notes text not null default '',
 add column final_review_note text not null default '' check(length(final_review_note)<=3000),
 add column final_submitted_at timestamptz,
 add column final_reviewed_at timestamptz,
 add column final_reviewed_by uuid references public.stc_members(id);
alter table public.stc_media_submissions add constraint stc_media_final_stage_check check(
 (final_status='not_submitted' and final_views is null and final_calls is null and final_followers is null and final_messages is null and final_engagement_rate is null and final_actual_spend is null and final_notes='' and final_review_note='' and final_submitted_at is null and final_reviewed_at is null and final_reviewed_by is null)
 or (status='approved' and final_submitted_at is not null and ((final_status='pending_review' and final_review_note='' and final_reviewed_at is null and final_reviewed_by is null) or (final_status in ('approved','changes_requested') and final_reviewed_at is not null and final_reviewed_by is not null)))
);

alter policy stc_media_submissions_update on public.stc_media_submissions
with check ((select stc_private.is_manager()) or (
 submitted_by=(select auth.uid()) and status in ('pending_review','approved') and exists(
  select 1 from public.stc_media_briefs b join public.stc_media_profiles p on p.id=b.profile_id where b.id=brief_id and b.deleted_at is null and p.member_id=(select auth.uid())
 )));

create or replace function stc_private.guard_media_submission() returns trigger
language plpgsql security invoker set search_path='' as $$
declare owner_id uuid; deleted timestamptz; mgr boolean:=stc_private.is_manager();
declare final_keys text[]:=array['final_status','final_views','final_calls','final_followers','final_messages','final_engagement_rate','final_actual_spend','final_notes','final_review_note','final_submitted_at','final_reviewed_at','final_reviewed_by'];
declare final_review_keys text[]:=array['final_status','final_review_note','final_reviewed_at','final_reviewed_by','updated_at'];
begin
 select p.member_id,b.deleted_at into owner_id,deleted from public.stc_media_briefs b join public.stc_media_profiles p on p.id=b.profile_id where b.id=new.brief_id;
 if auth.uid() is null or not stc_private.is_member() or owner_id is null or deleted is not null then raise exception 'Campaign is unavailable'; end if;
 if tg_op='INSERT' then
  if mgr or owner_id is distinct from auth.uid() or new.submitted_by is distinct from auth.uid() or new.status<>'pending_review' or new.review_note<>'' or new.reviewed_by is not null or new.final_status<>'not_submitted' then raise exception 'Only Ahmed can submit a campaign plan'; end if;
 else
  if (new.id,new.brief_id,new.submitted_by,new.created_at) is distinct from (old.id,old.brief_id,old.submitted_by,old.created_at) then raise exception 'Campaign report identity cannot be changed'; end if;
  if old.status='approved' then
   -- Final-stage updates cannot change an already approved plan (including legacy results).
   if new.status<>'approved' or (to_jsonb(new)-(final_keys||array['updated_at'])) is distinct from (to_jsonb(old)-(final_keys||array['updated_at'])) then raise exception 'Approved campaign plan is locked'; end if;
   if mgr then
    if old.final_status<>'pending_review' or new.final_status not in ('approved','changes_requested') or (to_jsonb(new)-final_review_keys) is distinct from (to_jsonb(old)-final_review_keys) then raise exception 'Manager may only review submitted final results'; end if;
    if new.final_status='changes_requested' and btrim(new.final_review_note)='' then raise exception 'Review feedback is required'; end if;
    new.final_reviewed_by:=auth.uid();new.final_reviewed_at:=clock_timestamp();
   elsif owner_id=auth.uid() and new.submitted_by=auth.uid() then
    if old.final_status not in ('not_submitted','changes_requested') or new.final_status<>'pending_review' or new.final_review_note<>'' or new.final_reviewed_by is not null or new.final_reviewed_at is not null then raise exception 'Only the campaign owner can submit or correct final results';end if;
    new.final_submitted_at:=clock_timestamp();
   else raise exception 'Not authorized to update campaign results'; end if;
  else
   if new.final_status<>'not_submitted' then raise exception 'Approve the campaign plan before submitting final results'; end if;
   if mgr then
    if old.status<>'pending_review' or new.status not in ('approved','changes_requested') or (to_jsonb(new)-array['status','review_note','reviewed_by','updated_at']) is distinct from (to_jsonb(old)-array['status','review_note','reviewed_by','updated_at']) then raise exception 'Manager may only review a submitted plan'; end if;
    if new.status='changes_requested' and btrim(new.review_note)='' then raise exception 'Review feedback is required';end if;
    new.reviewed_by:=auth.uid();
   elsif owner_id=auth.uid() and new.submitted_by=auth.uid() then
    if old.status<>'changes_requested' or new.status<>'pending_review' or new.review_note<>'' or new.reviewed_by is not null then raise exception 'Only a returned plan can be resubmitted';end if;
   else raise exception 'Not authorized to update campaign plan';end if;
  end if;
  new.updated_at:=clock_timestamp();
 end if;
 return new;
end;$$;

-- Keep the previous version before each review/submission transition, including final results.
create or replace function stc_private.archive_media_submission() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if old.status is distinct from new.status or old.final_status is distinct from new.final_status then
  insert into public.stc_media_submission_history(submission_id,brief_id,snapshot) values(old.id,old.brief_id,to_jsonb(old));
 end if;
 return new;
end;$$;
revoke all on function stc_private.archive_media_submission() from public,anon,authenticated;

-- Dedicated final-stage notice; existing department notice trigger still handles plan approval.
create function stc_private.emit_media_final_notice() returns trigger language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); owner_id uuid; pid uuid; campaign_label text; event_kind text;
begin
 if actor is null or new.final_status is not distinct from old.final_status then return new;end if;
 select p.member_id,b.profile_id,coalesce(nullif(b.goal,''),nullif(b.instructions,''),b.post_url) into owner_id,pid,campaign_label from public.stc_media_briefs b join public.stc_media_profiles p on p.id=b.profile_id where b.id=new.brief_id and b.deleted_at is null;
 if owner_id is null then return new;end if;
 event_kind:=case new.final_status when 'pending_review' then 'waiting_review' when 'approved' then 'approved' when 'changes_requested' then 'changes_requested' end;
 if event_kind is null then return new;end if;
 if event_kind='waiting_review' then
  insert into public.stc_department_notices(recipient_id,actor_id,department,kind,subject_id,profile_id,title)
   select id,actor,'media',event_kind,new.brief_id,pid,left('النتائج النهائية: '||campaign_label,300) from public.stc_members where active and role='manager' and id<>actor;
 elsif owner_id<>actor and exists(select 1 from public.stc_members where id=owner_id and active) then
  insert into public.stc_department_notices(recipient_id,actor_id,department,kind,subject_id,profile_id,title) values(owner_id,actor,'media',event_kind,new.brief_id,pid,left('النتائج النهائية: '||campaign_label,300));
 end if;
 return new;
end;$$;
revoke all on function stc_private.emit_media_final_notice() from public,anon,authenticated;
create trigger stc_media_final_notice after update on public.stc_media_submissions for each row execute function stc_private.emit_media_final_notice();
