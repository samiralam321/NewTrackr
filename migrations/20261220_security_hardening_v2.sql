-- ==============================================================================
-- TRACKR SECURITY HARDENING v2  (idempotent — safe to run more than once)
--
-- Run in the Supabase SQL editor AFTER the earlier migrations in this folder.
--
-- Fixes found in the December 2026 audit:
--   1. Daily Arena answers (questions.correct_answer) were readable by anyone,
--      including logged-out visitors, through the public REST API.
--   2. Any signed-in user could INSERT an arbitrary score into public.attempts.
--   3. Users could UPDATE their own consistency_score / streak / challenge_rank /
--      last_post_date directly, which faked streaks, verified badges and ranks.
--   4. The receiver of a message could rewrite its content (UPDATE policy had no
--      column restriction).
--   5. "System can manage opportunities" (FOR ALL USING true) let ANY visitor
--      insert, edit or delete opportunities.
--   6. Duplicate like/follow notifications (client insert + trigger insert).
--   7. SECURITY DEFINER functions without a pinned search_path.
--
-- After this runs:
--   * Posting streaks are computed by the database when a post is inserted.
--   * Arena attempts are started, timed and graded by the database
--     (start_arena_attempt / submit_arena_attempt), so no service-role key is
--     needed on the web server and the timer cannot be faked from the browser.
-- ==============================================================================

BEGIN;

-- ------------------------------------------------------------------------------
-- 1. Opportunities: remove the open write policy (only service role may write)
-- ------------------------------------------------------------------------------
DO $$
BEGIN
  IF to_regclass('public.opportunities') IS NOT NULL THEN
    EXECUTE 'DROP POLICY IF EXISTS "System can manage opportunities" ON public.opportunities';
  END IF;
END $$;

-- ------------------------------------------------------------------------------
-- 2. Protect server-computed profile fields from direct client writes.
--    Writes made by SECURITY DEFINER functions (current_user = owner) or by the
--    service role pass through untouched; writes from the anon/authenticated
--    roles silently keep the previous values.
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.protect_profile_system_fields()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  protected_cols text[] := ARRAY[
    'consistency_score', 'last_post_date', 'streak',
    'challenge_rank', 'badge_level', 'badge_earned_at'
  ];
  preserved jsonb;
BEGIN
  IF current_user NOT IN ('anon', 'authenticated') THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    SELECT COALESCE(jsonb_object_agg(key, value), '{}'::jsonb)
      INTO preserved
      FROM jsonb_each(to_jsonb(OLD))
     WHERE key = ANY (protected_cols);
  ELSE
    -- INSERT: start every protected field from its neutral value
    SELECT COALESCE(jsonb_object_agg(key, NULL), '{}'::jsonb)
      INTO preserved
      FROM jsonb_each(to_jsonb(NEW))
     WHERE key = ANY (protected_cols);
  END IF;

  NEW := jsonb_populate_record(NEW, preserved);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS protect_profile_system_fields ON public.profiles;
CREATE TRIGGER protect_profile_system_fields
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_profile_system_fields();

-- Profile text limits (NOT VALID: existing rows are not re-checked)
DO $$
BEGIN
  ALTER TABLE public.profiles ADD CONSTRAINT profiles_bio_length CHECK (char_length(bio) <= 300) NOT VALID;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$
BEGIN
  ALTER TABLE public.profiles ADD CONSTRAINT profiles_full_name_length CHECK (char_length(full_name) <= 80) NOT VALID;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- ------------------------------------------------------------------------------
-- 3. Posting streak computed by the database on every new (non-repost) post
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.trackr_badge_level(score integer)
RETURNS integer
LANGUAGE sql IMMUTABLE
AS $$
  SELECT CASE
    WHEN COALESCE(score, 0) >= 100 THEN 3
    WHEN COALESCE(score, 0) >= 30  THEN 2
    WHEN COALESCE(score, 0) >= 5   THEN 1
    ELSE 0
  END;
$$;

CREATE OR REPLACE FUNCTION public.handle_post_streak()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  today date := (now() AT TIME ZONE 'utc')::date;
  prev_score integer;
  prev_date date;
  next_score integer;
  is_repost boolean;
