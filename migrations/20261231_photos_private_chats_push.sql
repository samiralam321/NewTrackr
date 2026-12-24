-- ==============================================================================
-- TRACKR: photos in comments, end-to-end encrypted chats, phone notifications,
-- and a much lighter chat list. Safe to run more than once.
--
-- Run in the Supabase SQL editor AFTER the earlier files in this folder. Until it has
-- run, the app works as before: comments without photos, chats without encryption.
-- ==============================================================================
BEGIN;

DO $$
BEGIN
  IF to_regclass('public.suspensions') IS NULL OR to_regclass('public.user_hides') IS NULL THEN
    RAISE EXCEPTION 'Run migrations/20261224_moderation.sql first, then this file again.';
  END IF;
END $$;

-- The address of this project's files (the same as in 20261226_security_v3.sql). Change it here if you run your own copy.
CREATE OR REPLACE FUNCTION public.is_own_file(url text, bucket text, uid uuid) RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT url ~ ('^https://bsqqdfkdycziocmgiani\.supabase\.co/storage/v1/object/public/' || bucket || '/(chat-)?' || uid::text || '-[A-Za-z0-9._-]+$');
$$;

-- 1. A photo in a comment or reply -------------------------------------------------------
ALTER TABLE public.comments ADD COLUMN IF NOT EXISTS image_url text;
GRANT INSERT (image_url) ON public.comments TO authenticated;

-- With a photo the words are optional
ALTER TABLE public.comments DROP CONSTRAINT IF EXISTS comments_content_length;
ALTER TABLE public.comments ADD CONSTRAINT comments_content_length
  CHECK (char_length(content) <= 2000 AND (char_length(content) >= 1 OR image_url IS NOT NULL)) NOT VALID;

CREATE OR REPLACE FUNCTION public.handle_comment_insert() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  parent public.comments%ROWTYPE;
BEGIN
  NEW.content := btrim(COALESCE(NEW.content, ''), E' \t\r\n');
  IF NEW.image_url IS NOT NULL AND NOT public.is_own_file(NEW.image_url, 'post_images', NEW.user_id) THEN RAISE EXCEPTION 'bad_link'; END IF;
  IF NEW.image_url IS NULL OR NEW.content <> '' THEN PERFORM public.check_comment_text(NEW.content); END IF;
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

  -- The same text again in the same place, or pasted under many posts. Photos have their own limit (can_upload).
  IF NEW.image_url IS NULL AND (EXISTS (
       SELECT 1 FROM public.comments
        WHERE user_id = NEW.user_id AND post_id = NEW.post_id AND parent_id IS NOT DISTINCT FROM NEW.parent_id
          AND image_url IS NULL AND lower(content) = lower(NEW.content) AND created_at > now() - interval '10 minutes')
     OR (char_length(NEW.content) >= 25 AND (
       SELECT count(*) FROM public.comments
        WHERE user_id = NEW.user_id AND lower(content) = lower(NEW.content) AND created_at > now() - interval '1 hour') >= 3)) THEN
    RAISE EXCEPTION 'comment_duplicate';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.handle_comment_edit() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  NEW.content := btrim(COALESCE(NEW.content, ''), E' \t\r\n');
  IF NEW.content IS DISTINCT FROM OLD.content THEN
    IF NEW.image_url IS NULL OR NEW.content <> '' THEN PERFORM public.check_comment_text(NEW.content); END IF;
    NEW.edited_at := now();
  END IF;
  RETURN NEW;
END;
$$;

-- Reviewers see the photo of a reported comment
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
          SELECT 'comment', id, post_id, user_id, content, image_url, created_at, hidden_at FROM public.comments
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

