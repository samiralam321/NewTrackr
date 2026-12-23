-- ==============================================================================
-- TRACKR: people can delete a message or photo they sent. Safe to run more than once.
-- Run in the Supabase SQL editor.
-- Until this has run the database refuses every deletion and the app says it did not work.
-- ==============================================================================

-- Only the sender, and only their own messages. It is gone for both people in the chat.
DROP POLICY IF EXISTS "People delete messages they sent" ON public.messages;
CREATE POLICY "People delete messages they sent" ON public.messages FOR DELETE TO authenticated
  USING (sender_id = (SELECT auth.uid()));
GRANT DELETE ON public.messages TO authenticated;

-- The photo file goes too (same rule as in 20261225_delete_post_photos.sql)
DROP POLICY IF EXISTS "People delete their own post images" ON storage.objects;
CREATE POLICY "People delete their own post images" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'post_images' AND owner = (SELECT auth.uid()));