BEGIN
  is_repost := (to_jsonb(NEW) ->> 'repost_of_id') IS NOT NULL
    OR EXISTS (SELECT 1 FROM unnest(COALESCE(NEW.tags, '{}'::text[])) t WHERE t LIKE 'repost:%');
  IF is_repost THEN
    RETURN NEW;
  END IF;

  SELECT consistency_score, last_post_date
    INTO prev_score, prev_date
    FROM public.profiles
   WHERE id = NEW.user_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RETURN NEW;
  END IF;

  IF prev_date IS NULL THEN
    next_score := 1;
  ELSIF prev_date >= today THEN
    next_score := GREATEST(COALESCE(prev_score, 0), 1);
  ELSIF prev_date = today - 1 THEN
    next_score := COALESCE(prev_score, 0) + 1;
  ELSE
    next_score := 1;
  END IF;

  UPDATE public.profiles
     SET consistency_score = next_score,
         last_post_date = today
   WHERE id = NEW.user_id;

  IF public.trackr_badge_level(next_score) > public.trackr_badge_level(prev_score) THEN
    INSERT INTO public.notifications (user_id, actor_id, type, post_id, is_read)
    VALUES (NEW.user_id, NEW.user_id, 'badge', NULL, false);
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_post_created_streak ON public.posts;
CREATE TRIGGER on_post_created_streak
  AFTER INSERT ON public.posts
  FOR EACH ROW EXECUTE FUNCTION public.handle_post_streak();

DO $$
BEGIN
  ALTER TABLE public.posts ADD CONSTRAINT posts_content_length CHECK (char_length(content) <= 10000) NOT VALID;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- ------------------------------------------------------------------------------
-- 4. Messages: receivers may only flip is_read; nobody may rewrite content
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.protect_message_fields()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF current_user NOT IN ('anon', 'authenticated') THEN
    RETURN NEW;
  END IF;
  NEW.id := OLD.id;
  NEW.sender_id := OLD.sender_id;
  NEW.receiver_id := OLD.receiver_id;
  NEW.content := OLD.content;
  NEW.created_at := OLD.created_at;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS protect_message_fields ON public.messages;
CREATE TRIGGER protect_message_fields
  BEFORE UPDATE ON public.messages
  FOR EACH ROW EXECUTE FUNCTION public.protect_message_fields();

DO $$
BEGIN
  ALTER TABLE public.messages ADD CONSTRAINT messages_content_length CHECK (char_length(content) BETWEEN 1 AND 5000) NOT VALID;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER TABLE public.comments ADD CONSTRAINT comments_content_length CHECK (char_length(content) BETWEEN 1 AND 2000) NOT VALID;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- ------------------------------------------------------------------------------
-- 5. Notifications: de-duplicate like/follow, and let triggers ignore duplicates
-- ------------------------------------------------------------------------------
DELETE FROM public.notifications n
 USING public.notifications d
 WHERE n.type IN ('like', 'follow')
   AND d.type = n.type
   AND d.user_id = n.user_id
   AND d.actor_id = n.actor_id
   AND d.post_id IS NOT DISTINCT FROM n.post_id
   AND (d.created_at, d.id) < (n.created_at, n.id);

CREATE UNIQUE INDEX IF NOT EXISTS uniq_notifications_like_follow
  ON public.notifications (user_id, actor_id, type, COALESCE(post_id, '00000000-0000-0000-0000-000000000000'::uuid))
  WHERE type IN ('like', 'follow');

CREATE OR REPLACE FUNCTION public.handle_new_like()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  post_owner uuid;
BEGIN
  SELECT user_id INTO post_owner FROM public.posts WHERE id = NEW.post_id;
  IF post_owner IS NOT NULL AND post_owner <> NEW.user_id THEN
    INSERT INTO public.notifications (user_id, actor_id, type, post_id)
    VALUES (post_owner, NEW.user_id, 'like', NEW.post_id)
    ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.handle_new_follow()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.follower_id <> NEW.following_id THEN
    INSERT INTO public.notifications (user_id, actor_id, type)
    VALUES (NEW.following_id, NEW.follower_id, 'follow')
    ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

-- Nobody can follow themselves
DO $$
BEGIN
  ALTER TABLE public.follows ADD CONSTRAINT follows_no_self_follow CHECK (follower_id <> following_id) NOT VALID;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- ------------------------------------------------------------------------------
-- 6. Daily Arena: hide answers, server-side timing and grading
-- ------------------------------------------------------------------------------
REVOKE SELECT ON public.questions FROM anon, authenticated;
GRANT SELECT (id, topic, difficulty, question, options, created_at) ON public.questions TO anon, authenticated;

DROP POLICY IF EXISTS "Users can insert their own attempts." ON public.attempts;

CREATE TABLE IF NOT EXISTS public.arena_sessions (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  challenge_date date NOT NULL,
  started_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, challenge_date)
);
ALTER TABLE public.arena_sessions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users can view own arena sessions" ON public.arena_sessions;
CREATE POLICY "Users can view own arena sessions"
  ON public.arena_sessions FOR SELECT USING (auth.uid() = user_id);

-- The arena day is allowed to be "today" in any timezone (UTC-12 … UTC+14)
CREATE OR REPLACE FUNCTION public.arena_date_is_open(p_date date)
RETURNS boolean
LANGUAGE sql STABLE
AS $$
  SELECT p_date BETWEEN (now() AT TIME ZONE 'utc')::date - 1
                    AND (now() AT TIME ZONE 'utc')::date + 1;
