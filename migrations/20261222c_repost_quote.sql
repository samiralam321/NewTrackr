-- Reposts and quotes: notifications and speed. Safe to run more than once.
-- The app works without this file; it adds "reposted your post" / "quoted your post" notifications
-- (the database may currently refuse those two types) and keeps counts fast as Trackr grows.

ALTER TABLE public.notifications DROP CONSTRAINT IF EXISTS notifications_type_check;
ALTER TABLE public.notifications ADD CONSTRAINT notifications_type_check
  CHECK (type IN ('like', 'comment', 'follow', 'mention', 'badge', 'repost', 'quote')) NOT VALID;

-- Counting reposts and quotes looks posts up by tag
CREATE INDEX IF NOT EXISTS idx_posts_tags ON public.posts USING gin (tags);
