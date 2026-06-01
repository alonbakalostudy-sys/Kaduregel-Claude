-- Make trust the default: new approved participants are trusted for changes
ALTER TABLE public.field_participants ALTER COLUMN can_edit_stats SET DEFAULT true;

-- Backfill: set existing approved participants to trusted, EXCEPT those whose
-- field admin has explicitly recorded distrust in user_trust.
UPDATE public.field_participants fp
SET can_edit_stats = true
WHERE fp.can_edit_stats = false
  AND NOT EXISTS (
    SELECT 1
    FROM public.fields f
    JOIN public.user_trust ut
      ON ut.admin_id = f.created_by
     AND ut.target_user_id = fp.user_id
    WHERE f.id = fp.field_id
      AND ut.trusted = false
  );