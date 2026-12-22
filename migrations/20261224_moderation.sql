-- ==============================================================================
-- TRACKR MODERATION: free, no outside service and no key. Safe to run more than once.
--
-- Run in the Supabase SQL editor AFTER the earlier files in this folder.
--   * Abusive words are refused in posts, comments, messages and profiles.
--   * Limits on posting and messaging speed, and on copy-pasted spam.
--   * A post or comment reported by 3 different people is hidden until reviewed.
--   * Reviewers can keep, remove and suspend at /moderation in the app.
--   * Mute and block follow the account to every device.
-- Every rule is enforced here, so it also holds for someone who skips the app.
-- ==============================================================================
BEGIN;

-- 1. Reviewers ---------------------------------------------------------------------
-- Links go to auth.users on purpose: links to profiles would make the API's author lookups ambiguous.
CREATE TABLE IF NOT EXISTS public.moderators (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.moderators ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.moderators FROM anon, authenticated;
-- The owner's account. To add someone else, run this line again with their username.
INSERT INTO public.moderators (user_id)
  SELECT id FROM public.profiles WHERE lower(username) = lower('samCPer') ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION public.is_moderator() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.moderators WHERE user_id = auth.uid());
$$;

-- 2. Words that are refused ----------------------------------------------------------
-- Whole words only, so "class" or "Scunthorpe" never match. Everyday swearing is allowed; abuse of people is not.
CREATE TABLE IF NOT EXISTS public.moderation_words (
  word text PRIMARY KEY CHECK (word = lower(btrim(word)) AND char_length(word) BETWEEN 2 AND 60 AND word !~ '[][\\(){}.*+?^$|]'),
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.moderation_words ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.moderation_words FROM anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.moderation_words TO authenticated;
DROP POLICY IF EXISTS "Reviewers manage words" ON public.moderation_words;
CREATE POLICY "Reviewers manage words" ON public.moderation_words FOR ALL TO authenticated
  USING ((SELECT public.is_moderator())) WITH CHECK ((SELECT public.is_moderator()));

-- Only filled the first time: a word you remove later stays removed
INSERT INTO public.moderation_words (word)
SELECT w FROM unnest(ARRAY[
  'nigger','nigga','faggot','kike','spic','wetback','tranny','raghead','paki','coon',
  'motherfucker','fuck you','fuck u','fuck off','cunt','whore','slut','cocksucker',
  'kill yourself','kill urself','kys','go kill yourself','i will kill you','i will rape you','rape you','rape her','should be raped',
  'send nudes','send me nudes','child porn','cp links','pornhub','xvideos','xnxx','xhamster','onlyfans','redtube','youporn',
  'madarchod','maderchod','madarchood','madarjaat','madharchod','behenchod','bhenchod','behanchod','bhenchodd','bahenchod','benchod','behnchod','bhnchod',
  'bhosdike','bhosdiwale','bhosadike','bhosdi','bhosda','bsdk','chutiya','chutiye','chutia','chutiyapa','chutmarike',
  'gaandu','gandu','gaand','gaand mara','gand mara','lavde','lavda','laude','lawde','randi','randwa','rand ki aulad','randi ka bachha',
  'jhaatu','jhatu','jhaat','katua','katue','teri maa ki','teri maa ka','maa chuda','maa chuda le','tere maa ki','chudai','chudwa',
  'मादरचोद','बहनचोद','भेनचोद','भोसड़ीके','भोसडीके','भोसड़ी','चूतिया','चूतिये','गांडू','गाँडू','रंडी','लौड़े','लवड़े'
]) AS w
WHERE NOT EXISTS (SELECT 1 FROM public.moderation_words)
ON CONFLICT DO NOTHING;

-- Sees through capital letters, "ch00tiya", "f.u.c.k", "cuuunt", hidden characters and formatting. Code snippets are skipped.
CREATE OR REPLACE FUNCTION public.has_blocked_words(txt text) RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  t text := lower(COALESCE(txt, ''));
  plain text;
  latin text;
  other text;
BEGIN
  IF t = '' THEN RETURN false; END IF;
  t := regexp_replace(t, '```.*?```', ' ', 'g');
  t := regexp_replace(t, '</?(br|div|p|li|ul|ol)[^>]*>', ' ', 'g');
  t := regexp_replace(t, '</?[a-z][^>]*>', '', 'g');
  t := regexp_replace(t, '&[a-z]+;|&#[0-9]+;', ' ', 'g');
  t := regexp_replace(t, '[\u200B-\u200F\u2060\uFEFF\u00AD]', '', 'g');
  t := replace(t, '_', ' ');
  plain := regexp_replace(t, '[0-9]', '', 'g');                      -- name123
  t := regexp_replace(t, '([a-z0-9])@(?=[a-z0-9])', '\1a', 'g');
  t := regexp_replace(t, '([a-z])!(?=[a-z])', '\1i', 'g');
  t := translate(t, '013457$', 'oieasts');
  t := t || ' ' || regexp_replace(t, '(?<=\m[a-z])[ .*-]+(?=[a-z]\M)', '', 'g') || ' ' || plain;

  SELECT string_agg(regexp_replace(regexp_replace(translate(word, '013457', 'oieast'), '([a-z])', '\1+', 'g'), '\s+', '\\s+', 'g'), '|') INTO latin
    FROM public.moderation_words WHERE word ~ '^[a-z0-9 ]+$';
  SELECT string_agg(word, '|') INTO other
    FROM public.moderation_words WHERE word !~ '^[a-z0-9 ]+$';
  RETURN (latin IS NOT NULL AND t ~ ('\m(' || latin || ')s?\M'))
      OR (other IS NOT NULL AND t ~ ('(^|[^\u0900-\u097F])(' || other || ')([^\u0900-\u097F]|$)'));
END;
$$;

-- 3. Suspensions -----------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.suspensions (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  until timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.suspensions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.suspensions FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.check_can_write(uid uuid, txt text) RETURNS void
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.suspensions WHERE user_id = uid AND until > now()) THEN RAISE EXCEPTION 'account_suspended'; END IF;
  IF public.has_blocked_words(txt) THEN RAISE EXCEPTION 'blocked_words'; END IF;
END;
$$;

-- 4. Hidden posts and comments -----------------------------------------------------------
-- hidden_at: out of sight for everyone but the author and reviewers. reviewed_at: a reviewer has decided.
ALTER TABLE public.posts ADD COLUMN IF NOT EXISTS hidden_at timestamptz;
ALTER TABLE public.posts ADD COLUMN IF NOT EXISTS reviewed_at timestamptz;
ALTER TABLE public.comments ADD COLUMN IF NOT EXISTS hidden_at timestamptz;
ALTER TABLE public.comments ADD COLUMN IF NOT EXISTS reviewed_at timestamptz;

-- Restrictive: applies on top of whatever other read rules exist
DROP POLICY IF EXISTS "Hidden posts stay hidden" ON public.posts;
CREATE POLICY "Hidden posts stay hidden" ON public.posts AS RESTRICTIVE FOR SELECT
  USING (hidden_at IS NULL OR user_id = (SELECT auth.uid()) OR (SELECT public.is_moderator()));
DROP POLICY IF EXISTS "Hidden comments stay hidden" ON public.comments;
CREATE POLICY "Hidden comments stay hidden" ON public.comments AS RESTRICTIVE FOR SELECT
  USING (hidden_at IS NULL OR user_id = (SELECT auth.uid()) OR (SELECT public.is_moderator()));

-- 5. Checks before saving -------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_posts_user_created ON public.posts (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_messages_sender_created ON public.messages (sender_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.guard_post() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
  repost boolean := EXISTS (SELECT 1 FROM unnest(COALESCE(NEW.tags, '{}'::text[])) t WHERE t LIKE 'repost:%');
BEGIN
  -- Changes made by the database itself (hiding, counters) or by the server
  IF current_user NOT IN ('anon', 'authenticated') THEN RETURN NEW; END IF;

  IF TG_OP = 'UPDATE' THEN
    NEW.hidden_at := OLD.hidden_at;
    NEW.reviewed_at := OLD.reviewed_at;
    NEW.created_at := OLD.created_at;
    NEW.user_id := OLD.user_id;
    IF NEW.content IS DISTINCT FROM OLD.content OR NEW.tags IS DISTINCT FROM OLD.tags THEN
      PERFORM public.check_can_write(NEW.user_id, NEW.content || ' ' || array_to_string(NEW.tags, ' '));
    END IF;
    RETURN NEW;
  END IF;

  NEW.hidden_at := NULL;
  NEW.reviewed_at := NULL;
  NEW.created_at := now();
  PERFORM public.check_can_write(NEW.user_id, NEW.content || ' ' || COALESCE(array_to_string(NEW.tags, ' '), ''));
  -- One at a time per person, so quick requests cannot slip under the limits together
  PERFORM pg_advisory_xact_lock(hashtextextended('trackr_post:' || NEW.user_id::text, 0));
  IF (SELECT count(*) FROM public.posts WHERE user_id = NEW.user_id AND created_at > now() - interval '1 minute') >= (CASE WHEN repost THEN 30 ELSE 6 END)
     OR (SELECT count(*) FROM public.posts WHERE user_id = NEW.user_id AND created_at > now() - interval '1 day') >= 200 THEN
    RAISE EXCEPTION 'post_rate_limit';
  END IF;
  IF NOT repost AND NEW.image_url IS NULL AND char_length(NEW.content) >= 15 AND EXISTS (
       SELECT 1 FROM public.posts WHERE user_id = NEW.user_id AND content = NEW.content AND image_url IS NULL
          AND tags IS NOT DISTINCT FROM NEW.tags AND created_at > now() - interval '10 minutes') THEN
    RAISE EXCEPTION 'post_duplicate';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS guard_post ON public.posts;
CREATE TRIGGER guard_post BEFORE INSERT OR UPDATE ON public.posts FOR EACH ROW EXECUTE FUNCTION public.guard_post();

-- Mute and block ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.user_hides (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  hidden_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('muted', 'blocked')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, hidden_id),
  CHECK (user_id <> hidden_id)
);
CREATE INDEX IF NOT EXISTS idx_user_hides_hidden ON public.user_hides (hidden_id);
ALTER TABLE public.user_hides ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.user_hides FROM anon, authenticated;
GRANT SELECT, DELETE, INSERT (user_id, hidden_id, kind), UPDATE (user_id, hidden_id, kind) ON public.user_hides TO authenticated;
DROP POLICY IF EXISTS "People manage their own mutes and blocks" ON public.user_hides;
CREATE POLICY "People manage their own mutes and blocks" ON public.user_hides FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()));

