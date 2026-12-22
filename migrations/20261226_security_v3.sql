-- ==============================================================================
-- TRACKR SECURITY v3. Safe to run more than once.
--
-- Run in the Supabase SQL editor AFTER 20261224_moderation.sql.
-- (It includes 20261225_delete_post_photos.sql, so that file can be skipped.)
--
-- Fixes found in the December 2026 check:
--   1. Anyone, signed in or not, could list every uploaded file: resumes, chat photos, photos of deleted posts.
--   2. Resumes had no size or type limit, and one account could fill the whole storage.
--   3. Resume links were readable without signing in.
--   4. Everyone's Daily Arena answers were readable, which gave away the day's solutions.
--   5. Posts, profiles and chats accepted a picture link to any site, which shows that site who is looking.
--   6. Anyone could send unlimited made-up notifications to anyone.
--   7. No limit on likes and follows.
-- ==============================================================================
BEGIN;

-- The address of this project's files. Change it here if you run your own copy of Trackr.
CREATE OR REPLACE FUNCTION public.is_own_file(url text, bucket text, uid uuid) RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT url ~ ('^https://bsqqdfkdycziocmgiani\.supabase\.co/storage/v1/object/public/' || bucket || '/(chat-)?' || uid::text || '-[A-Za-z0-9._-]+$');
$$;

-- Is this request made by the app directly (and not by one of the database's own triggers or by the server)?
CREATE OR REPLACE FUNCTION public.from_client() RETURNS boolean
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT pg_catalog.current_setting('role', true) IN ('anon', 'authenticated') AND pg_catalog.pg_trigger_depth() <= 1;
$$;

-- 1 and 2. Files ------------------------------------------------------------------------------------
-- Pictures still open by their link; that does not use these rules. The rules decide who may list, add and remove.
DO $$
DECLARE
  pol record;
BEGIN
  FOR pol IN SELECT policyname FROM pg_policies
              WHERE schemaname = 'storage' AND tablename = 'objects'
                AND COALESCE(qual, '') || COALESCE(with_check, '') ~ '(avatars|post_images|resumes)'
  LOOP
    EXECUTE format('DROP POLICY %I ON storage.objects', pol.policyname);
  END LOOP;
END $$;

-- Per person: 30 files an hour, 100 a day, 150 MB in all
CREATE OR REPLACE FUNCTION public.can_upload() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT auth.uid() IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM public.suspensions WHERE user_id = auth.uid() AND until > now())
     AND (SELECT count(*) FILTER (WHERE created_at > now() - interval '1 hour') < 30
             AND count(*) FILTER (WHERE created_at > now() - interval '1 day') < 100
             AND COALESCE(sum((metadata ->> 'size')::bigint), 0) < 157286400
            FROM storage.objects
           WHERE bucket_id IN ('avatars', 'post_images', 'resumes') AND (owner_id = auth.uid()::text OR owner = auth.uid()));
$$;

CREATE POLICY "Trackr: people see their own files" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id IN ('avatars', 'post_images', 'resumes') AND (owner_id = (SELECT auth.uid())::text OR owner = (SELECT auth.uid())));
CREATE POLICY "Trackr: people add files under their own id" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id IN ('avatars', 'post_images', 'resumes')
    AND name ~ ('^(chat-)?' || (SELECT auth.uid())::text || '-[A-Za-z0-9._-]{1,120}$')
    AND (SELECT public.can_upload()));
CREATE POLICY "Trackr: people replace their own files" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id IN ('avatars', 'post_images', 'resumes') AND (owner_id = (SELECT auth.uid())::text OR owner = (SELECT auth.uid())))
  WITH CHECK (bucket_id IN ('avatars', 'post_images', 'resumes') AND name ~ ('^(chat-)?' || (SELECT auth.uid())::text || '-[A-Za-z0-9._-]{1,120}$'));
CREATE POLICY "Trackr: people delete their own files" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id IN ('avatars', 'post_images', 'resumes') AND (owner_id = (SELECT auth.uid())::text OR owner = (SELECT auth.uid())));

UPDATE storage.buckets SET file_size_limit = 10485760,
       allowed_mime_types = ARRAY['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif']
 WHERE id IN ('post_images', 'avatars');
UPDATE storage.buckets SET file_size_limit = 5242880,
       allowed_mime_types = ARRAY['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document']
 WHERE id = 'resumes';

-- 3. Signed-out visitors -------------------------------------------------------------------------------
-- They can never write, and don't see resumes
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON ALL TABLES IN SCHEMA public FROM anon;
REVOKE SELECT ON public.profiles FROM anon;
DO $$
BEGIN
  EXECUTE (SELECT format('GRANT SELECT (%s) ON public.profiles TO anon', string_agg(quote_ident(column_name), ', '))
             FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name NOT IN ('resume_url', 'resume_name'));
