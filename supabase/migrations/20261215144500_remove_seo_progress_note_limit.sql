-- Achievement notes are free-form text, including multiple URLs.
-- Remove the old 3000-character cap without changing authorization or quantity limits.
ALTER TABLE public.stc_seo_progress DROP CONSTRAINT IF EXISTS stc_seo_progress_note_check;
