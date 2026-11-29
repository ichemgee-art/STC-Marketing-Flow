alter table public.stc_seo_targets add column archived_at timestamptz;
drop index public.stc_seo_target_definition_unique;
create unique index stc_seo_target_definition_unique on public.stc_seo_targets(profile_id,month_key,lower(btrim(title)),md5(btrim(details)),coalesce(target_count,-1),cadence) where archived_at is null;
revoke delete on public.stc_seo_targets from authenticated;
drop policy stc_seo_target_manager_delete on public.stc_seo_targets;
create function stc_private.guard_target_archive() returns trigger language plpgsql set search_path='' as $$
begin
 if tg_op='INSERT' then new.archived_at=null;return new;end if;
 if new.archived_at is distinct from old.archived_at then
   if (to_jsonb(new)-'archived_at') is distinct from (to_jsonb(old)-'archived_at') then raise exception 'Archive and restore must be separate operations';end if;
   if new.archived_at is not null then new.archived_at=clock_timestamp();end if;
 elsif old.archived_at is not null then raise exception 'Restore an archived target before editing';end if;
 return new;
end;$$;
create trigger stc_archive_target_guard before insert or update on public.stc_seo_targets for each row execute function stc_private.guard_target_archive();
revoke all on function stc_private.guard_target_archive() from public,anon,authenticated;
CREATE OR REPLACE FUNCTION stc_private.guard_seo_progress_edit()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare cap integer; cadence_value text; total bigint; target_month text; first_day date; last_day date;
begin
 if tg_op='UPDATE' then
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
CREATE OR REPLACE FUNCTION public.stc_create_seo_month(p_profile uuid, p_month text, p_label text, p_copy boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare new_id uuid; previous_month text; copied integer:=0; person_slug text;
begin
 if not stc_private.is_manager() then raise exception 'Manager required' using errcode='42501';end if;
 if p_month !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' then raise exception 'Invalid reporting month';end if;
 select slug into strict person_slug from public.stc_seo_profiles where id=p_profile;
 if p_copy then
  select max(month_key) into previous_month from public.stc_seo_targets where profile_id=p_profile and month_key<p_month and archived_at is null;
  if previous_month is null then raise exception 'No previous targets to copy';end if;
 end if;
 insert into public.stc_seo_periods(profile_id,source_sheet,source_filename,source_sha256,month_key,label,period_kind,cells,links,comments,image_count)
 values(p_profile,'from-system-'||p_month,'خطة من السيستم','manual:'||person_slug||':'||p_month,p_month,p_label,'month','{}','{}','{}',0) returning id into new_id;
 if p_copy then
 insert into public.stc_seo_targets(profile_id,month_key,title,details,target_count,target_unit,cadence,created_by)
 select p_profile,p_month,title,details,target_count,target_unit,cadence,auth.uid() from public.stc_seo_targets where profile_id=p_profile and month_key=previous_month and archived_at is null;
 get diagnostics copied=row_count;
 end if;
 return jsonb_build_object('id',new_id,'copied',copied,'source_month',previous_month);
end;$function$
;
