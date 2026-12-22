-- ==============================================================================
-- TRACKR COMMENTS: replies, likes, editing, post-owner moderation, reports,
-- reply notifications and spam limits. Safe to run more than once.
--
-- Run in the Supabase SQL editor AFTER the earlier files in this folder.
-- Every rule here is enforced by the database, so it also holds for someone who
-- skips the app and calls the API directly. Existing comments are kept as they are.
-- ==============================================================================
BEGIN;

-- 1. Replies, edits and counters ------------------------------------------------
-- parent_id: the comment being answered. root_id: the top comment of the conversation.
ALTER TABLE public.comments ADD COLUMN IF NOT EXISTS parent_id uuid REFERENCES public.comments(id) ON DELETE CASCADE;
ALTER TABLE public.comments ADD COLUMN IF NOT EXISTS root_id uuid REFERENCES public.comments(id) ON DELETE CASCADE;
ALTER TABLE public.comments ADD COLUMN IF NOT EXISTS edited_at timestamptz;
ALTER TABLE public.comments ADD COLUMN IF NOT EXISTS likes_count integer NOT NULL DEFAULT 0;
ALTER TABLE public.comments ADD COLUMN IF NOT EXISTS replies_count integer NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_comments_top ON public.comments (post_id, created_at DESC) WHERE parent_id IS NULL;
CREATE INDEX IF NOT EXISTS idx_comments_root ON public.comments (root_id, created_at) WHERE root_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_comments_parent ON public.comments (parent_id) WHERE parent_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_comments_post_created ON public.comments (post_id, created_at);
CREATE INDEX IF NOT EXISTS idx_comments_user_created ON public.comments (user_id, created_at DESC);

