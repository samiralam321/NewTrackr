-- ==============================================================================
-- TRACKR: deleting a post also deletes its photo file. Safe to run more than once.
-- Run in the Supabase SQL editor AFTER 20261224_moderation.sql.
-- Without this the photo stays reachable for anyone who has its link.
-- ==============================================================================
DROP POLICY IF EXISTS "People delete their own post images" ON storage.objects;
CREATE POLICY "People delete their own post images" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'post_images' AND owner = (SELECT auth.uid()));