CREATE OR REPLACE FUNCTION public.block_between(a uuid, b uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_hides WHERE kind = 'blocked' AND ((user_id = a AND hidden_id = b) OR (user_id = b AND hidden_id = a)));
$$;

-- Blocking ends following in both directions
CREATE OR REPLACE FUNCTION public.on_block() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.kind = 'blocked' THEN
    DELETE FROM public.follows WHERE (follower_id = NEW.user_id AND following_id = NEW.hidden_id) OR (follower_id = NEW.hidden_id AND following_id = NEW.user_id);
  END IF;
  RETURN NULL;
END;
$$;
DROP TRIGGER IF EXISTS on_block ON public.user_hides;
CREATE TRIGGER on_block AFTER INSERT OR UPDATE ON public.user_hides FOR EACH ROW EXECUTE FUNCTION public.on_block();

CREATE OR REPLACE FUNCTION public.guard_follow() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF public.block_between(NEW.follower_id, NEW.following_id) THEN RAISE EXCEPTION 'blocked_user'; END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS guard_follow ON public.follows;
CREATE TRIGGER guard_follow BEFORE INSERT ON public.follows FOR EACH ROW EXECUTE FUNCTION public.guard_follow();

CREATE OR REPLACE FUNCTION public.guard_comment() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public.check_can_write(NEW.user_id, NEW.content);
  IF TG_OP = 'INSERT' AND (
       public.block_between(NEW.user_id, (SELECT user_id FROM public.posts WHERE id = NEW.post_id))
       OR (NEW.parent_id IS NOT NULL AND public.block_between(NEW.user_id, (SELECT user_id FROM public.comments WHERE id = NEW.parent_id)))) THEN
    RAISE EXCEPTION 'blocked_user';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS guard_comment ON public.comments;
