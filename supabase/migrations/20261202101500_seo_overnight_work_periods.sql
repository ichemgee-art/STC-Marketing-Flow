-- Attribute the entire interval to its starting work_date, even past midnight.
-- Existing records and edit authorization remain unchanged.
alter table public.stc_seo_hours
 drop constraint stc_seo_hours_check,
 drop constraint stc_seo_hours_no_overlap,
 add constraint stc_seo_hours_check check (end_minutes > start_minutes and end_minutes <= start_minutes+1440),
 add constraint stc_seo_hours_no_overlap exclude using gist
 (profile_id with =, tsrange(work_date::timestamp + start_minutes * interval '1 minute',work_date::timestamp + end_minutes * interval '1 minute','[)') with &&);