-- 2. End-to-end encrypted chats --------------------------------------------------------------
-- Messages are locked on the sender's device and opened on the receiver's. The database keeps the locked text and
-- the PUBLIC half of each device's key; the private half never comes here (src/lib/secret-chat.ts).
CREATE TABLE IF NOT EXISTS public.chat_keys (
  id text PRIMARY KEY CHECK (id ~ '^[A-Za-z0-9_-]{11}$'),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  public_key text NOT NULL CHECK (public_key ~ '^[A-Za-z0-9_-]{87}$'),
  -- New messages are locked for active keys. Old ones stay, to check who wrote earlier messages.
  active boolean NOT NULL DEFAULT true,
  used_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_chat_keys_user ON public.chat_keys (user_id, used_at DESC);
ALTER TABLE public.chat_keys ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.chat_keys FROM anon, authenticated;
GRANT SELECT ON public.chat_keys TO authenticated;
DROP POLICY IF EXISTS "Public keys are readable" ON public.chat_keys;
CREATE POLICY "Public keys are readable" ON public.chat_keys FOR SELECT TO authenticated USING (true);

-- A device adds its key, or says now and then that it is still in use. The four used last stay active.
CREATE OR REPLACE FUNCTION public.keep_chat_key(p_id text, p_public text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  me uuid := auth.uid();
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'not_signed_in' USING ERRCODE = '42501'; END IF;
  UPDATE public.chat_keys SET active = true, used_at = now() WHERE id = p_id AND user_id = me AND public_key = p_public;
  IF NOT FOUND THEN
    IF (SELECT count(*) FROM public.chat_keys WHERE user_id = me AND created_at > now() - interval '1 day') >= 12 THEN RAISE EXCEPTION 'too_fast'; END IF;
    INSERT INTO public.chat_keys (id, user_id, public_key) VALUES (p_id, me, p_public);
  END IF;
  UPDATE public.chat_keys SET active = false
   WHERE user_id = me AND active AND id NOT IN (SELECT id FROM public.chat_keys WHERE user_id = me AND active ORDER BY used_at DESC LIMIT 4);
END;
$$;

CREATE OR REPLACE FUNCTION public.retire_chat_key(p_id text) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE public.chat_keys SET active = false WHERE id = p_id AND user_id = auth.uid();
$$;

-- The private keys, locked with the person's chat PIN on their device, to open chats on a new phone. Nobody can read
-- this table; the box is handed out for the right PIN only, with ten tries a day.
CREATE TABLE IF NOT EXISTS public.chat_backups (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  salt text NOT NULL CHECK (char_length(salt) BETWEEN 16 AND 64),
  proof text NOT NULL,
  box text NOT NULL CHECK (char_length(box) <= 20000),
  tries integer NOT NULL DEFAULT 0,
  tried_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.chat_backups ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.chat_backups FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.save_chat_backup(p_salt text, p_proof text, p_box text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not_signed_in' USING ERRCODE = '42501'; END IF;
  INSERT INTO public.chat_backups (user_id, salt, proof, box)
  VALUES (auth.uid(), p_salt, encode(sha256(convert_to(p_proof, 'UTF8')), 'hex'), p_box)
  ON CONFLICT (user_id) DO UPDATE SET salt = EXCLUDED.salt, proof = EXCLUDED.proof, box = EXCLUDED.box, updated_at = now();
END;
$$;

CREATE OR REPLACE FUNCTION public.chat_backup_salt() RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT salt FROM public.chat_backups WHERE user_id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.open_chat_backup(p_proof text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  b public.chat_backups%ROWTYPE;
BEGIN
  SELECT * INTO b FROM public.chat_backups WHERE user_id = auth.uid() FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('left', 0); END IF;
  IF b.tried_at IS NULL OR b.tried_at < now() - interval '1 day' THEN b.tries := 0; END IF;
  IF b.tries >= 10 THEN RETURN jsonb_build_object('left', 0); END IF;
  IF b.proof = encode(sha256(convert_to(p_proof, 'UTF8')), 'hex') THEN
    UPDATE public.chat_backups SET tries = 0, tried_at = NULL WHERE user_id = b.user_id;
    RETURN jsonb_build_object('box', b.box);
  END IF;
  -- Not an error: that would undo the count
  UPDATE public.chat_backups SET tries = b.tries + 1, tried_at = now() WHERE user_id = b.user_id;
  RETURN jsonb_build_object('left', 9 - b.tries);
END;
$$;

CREATE OR REPLACE FUNCTION public.is_sealed(txt text) RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT txt ~ '^\[E2E1\]:[A-Za-z0-9_.,:-]+$';
$$;

-- Locked text is longer than what was typed
ALTER TABLE public.messages DROP CONSTRAINT IF EXISTS messages_content_length;
ALTER TABLE public.messages ADD CONSTRAINT messages_content_length
  CHECK (char_length(content) BETWEEN 1 AND CASE WHEN content LIKE '[E2E1]:%' THEN 32000 ELSE 5000 END) NOT VALID;

-- The word filter can't read locked messages, so the app checks them on the sender's device before locking them.
-- Suspensions, blocks and speed limits still hold here.
CREATE OR REPLACE FUNCTION public.guard_message() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  sealed boolean := public.is_sealed(NEW.content);
BEGIN
  NEW.created_at := now();
  PERFORM public.check_can_write(NEW.sender_id, CASE WHEN sealed THEN '' ELSE NEW.content END);
  IF public.block_between(NEW.sender_id, NEW.receiver_id) THEN RAISE EXCEPTION 'blocked_user'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('trackr_message:' || NEW.sender_id::text, 0));
  IF (SELECT count(*) FROM public.messages WHERE sender_id = NEW.sender_id AND created_at > now() - interval '1 minute') >= 40 THEN
    RAISE EXCEPTION 'message_rate_limit';
  END IF;
  IF sealed THEN
    -- The same text looks different each time, so what counts is how many people get something
    IF (SELECT count(DISTINCT receiver_id) FROM public.messages
         WHERE sender_id = NEW.sender_id AND receiver_id <> NEW.receiver_id AND created_at > now() - interval '1 hour') >= 40 THEN
      RAISE EXCEPTION 'message_rate_limit';
    END IF;
  ELSIF char_length(NEW.content) >= 25 AND (
       SELECT count(DISTINCT receiver_id) FROM public.messages
        WHERE sender_id = NEW.sender_id AND receiver_id <> NEW.receiver_id AND content = NEW.content AND created_at > now() - interval '1 hour') >= 5 THEN
    RAISE EXCEPTION 'message_spam';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.guard_message_edit() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() = OLD.sender_id AND NEW.content IS DISTINCT FROM OLD.content THEN
    IF OLD.content LIKE '[IMAGE]:%' OR NEW.content LIKE '[IMAGE]:%' THEN RAISE EXCEPTION 'bad_link'; END IF;
    PERFORM public.check_can_write(OLD.sender_id, CASE WHEN public.is_sealed(NEW.content) THEN '' ELSE NEW.content END);
    IF public.block_between(OLD.sender_id, OLD.receiver_id) THEN RAISE EXCEPTION 'blocked_user'; END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- Chat photos are locked too. The files are meaningless without the key, which is inside the locked message.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('chat_files', 'chat_files', true, 6291456, ARRAY['application/octet-stream'])
ON CONFLICT (id) DO UPDATE SET public = true, file_size_limit = EXCLUDED.file_size_limit, allowed_mime_types = EXCLUDED.allowed_mime_types;

-- They count towards the same limits: 30 files an hour, 100 a day, 150 MB in all
CREATE OR REPLACE FUNCTION public.can_upload() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT auth.uid() IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM public.suspensions WHERE user_id = auth.uid() AND until > now())
     AND (SELECT count(*) FILTER (WHERE created_at > now() - interval '1 hour') < 30
             AND count(*) FILTER (WHERE created_at > now() - interval '1 day') < 100
             AND COALESCE(sum((metadata ->> 'size')::bigint), 0) < 157286400
            FROM storage.objects
           WHERE bucket_id IN ('avatars', 'post_images', 'resumes', 'chat_files') AND (owner_id = auth.uid()::text OR owner = auth.uid()));
$$;

DROP POLICY IF EXISTS "Trackr chat: add files" ON storage.objects;
CREATE POLICY "Trackr chat: add files" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'chat_files' AND name ~ ('^' || (SELECT auth.uid())::text || '-[0-9a-f-]{36}\.bin$') AND (SELECT public.can_upload()));
DROP POLICY IF EXISTS "Trackr chat: see own files" ON storage.objects;
CREATE POLICY "Trackr chat: see own files" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'chat_files' AND (owner_id = (SELECT auth.uid())::text OR owner = (SELECT auth.uid())));
DROP POLICY IF EXISTS "Trackr chat: delete own files" ON storage.objects;
CREATE POLICY "Trackr chat: delete own files" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'chat_files' AND (owner_id = (SELECT auth.uid())::text OR owner = (SELECT auth.uid())));