CREATE TRIGGER guard_comment BEFORE INSERT OR UPDATE OF content ON public.comments FOR EACH ROW EXECUTE FUNCTION public.guard_comment();

CREATE OR REPLACE FUNCTION public.guard_message() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  NEW.created_at := now();
  PERFORM public.check_can_write(NEW.sender_id, NEW.content);
  IF public.block_between(NEW.sender_id, NEW.receiver_id) THEN RAISE EXCEPTION 'blocked_user'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('trackr_message:' || NEW.sender_id::text, 0));
  IF (SELECT count(*) FROM public.messages WHERE sender_id = NEW.sender_id AND created_at > now() - interval '1 minute') >= 40 THEN
    RAISE EXCEPTION 'message_rate_limit';
  END IF;
  -- The same long text to many people
  IF char_length(NEW.content) >= 25 AND (
       SELECT count(DISTINCT receiver_id) FROM public.messages
        WHERE sender_id = NEW.sender_id AND receiver_id <> NEW.receiver_id AND content = NEW.content AND created_at > now() - interval '1 hour') >= 5 THEN
    RAISE EXCEPTION 'message_spam';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS guard_message ON public.messages;
CREATE TRIGGER guard_message BEFORE INSERT ON public.messages FOR EACH ROW EXECUTE FUNCTION public.guard_message();

