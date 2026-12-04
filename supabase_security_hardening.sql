-- ============================================================================
-- TRACKR SECURITY HARDENING MIGRATION (Idempotent)
-- Run this in Supabase SQL Editor to apply hardened Storage & Notifications RLS
-- onto an existing database.
-- ============================================================================

-- 1. Harden Notifications INSERT Policy (prevent actor_id spoofing)
DROP POLICY IF EXISTS "System can insert notifications" ON public.notifications;
DROP POLICY IF EXISTS "Users can insert notifications as actor" ON public.notifications;
CREATE POLICY "Users can insert notifications as actor"
  ON public.notifications FOR INSERT
  WITH CHECK ( auth.uid() = actor_id );

-- 2. Harden Storage Bucket Policies (require auth on upload, owner on update/delete)
DROP POLICY IF EXISTS "Anyone can upload an avatar." ON storage.objects;
DROP POLICY IF EXISTS "Anyone can update their avatar." ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can upload an avatar." ON storage.objects;
DROP POLICY IF EXISTS "Users can update their own avatar." ON storage.objects;

CREATE POLICY "Authenticated users can upload an avatar."
  ON storage.objects FOR INSERT
  WITH CHECK ( bucket_id = 'avatars' AND auth.role() = 'authenticated' );

CREATE POLICY "Users can update their own avatar."
  ON storage.objects FOR UPDATE
  USING ( bucket_id = 'avatars' AND auth.uid() = owner );

DROP POLICY IF EXISTS "Anyone can upload post images." ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can upload post images." ON storage.objects;

CREATE POLICY "Authenticated users can upload post images."
  ON storage.objects FOR INSERT
  WITH CHECK ( bucket_id = 'post_images' AND auth.role() = 'authenticated' );

DROP POLICY IF EXISTS "Anyone can upload a resume." ON storage.objects;
DROP POLICY IF EXISTS "Anyone can update their resume." ON storage.objects;
DROP POLICY IF EXISTS "Anyone can delete their resume." ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can upload a resume." ON storage.objects;
DROP POLICY IF EXISTS "Users can update their own resume." ON storage.objects;
DROP POLICY IF EXISTS "Users can delete their own resume." ON storage.objects;

CREATE POLICY "Authenticated users can upload a resume."
  ON storage.objects FOR INSERT
  WITH CHECK ( bucket_id = 'resumes' AND auth.role() = 'authenticated' );

CREATE POLICY "Users can update their own resume."
  ON storage.objects FOR UPDATE
  USING ( bucket_id = 'resumes' AND auth.uid() = owner );

CREATE POLICY "Users can delete their own resume."
  ON storage.objects FOR DELETE
  USING ( bucket_id = 'resumes' AND auth.uid() = owner );
