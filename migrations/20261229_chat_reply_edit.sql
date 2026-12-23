-- ==============================================================================
-- TRACKR: reply to, edit and delete chat messages. Safe to run more than once.
-- Run in the Supabase SQL editor AFTER 20261224_moderation.sql.
-- Includes everything from 20261228_delete_messages.sql, so that file is no longer needed.
-- ==============================================================================

-- 1. Reply: which message this one answers. When that one is deleted, the quote goes with it.
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS reply_to uuid REFERENCES public.messages(id) ON DELETE SET NULL;
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS edited_at timestamptz;
CREATE INDEX IF NOT EXISTS idx_messages_reply_to ON public.messages (reply_to) WHERE reply_to IS NOT NULL;

-- Only a message from the same chat can be quoted
CREATE OR REPLACE FUNCTION public.guard_message_reply() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  NEW.edited_at := NULL;
  IF NEW.reply_to IS NOT NULL AND NOT EXISTS (
       SELECT 1 FROM public.messages m WHERE m.id = NEW.reply_to
          AND ((m.sender_id = NEW.sender_id AND m.receiver_id = NEW.receiver_id) OR (m.sender_id = NEW.receiver_id AND m.receiver_id = NEW.sender_id))) THEN
    NEW.reply_to := NULL;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS guard_message_reply ON public.messages;
CREATE TRIGGER guard_message_reply BEFORE INSERT ON public.messages FOR EACH ROW EXECUTE FUNCTION public.guard_message_reply();

-- 2. Edit: the sender may change the text, and nothing else
DROP POLICY IF EXISTS "People edit messages they sent" ON public.messages;
CREATE POLICY "People edit messages they sent" ON public.messages FOR UPDATE TO authenticated
  USING (sender_id = (SELECT auth.uid())) WITH CHECK (sender_id = (SELECT auth.uid()));
GRANT UPDATE ON public.messages TO authenticated;

-- New text passes the same checks as a new message. Photos stay as they are.
CREATE OR REPLACE FUNCTION public.guard_message_edit() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() = OLD.sender_id AND NEW.content IS DISTINCT FROM OLD.content THEN
    IF OLD.content LIKE '[IMAGE]:%' OR NEW.content LIKE '[IMAGE]:%' THEN RAISE EXCEPTION 'bad_link'; END IF;
    PERFORM public.check_can_write(OLD.sender_id, NEW.content);
    IF public.block_between(OLD.sender_id, OLD.receiver_id) THEN RAISE EXCEPTION 'blocked_user'; END IF;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS guard_message_edit ON public.messages;
CREATE TRIGGER guard_message_edit BEFORE UPDATE ON public.messages FOR EACH ROW EXECUTE FUNCTION public.guard_message_edit();

-- Who may change what: the sender the text, the receiver whether it was read
CREATE OR REPLACE FUNCTION public.protect_message_fields() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF current_user NOT IN ('anon', 'authenticated') THEN RETURN NEW; END IF;
  NEW.id := OLD.id;
  NEW.sender_id := OLD.sender_id;
  NEW.receiver_id := OLD.receiver_id;
  NEW.created_at := OLD.created_at;
  NEW.reply_to := OLD.reply_to;
  NEW.edited_at := OLD.edited_at;
  IF auth.uid() IS DISTINCT FROM OLD.sender_id THEN
    NEW.content := OLD.content;
  ELSIF NEW.content IS DISTINCT FROM OLD.content THEN
    NEW.edited_at := now();
  END IF;
  IF auth.uid() IS DISTINCT FROM OLD.receiver_id THEN NEW.is_read := OLD.is_read; END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS protect_message_fields ON public.messages;
CREATE TRIGGER protect_message_fields BEFORE UPDATE ON public.messages FOR EACH ROW EXECUTE FUNCTION public.protect_message_fields();

-- 3. Delete: only the sender, and it is gone for both people in the chat
DROP POLICY IF EXISTS "People delete messages they sent" ON public.messages;
CREATE POLICY "People delete messages they sent" ON public.messages FOR DELETE TO authenticated
  USING (sender_id = (SELECT auth.uid()));
GRANT DELETE ON public.messages TO authenticated;

-- The photo file goes too
DROP POLICY IF EXISTS "People delete their own post images" ON storage.objects;
CREATE POLICY "People delete their own post images" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'post_images' AND owner = (SELECT auth.uid()));

-- The app learns about the new columns at once
NOTIFY pgrst, 'reload schema';