END $$;

-- 4. Daily Arena -----------------------------------------------------------------------------------------
-- Scores stay public for the leaderboard; the chosen answers do not
REVOKE SELECT ON public.attempts FROM anon, authenticated;
GRANT SELECT (user_id, challenge_date, score, time_taken, accuracy, created_at) ON public.attempts TO anon, authenticated;
CREATE OR REPLACE FUNCTION public.get_my_arena_answers(p_date date) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT answers FROM public.attempts WHERE user_id = auth.uid() AND challenge_date = p_date;
$$;
-- Sets prepared for later days stay hidden until they open
DROP POLICY IF EXISTS "Coming challenges stay hidden" ON public.daily_challenges;
CREATE POLICY "Coming challenges stay hidden" ON public.daily_challenges AS RESTRICTIVE FOR SELECT
  USING (date <= (now() AT TIME ZONE 'utc')::date + 1);

-- 5. Links to pictures and files ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.guard_post_links() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF NOT public.from_client() THEN RETURN NEW; END IF;
  IF NEW.image_url IS NOT NULL AND (TG_OP = 'INSERT' OR NEW.image_url IS DISTINCT FROM OLD.image_url)
     AND NOT public.is_own_file(NEW.image_url, 'post_images', NEW.user_id) THEN
    RAISE EXCEPTION 'bad_link';
  END IF;
  IF cardinality(NEW.tags) > 40 OR EXISTS (SELECT 1 FROM unnest(NEW.tags) t WHERE char_length(t) > 120) THEN
    RAISE EXCEPTION 'too_many_tags';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS guard_post_links ON public.posts;
CREATE TRIGGER guard_post_links BEFORE INSERT OR UPDATE ON public.posts FOR EACH ROW EXECUTE FUNCTION public.guard_post_links();

CREATE OR REPLACE FUNCTION public.guard_message_links() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF public.from_client() AND NEW.content LIKE '[IMAGE]:%'
     AND NOT (NEW.content LIKE '[IMAGE]: %' AND public.is_own_file(substr(NEW.content, 10), 'post_images', NEW.sender_id)) THEN
    RAISE EXCEPTION 'bad_link';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS guard_message_links ON public.messages;
CREATE TRIGGER guard_message_links BEFORE INSERT ON public.messages FOR EACH ROW EXECUTE FUNCTION public.guard_message_links();

-- Profile pictures: your own upload, one of the app's avatars, or the one from your Google account
CREATE OR REPLACE FUNCTION public.guard_profile_links() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  fine boolean := NEW.avatar_url IS NULL OR NEW.avatar_url = '' OR public.is_own_file(NEW.avatar_url, 'avatars', NEW.id)
    OR NEW.avatar_url ~ '^(/avatars/[A-Za-z0-9_-]+\.(svg|png|webp)|https://lh[0-9]+\.googleusercontent\.com/[^\s]+|https://(api\.dicebear\.com|ui-avatars\.com)/[^\s]+)$';
BEGIN
  IF TG_OP = 'INSERT' THEN
    -- Sign-up details come from the visitor too. A bad picture is dropped so that signing up still works.
    IF NOT fine THEN NEW.avatar_url := NULL; END IF;
    IF NEW.resume_url IS NOT NULL AND NOT public.is_own_file(NEW.resume_url, 'resumes', NEW.id) THEN NEW.resume_url := NULL; END IF;
    NEW.full_name := left(NEW.full_name, 80);
    RETURN NEW;
  END IF;
  IF NOT public.from_client() THEN RETURN NEW; END IF;
  IF (NEW.avatar_url IS DISTINCT FROM OLD.avatar_url AND NOT fine)
     OR (NEW.resume_url IS DISTINCT FROM OLD.resume_url AND NEW.resume_url IS NOT NULL AND NOT public.is_own_file(NEW.resume_url, 'resumes', NEW.id)) THEN
    RAISE EXCEPTION 'bad_link';
  END IF;
  IF (NEW.website IS DISTINCT FROM OLD.website AND char_length(NEW.website) > 300)
     OR (NEW.college IS DISTINCT FROM OLD.college AND char_length(NEW.college) > 200)
     OR (NEW.resume_name IS DISTINCT FROM OLD.resume_name AND char_length(NEW.resume_name) > 200) THEN
    RAISE EXCEPTION 'text_too_long';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS guard_profile_links ON public.profiles;
CREATE TRIGGER guard_profile_links BEFORE INSERT OR UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.guard_profile_links();

