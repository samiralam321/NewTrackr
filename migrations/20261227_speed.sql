-- ==============================================================================
-- TRACKR SPEED. Safe to run more than once. Changes no data and no rules.
--
-- An index lets the database jump straight to the rows it needs instead of reading the whole table. The app works
-- without this file; with many students and messages it stays fast because of it.
-- ==============================================================================

-- The number on the Messages icon: asked by every open app, and until now it read the whole messages table
CREATE INDEX IF NOT EXISTS idx_messages_unread ON public.messages (receiver_id, created_at DESC) WHERE is_read = false;
-- The list of chats and an open chat
CREATE INDEX IF NOT EXISTS idx_messages_receiver_created ON public.messages (receiver_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_messages_sender_created ON public.messages (sender_id, created_at DESC);

-- The day's leaderboard, already in order
CREATE INDEX IF NOT EXISTS idx_attempts_day_score ON public.attempts (challenge_date, score DESC, time_taken);

-- Home, profiles, likes, comments and Saved (the same as in 20261221_feed_indexes.sql, in case that was skipped)
CREATE INDEX IF NOT EXISTS idx_posts_created_at ON public.posts (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_posts_user_created ON public.posts (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_posts_tags ON public.posts USING gin (tags);
CREATE INDEX IF NOT EXISTS idx_comments_post_created ON public.comments (post_id, created_at);
CREATE INDEX IF NOT EXISTS idx_comments_user_created ON public.comments (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_likes_post_created ON public.likes (post_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_likes_user_created ON public.likes (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_bookmarks_user_created ON public.bookmarks (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_profiles_college ON public.profiles (college);

ANALYZE public.messages, public.attempts, public.posts, public.comments, public.likes, public.bookmarks, public.profiles;
