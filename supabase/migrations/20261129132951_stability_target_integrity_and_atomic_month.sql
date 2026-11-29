create unique index stc_seo_target_definition_unique on public.stc_seo_targets(profile_id,month_key,lower(btrim(title)),md5(btrim(details)),coalesce(target_count,-1),cadence);
create unique index stc_seo_month_unique on public.stc_seo_periods(profile_id,month_key) where period_kind='month';
create function stc_private.guard_target_definition() returns trigger language plpgsql set search_path='' as $$
declare used_count bigint; first_day date; last_day date;
begin
 if (new.id,new.profile_id,new.month_key,new.created_by,new.created_at) is distinct from (old.id,old.profile_id,old.month_key,old.created_by,old.created_at) then raise exception 'Target identity cannot change';end if;
 if new.target_count is not distinct from old.target_count and new.cadence=old.cadence then return new;end if;
 if exists(select 1 from public.stc_seo_progress p where p.target_id=old.id and p.done_count>0) then
  if new.cadence<>old.cadence or (new.target_count is null)<>(old.target_count is null) then raise exception 'Cannot change target type after recording progress';end if;
  first_day:=((old.month_key||'-01')::date-interval '1 month'+interval '25 days')::date;last_day:=(old.month_key||'-25')::date;
  if new.cadence='daily' then
   select coalesce(max(n),0) into used_count from (select sum(done_count) n from public.stc_seo_progress where target_id=old.id and work_date between first_day and last_day group by work_date) x;
  else select coalesce(sum(done_count),0) into used_count from public.stc_seo_progress where target_id=old.id and work_date between first_day and last_day;end if;
  if coalesce(new.target_count,1)<used_count then raise exception 'Target cannot be smaller than completed work';end if;
 end if;
 return new;
end;$$;
create trigger stc_guard_target_definition before update on public.stc_seo_targets for each row execute function stc_private.guard_target_definition();
revoke all on function stc_private.guard_target_definition() from public,anon,authenticated;
create function public.stc_create_seo_month(p_profile uuid,p_month text,p_label text,p_copy boolean) returns jsonb language plpgsql security invoker set search_path='' as $$
declare new_id uuid; previous_month text; copied integer:=0; person_slug text;
begin
 if not stc_private.is_manager() then raise exception 'Manager required' using errcode='42501';end if;
 if p_month !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' then raise exception 'Invalid reporting month';end if;
 select slug into strict person_slug from public.stc_seo_profiles where id=p_profile;
 if p_copy then
  select max(month_key) into previous_month from public.stc_seo_targets where profile_id=p_profile and month_key<p_month;
  if previous_month is null then raise exception 'No previous targets to copy';end if;
 end if;
 insert into public.stc_seo_periods(profile_id,source_sheet,source_filename,source_sha256,month_key,label,period_kind,cells,links,comments,image_count)
 values(p_profile,'from-system-'||p_month,'خطة من السيستم','manual:'||person_slug||':'||p_month,p_month,p_label,'month','{}','{}','{}',0) returning id into new_id;
 if p_copy then
 insert into public.stc_seo_targets(profile_id,month_key,title,details,target_count,target_unit,cadence,created_by)
 select p_profile,p_month,title,details,target_count,target_unit,cadence,auth.uid() from public.stc_seo_targets where profile_id=p_profile and month_key=previous_month;
 get diagnostics copied=row_count;
 end if;
 return jsonb_build_object('id',new_id,'copied',copied,'source_month',previous_month);
end;$$;
revoke all on function public.stc_create_seo_month(uuid,text,text,boolean) from public,anon;
grant execute on function public.stc_create_seo_month(uuid,text,text,boolean) to authenticated;
create function stc_private.guard_nonempty_media_submission() returns trigger language plpgsql set search_path='' as $$
begin
 if new.status='pending_review' and (tg_op='INSERT' or old.status='changes_requested') and btrim(new.campaign_post)='' and btrim(new.campaign_goal)='' and new.daily_budget is null and new.start_date is null and new.end_date is null and btrim(new.results)='' and btrim(new.note)='' then raise exception 'Campaign report cannot be empty';end if;
 return new;
end;$$;
create trigger stc_guard_nonempty_media_submission before insert or update on public.stc_media_submissions for each row execute function stc_private.guard_nonempty_media_submission();
revoke all on function stc_private.guard_nonempty_media_submission() from public,anon,authenticated;