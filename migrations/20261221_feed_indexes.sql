-- Indexes for the queries the feed, profiles and comment threads run on every page load.
-- Safe to run more than once. Without them each query scans whole tables, which is fine with
-- a few hundred posts and becomes the bottleneck with thousands of people online.

-- Home timeline: newest posts first
CREATE INDEX IF NOT EXISTS idx_posts_created_at ON public.posts (created_at DESC);
-- Profile timeline: one person's posts, newest first
CREATE INDEX IF NOT EXISTS idx_posts_user_created ON public.posts (user_id, created_at DESC);

-- Comment counts and threads under a post
CREATE INDEX IF NOT EXISTS idx_comments_post_created ON public.comments (post_id, created_at);
-- "Replies" tab on a profile
CREATE INDEX IF NOT EXISTS idx_comments_user_created ON public.comments (user_id, created_at DESC);

-- Like counts under a post / "Likes" tab on a profile
CREATE INDEX IF NOT EXISTS idx_likes_user_created ON public.likes (user_id, created_at DESC);

-- Bookmark counts under a post / Saved page
CREATE INDEX IF NOT EXISTS idx_bookmarks_post ON public.bookmarks (post_id);
CREATE INDEX IF NOT EXISTS idx_bookmarks_user_created ON public.bookmarks (user_id, created_at DESC);

-- College tab
CREATE INDEX IF NOT EXISTS idx_profiles_college ON public.profiles (college);

ANALYZE public.posts, public.comments, public.likes, public.bookmarks, public.follows, public.profiles;