-- Names and bios. A bad name at sign-up becomes "Student" instead of breaking the sign-up.
CREATE OR REPLACE FUNCTION public.guard_profile() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  n jsonb := to_jsonb(NEW);
  o jsonb := CASE WHEN TG_OP = 'UPDATE' THEN to_jsonb(OLD) ELSE '{}'::jsonb END;
  col text;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF public.has_blocked_words(NEW.full_name) THEN NEW.full_name := 'Student'; END IF;
    RETURN NEW;
  END IF;
  FOREACH col IN ARRAY ARRAY['full_name', 'username', 'bio', 'college', 'website'] LOOP
    IF n ->> col IS DISTINCT FROM o ->> col AND public.has_blocked_words(n ->> col) THEN RAISE EXCEPTION 'blocked_words'; END IF;
  END LOOP;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS guard_profile ON public.profiles;
CREATE TRIGGER guard_profile BEFORE INSERT OR UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.guard_profile();

-- 6. Reports ---------------------------------------------------------------------------------
ALTER TABLE public.notifications DROP CONSTRAINT IF EXISTS notifications_type_check;
ALTER TABLE public.notifications ADD CONSTRAINT notifications_type_check
  CHECK (type IN ('like', 'comment', 'reply', 'follow', 'mention', 'badge', 'repost', 'quote', 'report')) NOT VALID;

-- Nothing from people you muted or blocked. Review notices only come from the database.
CREATE OR REPLACE FUNCTION public.guard_notification() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.user_hides WHERE user_id = NEW.user_id AND hidden_id = NEW.actor_id)
     OR public.block_between(NEW.user_id, NEW.actor_id) THEN RETURN NULL; END IF;
  IF NEW.type = 'report' AND NOT EXISTS (SELECT 1 FROM public.moderators WHERE user_id = NEW.user_id) THEN RETURN NULL; END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS guard_notification ON public.notifications;