-- 3. The chat list in one small answer -----------------------------------------------------------
-- The newest message of each chat and what is unread. Before, the app downloaded your last 400 messages for this.
CREATE INDEX IF NOT EXISTS idx_messages_pair_out ON public.messages (sender_id, receiver_id, created_at DESC) INCLUDE (id);
CREATE INDEX IF NOT EXISTS idx_messages_pair_in ON public.messages (receiver_id, sender_id, created_at DESC) INCLUDE (id);

CREATE OR REPLACE FUNCTION public.my_chats() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH ends AS (
    (SELECT DISTINCT ON (receiver_id) receiver_id AS other, id, created_at FROM public.messages
      WHERE sender_id = auth.uid() AND receiver_id <> sender_id ORDER BY receiver_id, created_at DESC)
    UNION ALL
    (SELECT DISTINCT ON (sender_id) sender_id, id, created_at FROM public.messages
      WHERE receiver_id = auth.uid() AND receiver_id <> sender_id ORDER BY sender_id, created_at DESC)
  ), newest AS (
    SELECT id, created_at FROM (SELECT DISTINCT ON (other) * FROM ends ORDER BY other, created_at DESC) e
     ORDER BY created_at DESC LIMIT 200
  )
  SELECT jsonb_build_object(
    'latest', COALESCE((SELECT jsonb_agg(to_jsonb(m) ORDER BY m.created_at DESC) FROM newest n JOIN public.messages m ON m.id = n.id), '[]'::jsonb),
    'unread', COALESCE((SELECT jsonb_agg(jsonb_build_object('sender_id', u.sender_id, 'created_at', u.created_at)) FROM (
        SELECT sender_id, created_at FROM public.messages WHERE receiver_id = auth.uid() AND is_read = false ORDER BY created_at DESC LIMIT 300) u), '[]'::jsonb));
