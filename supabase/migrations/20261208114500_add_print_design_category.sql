-- Keep design as the existing social-media design key; print is independent.
alter table public.stc_tasks drop constraint stc_tasks_report_category_check;
alter table public.stc_tasks add constraint stc_tasks_report_category_check check(report_category in ('design','print_design','ai_image','ai_video','video','caption','content','datasheet','photo','software_development','other','urgent'));