CREATE TRIGGER guard_notification BEFORE INSERT ON public.notifications FOR EACH ROW EXECUTE FUNCTION public.guard_notification();

CREATE INDEX IF NOT EXISTS idx_reports_open ON public.reports (created_at DESC) WHERE status = 'open';

-- The database fills in who and what was reported; the app cannot make it up
CREATE OR REPLACE FUNCTION public.fill_comment_report() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  NEW.status := 'open';
  NEW.created_at := now();
  NEW.comment_text := NULL;
  IF NEW.comment_id IS NOT NULL THEN
    NEW.post_id := NULL;
    SELECT content, user_id INTO NEW.comment_text, NEW.reported_user_id FROM public.comments WHERE id = NEW.comment_id;
  ELSIF NEW.post_id IS NOT NULL THEN
    SELECT user_id INTO NEW.reported_user_id FROM public.posts WHERE id = NEW.post_id;
  END IF;
  IF (SELECT count(*) FROM public.reports WHERE reporter_id = NEW.reporter_id AND created_at > now() - interval '1 day') >= 30 THEN
    RAISE EXCEPTION 'report_rate_limit';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.on_report() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  people integer;
BEGIN
  -- Different people, not the author, with accounts older than a day (so nobody can hide a post with new accounts)
  SELECT count(DISTINCT r.reporter_id) INTO people
    FROM public.reports r JOIN auth.users u ON u.id = r.reporter_id
   WHERE r.reporter_id IS DISTINCT FROM r.reported_user_id AND u.created_at < now() - interval '1 day'
     AND (r.post_id = NEW.post_id OR r.comment_id = NEW.comment_id);
  IF people >= 3 THEN
    -- Not again after a reviewer decided to keep it
    UPDATE public.posts SET hidden_at = now() WHERE id = NEW.post_id AND hidden_at IS NULL AND reviewed_at IS NULL;
    UPDATE public.comments SET hidden_at = now() WHERE id = NEW.comment_id AND hidden_at IS NULL AND reviewed_at IS NULL;
  END IF;
  -- Tell the reviewers, one unread notice at a time
  INSERT INTO public.notifications (user_id, actor_id, type, is_read)
    SELECT m.user_id, m.user_id, 'report', false FROM public.moderators m
     WHERE NOT EXISTS (SELECT 1 FROM public.notifications n WHERE n.user_id = m.user_id AND n.type = 'report' AND n.is_read = false);
  RETURN NULL;
END;
$$;
DROP TRIGGER IF EXISTS on_report_added ON public.reports;
CREATE TRIGGER on_report_added AFTER INSERT ON public.reports FOR EACH ROW EXECUTE FUNCTION public.on_report();

-- 7. The review page ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.moderation_queue() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_moderator() THEN RAISE EXCEPTION 'not_a_moderator' USING ERRCODE = '42501'; END IF;
  RETURN COALESCE((
    SELECT jsonb_agg(to_jsonb(q) ORDER BY q.open DESC, q.last_at DESC) FROM (
      SELECT i.kind, i.id, i.post_id, i.content, i.image_url, i.created_at, i.hidden_at IS NOT NULL AS hidden,
             COALESCE(r.open, 0) AS open, COALESCE(r.reasons, '[]'::jsonb) AS reasons, COALESCE(r.last_at, i.hidden_at) AS last_at,
             jsonb_build_object('id', p.id, 'full_name', p.full_name, 'username', p.username, 'avatar_url', p.avatar_url) AS author,
             (SELECT until FROM public.suspensions s WHERE s.user_id = i.user_id AND s.until > now()) AS suspended_until
        FROM (
          SELECT 'post' AS kind, id, id AS post_id, user_id, content, image_url, created_at, hidden_at FROM public.posts
          UNION ALL
          SELECT 'comment', id, post_id, user_id, content, NULL, created_at, hidden_at FROM public.comments
        ) i
        JOIN public.profiles p ON p.id = i.user_id
        LEFT JOIN LATERAL (
          SELECT count(*) FILTER (WHERE status = 'open') AS open, max(x.created_at) AS last_at, jsonb_agg(DISTINCT x.reason) AS reasons
            FROM public.reports x WHERE (i.kind = 'post' AND x.post_id = i.id) OR (i.kind = 'comment' AND x.comment_id = i.id)
        ) r ON true
       WHERE i.hidden_at IS NOT NULL
          OR i.id IN (SELECT COALESCE(comment_id, post_id) FROM public.reports WHERE status = 'open')
       ORDER BY (COALESCE(r.open, 0) > 0) DESC, COALESCE(r.last_at, i.hidden_at) DESC LIMIT 100
    ) q), '[]'::jsonb);