$$;

-- 4. Phone notifications ----------------------------------------------------------------------------
-- target: where to send, locked by the website's server, so nobody who reads this can use it.
CREATE TABLE IF NOT EXISTS public.push_devices (
  key text PRIMARY KEY CHECK (char_length(key) BETWEEN 20 AND 64),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  target text NOT NULL CHECK (char_length(target) <= 4000),
  off text NOT NULL CHECK (char_length(off) = 64),
  used_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_push_devices_user ON public.push_devices (user_id, used_at DESC);
-- What someone was told lately, so ten likes on a post don't ring ten times
CREATE TABLE IF NOT EXISTS public.push_sent (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  what text NOT NULL,
  at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, what)
);
ALTER TABLE public.push_devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.push_sent ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.push_devices, public.push_sent FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.save_push_device(p_key text, p_target text, p_off text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not_signed_in' USING ERRCODE = '42501'; END IF;
  -- A phone belongs to whoever is signed in on it now
  INSERT INTO public.push_devices (key, user_id, target, off) VALUES (p_key, auth.uid(), p_target, p_off)
  ON CONFLICT (key) DO UPDATE SET user_id = EXCLUDED.user_id, target = EXCLUDED.target, off = EXCLUDED.off, used_at = now();
  DELETE FROM public.push_devices WHERE user_id = auth.uid()
     AND key NOT IN (SELECT key FROM public.push_devices WHERE user_id = auth.uid() ORDER BY used_at DESC LIMIT 5);
END;
$$;

CREATE OR REPLACE FUNCTION public.remove_push_device(p_key text) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  DELETE FROM public.push_devices WHERE key = p_key AND user_id = auth.uid();
$$;

-- A phone that is gone. Only the website's server knows the word that removes it.
CREATE OR REPLACE FUNCTION public.drop_push_device(p_key text, p_word text) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  DELETE FROM public.push_devices WHERE key = p_key AND off = encode(sha256(convert_to(p_word, 'UTF8')), 'hex');
$$;

/* Who to tell about something the caller just did, in one question. Checks that it really happened, that the person
   has a phone to tell, has not muted the caller, and was not told about the same thing a moment ago. */
CREATE OR REPLACE FUNCTION public.push_targets(p_kind text, p_ref uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  me uuid := auth.uid();
  who record;
  others integer;
  v_what text;
  pause interval;
  told uuid;
  people jsonb := '[]'::jsonb;
BEGIN
  IF me IS NULL THEN RETURN NULL; END IF;
  FOR who IN
    SELECT p.user_id AS id, 'like' AS kind, p.id AS post_id, p.content AS txt FROM public.posts p
      JOIN public.likes l ON l.post_id = p.id AND l.user_id = me WHERE p_kind = 'like' AND p.id = p_ref
    UNION ALL
    SELECT n.user_id, n.type, n.post_id, CASE WHEN c.content = '' THEN 'Photo' ELSE c.content END FROM public.notifications n
      JOIN public.comments c ON c.id = n.comment_id
     WHERE p_kind = 'comment' AND n.comment_id = p_ref AND n.actor_id = me AND c.user_id = me AND c.created_at > now() - interval '10 minutes'
    UNION ALL
    SELECT f.following_id, 'follow', NULL, '' FROM public.follows f WHERE p_kind = 'follow' AND f.follower_id = me AND f.following_id = p_ref
    UNION ALL
    SELECT m.receiver_id, 'message', NULL, '' FROM public.messages m
     WHERE p_kind = 'message' AND m.id = p_ref AND m.sender_id = me AND m.is_read IS NOT TRUE AND m.created_at > now() - interval '10 minutes'
    LIMIT 25
  LOOP
    CONTINUE WHEN who.id = me
      OR NOT EXISTS (SELECT 1 FROM public.push_devices d WHERE d.user_id = who.id)
      OR EXISTS (SELECT 1 FROM public.user_hides h WHERE h.user_id = who.id AND h.hidden_id = me);
    v_what := CASE who.kind WHEN 'like' THEN 'like:' || p_ref WHEN 'follow' THEN 'follow:' || me WHEN 'message' THEN 'message:' || me ELSE 'comment:' || p_ref END;
    pause := CASE who.kind WHEN 'like' THEN interval '15 minutes' WHEN 'message' THEN interval '45 seconds' ELSE interval '1 day' END;
    told := NULL;
    INSERT INTO public.push_sent AS s (user_id, what) VALUES (who.id, v_what)
      ON CONFLICT ON CONSTRAINT push_sent_pkey DO UPDATE SET at = now() WHERE s.at < now() - pause
      RETURNING s.user_id INTO told;
    CONTINUE WHEN told IS NULL;
    DELETE FROM public.push_sent WHERE user_id = who.id AND at < now() - interval '2 days';
    others := 0;
    IF who.kind = 'like' THEN SELECT count(*) - 1 INTO others FROM public.likes WHERE post_id = p_ref AND user_id <> who.id; END IF;
    people := people || jsonb_build_object('kind', who.kind, 'post', who.post_id, 'text', left(who.txt, 400), 'others', GREATEST(others, 0),
      'devices', (SELECT jsonb_agg(jsonb_build_object('key', d.key, 'target', d.target)) FROM public.push_devices d WHERE d.user_id = who.id));
  END LOOP;
  IF people = '[]'::jsonb THEN RETURN NULL; END IF;
  RETURN jsonb_build_object('people', people, 'actor', (SELECT jsonb_build_object('id', id, 'name', full_name, 'avatar', avatar_url) FROM public.profiles WHERE id = me));
END;
$$;

-- 5. Who may call what ----------------------------------------------------------------------------------
REVOKE ALL ON FUNCTION public.keep_chat_key(text, text), public.retire_chat_key(text), public.save_chat_backup(text, text, text), public.chat_backup_salt(),
  public.open_chat_backup(text), public.my_chats(), public.save_push_device(text, text, text), public.remove_push_device(text),
  public.drop_push_device(text, text), public.push_targets(text, uuid), public.can_upload() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.keep_chat_key(text, text), public.retire_chat_key(text), public.save_chat_backup(text, text, text), public.chat_backup_salt(),
  public.open_chat_backup(text), public.my_chats(), public.save_push_device(text, text, text), public.remove_push_device(text),
  public.drop_push_device(text, text), public.push_targets(text, uuid), public.can_upload() TO authenticated;

COMMIT;
NOTIFY pgrst, 'reload schema';
