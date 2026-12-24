-- Store total engagement counts instead of percentages, keeping the existing column for compatibility.
alter table public.stc_media_submissions
  drop constraint stc_media_submissions_final_engagement_rate_check,
  alter column final_engagement_rate type numeric(12,2),
  add constraint stc_media_submissions_final_engagement_rate_check
    check (final_engagement_rate between 0 and 1000000000
      and final_engagement_rate = trunc(final_engagement_rate));