-- 6. Notifications sent by the app: only about something that really happened ------------------------------------
CREATE INDEX IF NOT EXISTS idx_notifications_actor_created ON public.notifications (actor_id, created_at DESC);
CREATE OR REPLACE FUNCTION public.guard_client_notification() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  real boolean;
BEGIN
  IF NOT public.from_client() THEN RETURN NEW; END IF;
  NEW.is_read := false;
  NEW.created_at := now();
  real := CASE NEW.type
    WHEN 'like' THEN EXISTS (SELECT 1 FROM public.likes l JOIN public.posts p ON p.id = l.post_id
                              WHERE l.post_id = NEW.post_id AND l.user_id = NEW.actor_id AND p.user_id = NEW.user_id)
    WHEN 'follow' THEN EXISTS (SELECT 1 FROM public.follows WHERE follower_id = NEW.actor_id AND following_id = NEW.user_id)
    WHEN 'repost' THEN EXISTS (SELECT 1 FROM public.posts WHERE id = NEW.post_id AND user_id = NEW.user_id)
                   AND EXISTS (SELECT 1 FROM public.posts WHERE user_id = NEW.actor_id AND tags @> ARRAY['repost:' || NEW.post_id::text])
    WHEN 'quote' THEN EXISTS (SELECT 1 FROM public.posts WHERE id = NEW.post_id AND user_id = NEW.actor_id)
    WHEN 'mention' THEN EXISTS (SELECT 1 FROM public.posts WHERE id = NEW.post_id AND user_id = NEW.actor_id)
                     OR EXISTS (SELECT 1 FROM public.comments WHERE post_id = NEW.post_id AND user_id = NEW.actor_id)
    ELSE false
  END;
  -- Left out quietly: the like, follow or post itself is already saved
  IF real IS NOT TRUE
     OR (SELECT count(*) FROM public.notifications WHERE actor_id = NEW.actor_id AND created_at > now() - interval '1 hour') >= 300
     OR (NEW.type IN ('mention', 'quote', 'repost') AND (
          SELECT count(*) FROM public.notifications WHERE actor_id = NEW.actor_id AND user_id = NEW.user_id AND type = NEW.type
             AND post_id IS NOT DISTINCT FROM NEW.post_id AND created_at > now() - interval '1 hour') >= 5) THEN
    RETURN NULL;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS guard_client_notification ON public.notifications;
CREATE TRIGGER guard_client_notification BEFORE INSERT ON public.notifications FOR EACH ROW EXECUTE FUNCTION public.guard_client_notification();

-- 7. Speed limits on likes and follows ---------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_likes_user_created ON public.likes (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_follows_follower_created ON public.follows (follower_id, created_at DESC);
CREATE OR REPLACE FUNCTION public.guard_speed() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  minute integer;
  day integer;
BEGIN
  IF NOT public.from_client() THEN RETURN NEW; END IF;
  NEW.created_at := now();
  IF TG_TABLE_NAME = 'likes' THEN
    SELECT count(*) FILTER (WHERE created_at > now() - interval '1 minute'), count(*) INTO minute, day
      FROM public.likes WHERE user_id = NEW.user_id AND created_at > now() - interval '1 day';
    IF minute >= 60 OR day >= 2000 THEN RAISE EXCEPTION 'too_fast'; END IF;
  ELSE
    SELECT count(*) FILTER (WHERE created_at > now() - interval '1 minute'), count(*) INTO minute, day
      FROM public.follows WHERE follower_id = NEW.follower_id AND created_at > now() - interval '1 day';
    IF minute >= 30 OR day >= 400 THEN RAISE EXCEPTION 'too_fast'; END IF;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS guard_speed ON public.likes;
CREATE TRIGGER guard_speed BEFORE INSERT ON public.likes FOR EACH ROW EXECUTE FUNCTION public.guard_speed();
DROP TRIGGER IF EXISTS guard_speed ON public.follows;
CREATE TRIGGER guard_speed BEFORE INSERT ON public.follows FOR EACH ROW EXECUTE FUNCTION public.guard_speed();

-- 8. Functions: only what the app calls ------------------------------------------------------------------------------
REVOKE ALL ON FUNCTION public.guard_post_links(), public.guard_message_links(), public.guard_profile_links(),
  public.guard_client_notification(), public.guard_speed() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.can_upload(), public.get_my_arena_answers(date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_upload(), public.get_my_arena_answers(date) TO authenticated;
-- Trigger functions are never called by hand
DO $$
DECLARE
  fn record;
BEGIN
  FOR fn IN SELECT p.oid::regprocedure AS name FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
             WHERE n.nspname = 'public' AND p.prorettype = 'trigger'::regtype AND p.prosecdef
               AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = p.oid AND d.deptype = 'e')
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', fn.name);
    EXECUTE format('ALTER FUNCTION %s SET search_path = public, pg_temp', fn.name);
  END LOOP;
END $$;

COMMIT;
NOTIFY pgrst, 'reload schema';