END;
$$;

CREATE OR REPLACE FUNCTION public.moderation_decide(p_kind text, p_id uuid, p_keep boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_moderator() THEN RAISE EXCEPTION 'not_a_moderator' USING ERRCODE = '42501'; END IF;
  IF p_kind = 'post' THEN
    UPDATE public.posts SET hidden_at = CASE WHEN p_keep THEN NULL ELSE COALESCE(hidden_at, now()) END, reviewed_at = now() WHERE id = p_id;
    UPDATE public.reports SET status = CASE WHEN p_keep THEN 'dismissed' ELSE 'reviewed' END WHERE post_id = p_id AND status = 'open';
  ELSIF p_kind = 'comment' THEN
    UPDATE public.comments SET hidden_at = CASE WHEN p_keep THEN NULL ELSE COALESCE(hidden_at, now()) END, reviewed_at = now() WHERE id = p_id;
    UPDATE public.reports SET status = CASE WHEN p_keep THEN 'dismissed' ELSE 'reviewed' END WHERE comment_id = p_id AND status = 'open';
  ELSE
    RAISE EXCEPTION 'unknown_kind';
  END IF;
END;
$$;

-- 0 days ends a suspension
CREATE OR REPLACE FUNCTION public.moderation_suspend(p_user uuid, p_days integer) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_moderator() THEN RAISE EXCEPTION 'not_a_moderator' USING ERRCODE = '42501'; END IF;
  IF EXISTS (SELECT 1 FROM public.moderators WHERE user_id = p_user) THEN RAISE EXCEPTION 'is_a_moderator'; END IF;
  IF p_days <= 0 THEN
    DELETE FROM public.suspensions WHERE user_id = p_user;
  ELSE
    INSERT INTO public.suspensions (user_id, until) VALUES (p_user, now() + make_interval(days => LEAST(p_days, 3650)))
    ON CONFLICT (user_id) DO UPDATE SET until = EXCLUDED.until, created_at = now();
  END IF;
END;
$$;

-- 8. Uploads: pictures only, 10 MB at most -------------------------------------------------------
UPDATE storage.buckets SET file_size_limit = 10485760,
       allowed_mime_types = ARRAY['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif']
 WHERE id IN ('post_images', 'avatars');

-- 9. Internal functions are not part of the public API ---------------------------------------------
REVOKE ALL ON FUNCTION public.has_blocked_words(text), public.block_between(uuid, uuid), public.on_block(), public.guard_follow(),
  public.guard_comment(), public.guard_message(), public.guard_profile(), public.guard_notification(), public.on_report(),
  public.fill_comment_report() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.check_can_write(uuid, text), public.moderation_queue(), public.moderation_decide(text, uuid, boolean),
  public.moderation_suspend(uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.check_can_write(uuid, text), public.moderation_queue(), public.moderation_decide(text, uuid, boolean),
  public.moderation_suspend(uuid, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_moderator() TO anon, authenticated;

COMMIT;
NOTIFY pgrst, 'reload schema';
