-- Extend the existing task category constraint without changing historical tasks.
alter table public.stc_tasks drop constraint stc_tasks_report_category_check;
alter table public.stc_tasks add constraint stc_tasks_report_category_check check(report_category in ('design','ai_image','ai_video','video','caption','content','datasheet','photo','software_development','other'));
