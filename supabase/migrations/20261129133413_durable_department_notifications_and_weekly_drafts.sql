create table public.stc_department_notices(
 id uuid primary key default gen_random_uuid(),recipient_id uuid not null references public.stc_members(id),actor_id uuid references public.stc_members(id),
 department text not null check(department in ('seo','media')),kind text not null check(kind in ('assigned','updated','waiting_review','approved','changes_requested')),
 subject_id uuid not null,profile_id uuid not null,month_key text,title text not null,created_at timestamptz not null default now(),read_at timestamptz
);
alter table public.stc_department_notices enable row level security;
revoke all on public.stc_department_notices from public,anon,authenticated;
grant select,update(read_at) on public.stc_department_notices to authenticated;
create policy stc_department_notice_read on public.stc_department_notices for select to authenticated using (recipient_id=(select auth.uid()) and (select stc_private.is_member()));
create policy stc_department_notice_mark on public.stc_department_notices for update to authenticated using (recipient_id=(select auth.uid()) and (select stc_private.is_member())) with check(recipient_id=(select auth.uid()) and (select stc_private.is_member()));
create index stc_department_notices_recipient_idx on public.stc_department_notices(recipient_id,created_at desc,id);
alter publication supabase_realtime add table public.stc_department_notices;
create function stc_private.emit_department_notice() returns trigger language plpgsql security definer set search_path='' as $$
declare dep text; event_kind text; person uuid; pid uuid; sid uuid; month text; label text; actor uuid:=auth.uid();
begin
 if actor is null then return new;end if;
 if tg_table_name='stc_seo_targets' then
  dep:='seo';pid:=new.profile_id;sid:=new.id;month:=new.month_key;label:=new.title;
  select member_id into person from public.stc_seo_profiles where id=pid;
  if tg_op='INSERT' then event_kind:='assigned';elsif (new.title,new.details,new.target_count,new.cadence) is distinct from (old.title,old.details,old.target_count,old.cadence) then event_kind:='updated';end if;
 elsif tg_table_name='stc_seo_metrics' then
  dep:='seo';pid:=new.profile_id;sid:=new.id;month:=new.month_key;label:=new.metric_key;
  select member_id into person from public.stc_seo_profiles where id=pid;
  if new.status is distinct from old.status then event_kind:=case new.status when 'pending_review' then 'waiting_review' when 'approved' then 'approved' when 'changes_requested' then 'changes_requested' end;end if;
 elsif tg_table_name='stc_media_briefs' then
  if new.deleted_at is not null then return new;end if;
  dep:='media';pid:=new.profile_id;sid:=new.id;label:=coalesce(nullif(new.goal,''),'Campaign');
  select member_id into person from public.stc_media_profiles where id=pid;
  if tg_op='INSERT' then event_kind:='assigned';elsif (new.post_url,new.goal,new.instructions,new.report_brand) is distinct from (old.post_url,old.goal,old.instructions,old.report_brand) then event_kind:='updated';end if;
 elsif tg_table_name='stc_media_submissions' then
  dep:='media';sid:=new.brief_id;
  select b.profile_id,p.member_id,coalesce(nullif(b.goal,''),'Campaign') into pid,person,label from public.stc_media_briefs b join public.stc_media_profiles p on p.id=b.profile_id where b.id=new.brief_id;
  if tg_op='INSERT' then event_kind:='waiting_review';elsif new.status is distinct from old.status then event_kind:=case new.status when 'pending_review' then 'waiting_review' when 'approved' then 'approved' when 'changes_requested' then 'changes_requested' end;end if;
 end if;
 if event_kind is null or person is null then return new;end if;
 if event_kind='waiting_review' then
  insert into public.stc_department_notices(recipient_id,actor_id,department,kind,subject_id,profile_id,month_key,title)
  select id,actor,dep,event_kind,sid,pid,month,left(coalesce(label,''),300) from public.stc_members where active and role='manager' and id<>actor;
 elsif person<>actor and exists(select 1 from public.stc_members where id=person and active) then
  insert into public.stc_department_notices(recipient_id,actor_id,department,kind,subject_id,profile_id,month_key,title) values(person,actor,dep,event_kind,sid,pid,month,left(coalesce(label,''),300));
 end if;
 return new;
end;$$;
revoke all on function stc_private.emit_department_notice() from public,anon,authenticated;
create trigger stc_target_notice after insert or update on public.stc_seo_targets for each row execute function stc_private.emit_department_notice();
create trigger stc_metric_notice after update on public.stc_seo_metrics for each row execute function stc_private.emit_department_notice();
create trigger stc_brief_notice after insert or update on public.stc_media_briefs for each row execute function stc_private.emit_department_notice();
create trigger stc_submission_notice after insert or update on public.stc_media_submissions for each row execute function stc_private.emit_department_notice();
alter publication supabase_realtime add table public.stc_events;
create table public.stc_weekly_drafts(owner_id uuid not null references public.stc_members(id),brand text not null check(brand in ('stc','ichem')),period_start date not null,period_end date not null check(period_end>=period_start),payload jsonb not null check(jsonb_typeof(payload)='object' and octet_length(payload::text)<=200000),version integer not null default 1,updated_at timestamptz not null default now(),primary key(owner_id,brand,period_start,period_end));
alter table public.stc_weekly_drafts enable row level security;
revoke all on public.stc_weekly_drafts from public,anon,authenticated;
grant select,insert,update(payload) on public.stc_weekly_drafts to authenticated;
create policy stc_weekly_draft_own on public.stc_weekly_drafts for all to authenticated using(owner_id=(select auth.uid()) and (select stc_private.is_manager())) with check(owner_id=(select auth.uid()) and (select stc_private.is_manager()));
create function stc_private.guard_weekly_draft() returns trigger language plpgsql set search_path='' as $$
begin
 if tg_op='INSERT' then new.version=1;else new.version=old.version+1;end if;
 new.updated_at=clock_timestamp();return new;
end;$$;
create trigger stc_weekly_draft_guard before insert or update on public.stc_weekly_drafts for each row execute function stc_private.guard_weekly_draft();
revoke all on function stc_private.guard_weekly_draft() from public,anon,authenticated;