-- 2. Comment likes ----------------------------------------------------------------
-- user_id points at auth.users on purpose: a link to profiles would make the API's
-- "comments with their author" lookup ambiguous.
CREATE TABLE IF NOT EXISTS public.comment_likes (
  comment_id uuid NOT NULL REFERENCES public.comments(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (comment_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_comment_likes_user ON public.comment_likes (user_id);
ALTER TABLE public.comment_likes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Comment likes are viewable by everyone" ON public.comment_likes;
CREATE POLICY "Comment likes are viewable by everyone" ON public.comment_likes FOR SELECT USING (true);
DROP POLICY IF EXISTS "Users like comments as themselves" ON public.comment_likes;
CREATE POLICY "Users like comments as themselves" ON public.comment_likes FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "Users remove their own comment likes" ON public.comment_likes;
CREATE POLICY "Users remove their own comment likes" ON public.comment_likes FOR DELETE TO authenticated USING (auth.uid() = user_id);
REVOKE ALL ON public.comment_likes FROM anon, authenticated;
GRANT SELECT ON public.comment_likes TO anon, authenticated;
GRANT INSERT (comment_id, user_id), DELETE ON public.comment_likes TO authenticated;
GRANT ALL ON public.comment_likes TO service_role;

-- 3. Who may do what --------------------------------------------------------------
ALTER TABLE public.comments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users can insert their own comments." ON public.comments;
CREATE POLICY "Users can insert their own comments." ON public.comments FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "Users can edit own comments." ON public.comments;
CREATE POLICY "Users can edit own comments." ON public.comments FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "Users can delete own comments." ON public.comments;
CREATE POLICY "Users can delete own comments." ON public.comments FOR DELETE TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "Post owners can delete comments on their posts." ON public.comments;
CREATE POLICY "Post owners can delete comments on their posts." ON public.comments FOR DELETE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.posts p WHERE p.id = post_id AND p.user_id = auth.uid()));

-- Only the text can ever be edited. Dates, counters, the post and the thread are set by the database.
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.comments FROM anon, authenticated;
GRANT INSERT (id, post_id, user_id, parent_id, content), UPDATE (content), DELETE ON public.comments TO authenticated;

-- 4. Checks before a comment is saved ----------------------------------------------
CREATE OR REPLACE FUNCTION public.check_comment_text(txt text) RETURNS void
LANGUAGE plpgsql IMMUTABLE SET search_path = public AS $$
BEGIN
  IF txt IS NULL OR char_length(txt) < 1 THEN RAISE EXCEPTION 'comment_empty'; END IF;
  IF char_length(txt) > 2000 THEN RAISE EXCEPTION 'comment_too_long'; END IF;
  IF (SELECT count(*) FROM regexp_matches(txt, '(https?://|www\.)', 'gi')) > 3 THEN RAISE EXCEPTION 'comment_links'; END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.handle_comment_insert() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  parent public.comments%ROWTYPE;
BEGIN
  NEW.content := btrim(NEW.content, E' \t\r\n');
  PERFORM public.check_comment_text(NEW.content);
  NEW.created_at := now();
  NEW.edited_at := NULL;
  NEW.likes_count := 0;
  NEW.replies_count := 0;
  NEW.root_id := NULL;

  IF NEW.parent_id IS NOT NULL THEN
    SELECT * INTO parent FROM public.comments WHERE id = NEW.parent_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'comment_parent_missing'; END IF;
    IF parent.post_id <> NEW.post_id THEN RAISE EXCEPTION 'comment_parent_mismatch'; END IF;
    NEW.root_id := COALESCE(parent.root_id, parent.id);
  END IF;

  -- One at a time per person, so two quick requests cannot both slip under the limits
  PERFORM pg_advisory_xact_lock(hashtextextended('trackr_comment:' || NEW.user_id::text, 0));

  -- The same comment sent again after a lost connection: let the primary key refuse it, it is already saved
  IF EXISTS (SELECT 1 FROM public.comments WHERE id = NEW.id) THEN RETURN NEW; END IF;

  IF (SELECT count(*) FROM public.comments WHERE user_id = NEW.user_id AND created_at > now() - interval '1 minute') >= 10
     OR (SELECT count(*) FROM public.comments WHERE user_id = NEW.user_id AND created_at > now() - interval '1 day') >= 400 THEN
    RAISE EXCEPTION 'comment_rate_limit';
  END IF;

  -- The same text again in the same place, or pasted under many posts
  IF EXISTS (
       SELECT 1 FROM public.comments
        WHERE user_id = NEW.user_id AND post_id = NEW.post_id AND parent_id IS NOT DISTINCT FROM NEW.parent_id
          AND lower(content) = lower(NEW.content) AND created_at > now() - interval '10 minutes')
     OR (char_length(NEW.content) >= 25 AND (
       SELECT count(*) FROM public.comments
        WHERE user_id = NEW.user_id AND lower(content) = lower(NEW.content) AND created_at > now() - interval '1 hour') >= 3) THEN
    RAISE EXCEPTION 'comment_duplicate';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS on_comment_insert_check ON public.comments;
CREATE TRIGGER on_comment_insert_check BEFORE INSERT ON public.comments
  FOR EACH ROW EXECUTE FUNCTION public.handle_comment_insert();

CREATE OR REPLACE FUNCTION public.handle_comment_edit() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  NEW.content := btrim(NEW.content, E' \t\r\n');
  IF NEW.content IS DISTINCT FROM OLD.content THEN
    PERFORM public.check_comment_text(NEW.content);
    NEW.edited_at := now();
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS on_comment_edit ON public.comments;
CREATE TRIGGER on_comment_edit BEFORE UPDATE OF content ON public.comments
  FOR EACH ROW EXECUTE FUNCTION public.handle_comment_edit();

-- 5. Counters -----------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.count_comment_replies() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE public.comments SET replies_count = replies_count + 1 WHERE id = NEW.root_id;
  ELSE
    UPDATE public.comments SET replies_count = GREATEST(0, replies_count - 1) WHERE id = OLD.root_id;
  END IF;
  RETURN NULL;
END;
$$;
DROP TRIGGER IF EXISTS on_comment_reply_added ON public.comments;
CREATE TRIGGER on_comment_reply_added AFTER INSERT ON public.comments
  FOR EACH ROW WHEN (NEW.root_id IS NOT NULL) EXECUTE FUNCTION public.count_comment_replies();
DROP TRIGGER IF EXISTS on_comment_reply_removed ON public.comments;
CREATE TRIGGER on_comment_reply_removed AFTER DELETE ON public.comments
  FOR EACH ROW WHEN (OLD.root_id IS NOT NULL) EXECUTE FUNCTION public.count_comment_replies();

CREATE OR REPLACE FUNCTION public.count_comment_likes() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE public.comments SET likes_count = likes_count + 1 WHERE id = NEW.comment_id;
  ELSE
    UPDATE public.comments SET likes_count = GREATEST(0, likes_count - 1) WHERE id = OLD.comment_id;
  END IF;
  RETURN NULL;
END;
$$;
DROP TRIGGER IF EXISTS on_comment_like_change ON public.comment_likes;
CREATE TRIGGER on_comment_like_change AFTER INSERT OR DELETE ON public.comment_likes
  FOR EACH ROW EXECUTE FUNCTION public.count_comment_likes();

-- 6. Notifications ------------------------------------------------------------------
-- Deleting a comment also removes the notifications about it.
ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS comment_id uuid REFERENCES public.comments(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_notifications_comment ON public.notifications (comment_id) WHERE comment_id IS NOT NULL;
ALTER TABLE public.notifications DROP CONSTRAINT IF EXISTS notifications_type_check;
ALTER TABLE public.notifications ADD CONSTRAINT notifications_type_check
  CHECK (type IN ('like', 'comment', 'reply', 'follow', 'mention', 'badge', 'repost', 'quote')) NOT VALID;

CREATE OR REPLACE FUNCTION public.handle_new_comment() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  post_owner uuid;
  answered uuid;
BEGIN
  SELECT user_id INTO post_owner FROM public.posts WHERE id = NEW.post_id;
  IF NEW.parent_id IS NOT NULL THEN
    SELECT user_id INTO answered FROM public.comments WHERE id = NEW.parent_id;
    IF answered IS NOT NULL AND answered <> NEW.user_id THEN
      INSERT INTO public.notifications (user_id, actor_id, type, post_id, comment_id)
      VALUES (answered, NEW.user_id, 'reply', NEW.post_id, NEW.id);
    END IF;
  END IF;
  -- One notification per person: the owner of the post is not told twice about a reply to them
  IF post_owner IS NOT NULL AND post_owner <> NEW.user_id AND post_owner IS DISTINCT FROM answered THEN
    INSERT INTO public.notifications (user_id, actor_id, type, post_id, comment_id)
    VALUES (post_owner, NEW.user_id, 'comment', NEW.post_id, NEW.id);
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS on_comment_created ON public.comments;
CREATE TRIGGER on_comment_created AFTER INSERT ON public.comments
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_comment();

-- 7. Reports --------------------------------------------------------------------------
-- The text is copied by the database, so a report stays useful after the comment is edited or deleted.
CREATE TABLE IF NOT EXISTS public.reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  post_id uuid REFERENCES public.posts(id) ON DELETE CASCADE,
  reported_user_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE,
  reason text NOT NULL CHECK (char_length(reason) BETWEEN 3 AND 1000),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reviewed', 'dismissed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (reporter_id, post_id)
);
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users can file reports" ON public.reports;
CREATE POLICY "Users can file reports" ON public.reports FOR INSERT WITH CHECK (auth.uid() = reporter_id);
DROP POLICY IF EXISTS "Users can see their own reports" ON public.reports;
CREATE POLICY "Users can see their own reports" ON public.reports FOR SELECT USING (auth.uid() = reporter_id);
ALTER TABLE public.reports ADD COLUMN IF NOT EXISTS comment_id uuid REFERENCES public.comments(id) ON DELETE SET NULL;
ALTER TABLE public.reports ADD COLUMN IF NOT EXISTS comment_text text;
CREATE UNIQUE INDEX IF NOT EXISTS uniq_reports_comment ON public.reports (reporter_id, comment_id) WHERE comment_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.fill_comment_report() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  NEW.comment_text := NULL;
  IF NEW.comment_id IS NOT NULL THEN
    SELECT content, user_id INTO NEW.comment_text, NEW.reported_user_id FROM public.comments WHERE id = NEW.comment_id;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS on_report_filed ON public.reports;
CREATE TRIGGER on_report_filed BEFORE INSERT ON public.reports
  FOR EACH ROW EXECUTE FUNCTION public.fill_comment_report();

-- 8. Internal functions are not part of the public API -----------------------------------
REVOKE ALL ON FUNCTION public.handle_comment_insert() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.count_comment_replies() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.count_comment_likes() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.handle_new_comment() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.fill_comment_report() FROM PUBLIC, anon, authenticated;

COMMIT;
NOTIFY pgrst, 'reload schema';
