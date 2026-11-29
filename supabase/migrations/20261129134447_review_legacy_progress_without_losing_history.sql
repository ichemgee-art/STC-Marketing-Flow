create table public.stc_legacy_progress_reviews(source_progress_id uuid primary key references public.stc_seo_progress(id) on delete restrict,destination_progress_id uuid unique references public.stc_seo_progress(id) on delete restrict,decision text not null check(decision in ('retained','transferred')),reviewed_by uuid not null references public.stc_members(id),reviewed_at timestamptz not null default now(),check((decision='transferred')=(destination_progress_id is not null)));
alter table public.stc_legacy_progress_reviews enable row level security;
revoke all on public.stc_legacy_progress_reviews from public,anon,authenticated;
grant select on public.stc_legacy_progress_reviews to authenticated;
create policy stc_legacy_progress_review_read on public.stc_legacy_progress_reviews for select to authenticated using((select stc_private.is_manager()));
create function stc_private.review_legacy_progress(p_source uuid,p_destination uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare source_row public.stc_seo_progress%rowtype;source_target public.stc_seo_targets%rowtype;dest public.stc_seo_targets%rowtype;correct_month text;new_id uuid;
begin
 if not stc_private.is_manager() then raise exception 'Manager required' using errcode='42501';end if;
 select * into strict source_row from public.stc_seo_progress where id=p_source for update;
 select * into strict source_target from public.stc_seo_targets where id=source_row.target_id;
 correct_month:=to_char(source_row.work_date+case when extract(day from source_row.work_date)>=26 then interval '1 month' else interval '0 days' end,'YYYY-MM');
 if correct_month=source_target.month_key then raise exception 'Not an out-of-cycle legacy entry';end if;
 if exists(select 1 from public.stc_legacy_progress_reviews where source_progress_id=p_source) then raise exception 'Legacy entry already reviewed';end if;
 if p_destination is not null then
  select * into strict dest from public.stc_seo_targets where id=p_destination for update;
  if dest.archived_at is not null or dest.profile_id<>source_target.profile_id or dest.month_key<>correct_month or lower(btrim(dest.title))<>lower(btrim(source_target.title)) or dest.cadence<>source_target.cadence or (dest.target_count is null)<>(source_target.target_count is null) then raise exception 'Destination must be the matching active target in the correct month';end if;
  insert into public.stc_seo_progress(target_id,work_date,done_count,note,created_by) values(dest.id,source_row.work_date,source_row.done_count,source_row.note,source_row.created_by) returning id into new_id;
 end if;
 insert into public.stc_legacy_progress_reviews(source_progress_id,destination_progress_id,decision,reviewed_by) values(p_source,new_id,case when new_id is null then 'retained' else 'transferred' end,auth.uid());
 return new_id;
end;$$;
revoke all on function stc_private.review_legacy_progress(uuid,uuid) from public,anon;
grant execute on function stc_private.review_legacy_progress(uuid,uuid) to authenticated;
create function public.stc_review_legacy_progress(p_source uuid,p_destination uuid default null) returns uuid language sql security invoker set search_path='' as $$select stc_private.review_legacy_progress(p_source,p_destination)$$;
revoke all on function public.stc_review_legacy_progress(uuid,uuid) from public,anon;
grant execute on function public.stc_review_legacy_progress(uuid,uuid) to authenticated;
CREATE OR REPLACE FUNCTION stc_private.guard_seo_progress_edit()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare cap integer; cadence_value text; total bigint; target_month text; first_day date; last_day date;
begin
 if tg_op='UPDATE' then
  if exists(select 1 from public.stc_legacy_progress_reviews where source_progress_id=old.id) then raise exception 'Reviewed legacy progress is immutable';end if;
  if new.id is distinct from old.id or new.target_id is distinct from old.target_id or new.work_date is distinct from old.work_date or new.created_by is distinct from old.created_by or new.created_at is distinct from old.created_at then raise exception 'Achievement identity cannot be changed'; end if;
  new.version=old.version+1;
 end if;
 select coalesce(t.target_count,1),t.cadence,t.month_key into cap,cadence_value,target_month from public.stc_seo_targets t where t.id=new.target_id and t.archived_at is null for update;
 if not found then raise exception 'Target not found'; end if;
 first_day:=((target_month||'-01')::date - interval '1 month' + interval '25 days')::date;
 last_day:=(target_month||'-25')::date;
 if tg_op='INSERT' and (new.work_date<first_day or new.work_date>last_day) then raise exception 'Work date outside company month' using errcode='23514';end if;
 if tg_op='UPDATE' and new.done_count<=old.done_count then return new; end if;
 if new.done_count=0 then return new; end if;
 -- Keep historical out-of-cycle records editable without consuming a new cycle quota.
 select coalesce(sum(p.done_count),0) into total from public.stc_seo_progress p where p.target_id=new.target_id and p.id<>new.id and
 (case when cadence_value='daily' or new.work_date<first_day or new.work_date>last_day then p.work_date=new.work_date else p.work_date between first_day and last_day end);
 if total+new.done_count>cap then raise exception 'Achievement exceeds target limit' using errcode='23514'; end if;
 return new;
end; $function$
;