$$;

CREATE OR REPLACE FUNCTION public.start_arena_attempt(p_date date)
RETURNS timestamptz
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid uuid := auth.uid();
  started timestamptz;
BEGIN
  IF uid IS NULL THEN
    RAISE EXCEPTION 'not authenticated' USING ERRCODE = '42501';
  END IF;
  IF NOT public.arena_date_is_open(p_date) THEN
    RAISE EXCEPTION 'challenge is not open' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.arena_sessions (user_id, challenge_date)
  VALUES (uid, p_date)
  ON CONFLICT (user_id, challenge_date) DO NOTHING;

  SELECT started_at INTO started
    FROM public.arena_sessions
   WHERE user_id = uid AND challenge_date = p_date;
  RETURN started;
END;
$$;

CREATE OR REPLACE FUNCTION public.submit_arena_attempt(p_date date, p_answers jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid uuid := auth.uid();
  q_ids uuid[];
  started timestamptz;
  time_taken integer;
  correct_count integer := 0;
  wrong_count integer := 0;
  total integer := 0;
  graded jsonb := '[]'::jsonb;
  q record;
  selected text;
  is_correct boolean;
  final_score integer;
  acc numeric;
  new_rank text;
  prev_date date;
  prev_streak integer;
  new_streak integer := 1;
BEGIN
  IF uid IS NULL THEN
    RAISE EXCEPTION 'not authenticated' USING ERRCODE = '42501';
  END IF;
  IF NOT public.arena_date_is_open(p_date) THEN
    RAISE EXCEPTION 'challenge is not open' USING ERRCODE = '22023';
  END IF;
  IF p_answers IS NULL OR jsonb_typeof(p_answers) <> 'object' THEN
    RAISE EXCEPTION 'answers must be an object' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (SELECT 1 FROM public.attempts WHERE user_id = uid AND challenge_date = p_date) THEN
    RAISE EXCEPTION 'already submitted' USING ERRCODE = '23505';
  END IF;

  SELECT question_ids INTO q_ids FROM public.daily_challenges WHERE date = p_date;
  IF q_ids IS NULL THEN
    RAISE EXCEPTION 'challenge not found' USING ERRCODE = 'P0002';
  END IF;

  SELECT started_at INTO started FROM public.arena_sessions WHERE user_id = uid AND challenge_date = p_date;
  -- No recorded start means the timer was skipped: charge the full 10 minutes
  time_taken := LEAST(600, GREATEST(0, COALESCE(EXTRACT(EPOCH FROM (now() - started))::integer, 600)));

  FOR q IN SELECT id, correct_answer FROM public.questions WHERE id = ANY (q_ids) LOOP
    total := total + 1;
    selected := LEFT(p_answers ->> q.id::text, 500);
    is_correct := selected IS NOT NULL AND selected = q.correct_answer;
    IF selected IS NOT NULL THEN
      IF is_correct THEN correct_count := correct_count + 1; ELSE wrong_count := wrong_count + 1; END IF;
    END IF;
    graded := graded || jsonb_build_object(
      'question_id', q.id,
      'selected_option', selected,
      'is_correct', is_correct
    );
  END LOOP;

  IF total = 0 THEN
    RAISE EXCEPTION 'challenge has no questions' USING ERRCODE = 'P0002';
  END IF;

  final_score := GREATEST(0, ROUND(correct_count * 100 - time_taken * 0.5 - wrong_count * 20));
  acc := ROUND((correct_count::numeric / total) * 100, 2);
  new_rank := CASE
    WHEN acc >= 100 THEN 'Diamond'
    WHEN acc >= 80 THEN 'Gold'
    WHEN acc >= 60 THEN 'Silver'
    WHEN acc >= 40 THEN 'Bronze'
    ELSE 'Unranked'
  END;

  INSERT INTO public.attempts (user_id, challenge_date, score, time_taken, answers, accuracy)
  VALUES (uid, p_date, final_score, time_taken, graded, acc);

  SELECT MAX(challenge_date) INTO prev_date
    FROM public.attempts
   WHERE user_id = uid AND challenge_date < p_date;
  SELECT streak INTO prev_streak FROM public.profiles WHERE id = uid;

  IF prev_date = p_date - 1 THEN
    new_streak := COALESCE(prev_streak, 0) + 1;
  END IF;

  UPDATE public.profiles
     SET challenge_rank = new_rank,
         streak = new_streak
   WHERE id = uid;

  DELETE FROM public.arena_sessions WHERE user_id = uid AND challenge_date = p_date;

  RETURN jsonb_build_object(
    'score', final_score,
    'accuracy', acc,
    'rank', new_rank,
    'streak', new_streak,
    'time_taken', time_taken
  );
END;
$$;

-- Today's challenge is created on first visit (2 Medium + 3 Hard, avoiding the
-- previous 7 days' questions where the pool allows). Users can no longer insert
-- challenge rows themselves.
DO $$
DECLARE
  pol record;
BEGIN
  FOR pol IN
    SELECT policyname FROM pg_policies
     WHERE schemaname = 'public' AND tablename = 'daily_challenges' AND cmd IN ('INSERT', 'ALL', 'UPDATE', 'DELETE')
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.daily_challenges', pol.policyname);
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION public.ensure_daily_challenge(p_date date)
RETURNS uuid[]
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  ids uuid[];
  recent uuid[];
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'not authenticated' USING ERRCODE = '42501';
  END IF;
  IF NOT public.arena_date_is_open(p_date) THEN
    RAISE EXCEPTION 'challenge is not open' USING ERRCODE = '22023';
  END IF;

  SELECT question_ids INTO ids FROM public.daily_challenges WHERE date = p_date;
  IF ids IS NOT NULL THEN
    RETURN ids;
  END IF;

  SELECT COALESCE(array_agg(DISTINCT x), '{}') INTO recent
    FROM public.daily_challenges dc, unnest(dc.question_ids) x
   WHERE dc.date >= p_date - 7;

  SELECT array_agg(id) INTO ids FROM (
    (SELECT id FROM public.questions WHERE difficulty = 'Medium'
      ORDER BY (id = ANY (recent)), random() LIMIT 2)
    UNION ALL
    (SELECT id FROM public.questions WHERE difficulty = 'Hard'
      ORDER BY (id = ANY (recent)), random() LIMIT 3)
  ) picked;

  IF ids IS NULL OR array_length(ids, 1) < 5 THEN
    SELECT array_agg(id) INTO ids FROM (
      SELECT id FROM public.questions ORDER BY (id = ANY (recent)), random() LIMIT 5
    ) any5;
  END IF;

  IF ids IS NULL OR array_length(ids, 1) = 0 THEN
    RETURN NULL;
  END IF;

  INSERT INTO public.daily_challenges (date, question_ids)
  VALUES (p_date, ids)
  ON CONFLICT (date) DO NOTHING;

  SELECT question_ids INTO ids FROM public.daily_challenges WHERE date = p_date;
  RETURN ids;
END;
$$;

REVOKE ALL ON FUNCTION public.ensure_daily_challenge(date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ensure_daily_challenge(date) TO authenticated;

-- Answers become visible only to users who already submitted that day
CREATE OR REPLACE FUNCTION public.get_arena_review(p_date date)
RETURNS TABLE (id uuid, correct_answer text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT q.id, q.correct_answer
    FROM public.daily_challenges dc
    JOIN public.questions q ON q.id = ANY (dc.question_ids)
   WHERE dc.date = p_date
     AND EXISTS (
       SELECT 1 FROM public.attempts a
        WHERE a.user_id = auth.uid() AND a.challenge_date = p_date
     );
$$;

REVOKE ALL ON FUNCTION public.start_arena_attempt(date) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.submit_arena_attempt(date, jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_arena_review(date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.start_arena_attempt(date) TO authenticated;
GRANT EXECUTE ON FUNCTION public.submit_arena_attempt(date, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_arena_review(date) TO authenticated;

-- Internal helpers are not part of the public API
REVOKE ALL ON FUNCTION public.handle_post_streak() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.protect_profile_system_fields() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.protect_message_fields() FROM PUBLIC, anon, authenticated;

-- ------------------------------------------------------------------------------
-- 7. Content reports (the "Report post" button now stores a real report)
-- ------------------------------------------------------------------------------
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
CREATE POLICY "Users can file reports"
  ON public.reports FOR INSERT WITH CHECK (auth.uid() = reporter_id);
DROP POLICY IF EXISTS "Users can see their own reports" ON public.reports;
CREATE POLICY "Users can see their own reports"
  ON public.reports FOR SELECT USING (auth.uid() = reporter_id);
CREATE INDEX IF NOT EXISTS idx_reports_status_created ON public.reports (status, created_at DESC);

-- ------------------------------------------------------------------------------
-- 8. Pin search_path on older SECURITY DEFINER trigger functions
-- ------------------------------------------------------------------------------
DO $$
DECLARE
  fn text;
BEGIN
  FOREACH fn IN ARRAY ARRAY[
    'public.handle_new_user()',
    'public.handle_new_comment()',
    'public.handle_new_repost()',
    'public.handle_like_deleted()',
    'public.handle_follow_deleted()'
  ] LOOP
    BEGIN
      EXECUTE format('ALTER FUNCTION %s SET search_path = public', fn);
    EXCEPTION WHEN undefined_function THEN NULL;
    END;
  END LOOP;
END $$;

COMMIT;
