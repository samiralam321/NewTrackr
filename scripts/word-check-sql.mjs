// Writes the database's copy of the word rules (src/lib/word-check.ts) to migrations/20270102_strict_words.sql.
// Run after changing the rules: node scripts/word-check-sql.mjs
import fs from "node:fs"
import path from "node:path"
import { LOOKALIKES, RULES } from "../src/lib/word-check.ts"

const file = path.resolve(import.meta.dirname, "../migrations/20270102_strict_words.sql")
const q = text => { if (text.includes("$re$")) throw new Error("quote"); return `$re$${text}$re$` }

export const sql = `-- ==============================================================================
-- TRACKR STRICT WORDS: abusive and sexual words in English, Hindi and Hinglish are refused before anything is saved.
-- Written by scripts/word-check-sql.mjs from src/lib/word-check.ts. Do not edit the rules here.
--
-- Run in the Supabase SQL editor AFTER the earlier files in this folder. Safe to run more than once.
--   * Posts, comments, messages, names and bios with these words are refused, also when they are disguised.
--   * Milder words are in the list at /moderation > Words, where a reviewer can add and remove them.
--   * Posts and comments that already have such words are hidden. A reviewer can bring them back at /moderation > Removed.
-- ==============================================================================
BEGIN;

-- 1. The list reviewers can change: milder words, once ---------------------------------------
DO $do$
BEGIN
  IF to_regprocedure('public.word_forms(text)') IS NULL THEN
    INSERT INTO public.moderation_words (word)
      SELECT unnest(ARRAY['sexy','nude','nudity','saala','saale','saali','kutti']) ON CONFLICT DO NOTHING;
    -- These also refused "pakki baat" and "magna cum laude"
    DELETE FROM public.moderation_words WHERE word IN ('paki', 'laude');
  END IF;
END;
$do$;

-- 2. The text in every way someone might have disguised it -------------------------------------
CREATE OR REPLACE FUNCTION public.word_forms(txt text) RETURNS text
LANGUAGE plpgsql IMMUTABLE SET search_path = public AS $$
DECLARE
  t text := lower(normalize(COALESCE(txt, ''), NFKD));
  raw text;
  plain text;
  result text;
  part text;
BEGIN
  t := regexp_replace(t, '[\\u0300-\\u036f\\u093c\\u00ad\\u200b-\\u200f\\u2060\\ufe00-\\ufe0f\\ufeff]', '', 'g');
  t := replace(replace(replace(replace(t, 'ँ', 'ं'), 'ण्ड', 'ंड'), 'न्ड', 'ंड'), '_', ' ');
  t := regexp_replace(t, '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}', ' ', 'g');
  raw := translate(t, '<>', '  ');
  t := regexp_replace(t, '\`\`\`.*?\`\`\`', ' ', 'g');
  t := regexp_replace(t, '</?(br|div|p|li|ul|ol)[^>]*>', ' ', 'g');
  t := regexp_replace(t, '</?[a-z][^>]*>', '', 'g');
  t := regexp_replace(t, '&[a-z]+;|&#[0-9]+;', ' ', 'g');
  plain := regexp_replace(t, '[0-9]', '', 'g');
  t := regexp_replace(t, '(^|[^a-z0-9])[0-9]+(?![a-z0-9])', '\\1', 'g');
  t := regexp_replace(t, '([a-z0-9])@(?=[a-z0-9])', '\\1a', 'g');
  t := regexp_replace(t, '([a-z])!(?=[a-z])', '\\1i', 'g');
  t := translate(t, '${LOOKALIKES[0]}', '${LOOKALIKES[1]}');
  result := t || ' 0 ' || regexp_replace(t, ${q("([a-z])[.,'’*~|/+-]+(?=[a-z])")}, '\\1', 'g') || ' 0 ' || plain || ' 0 ' || raw;
  FOR part IN SELECT m[1] FROM regexp_matches(t, '((?:^|[^a-z0-9])[a-z](?:[ .*-]+[a-z](?![a-z0-9])){3,})', 'g') m LOOP
    result := result || ' 0 ' || regexp_replace(part, '[^a-z]', '', 'g');
  END LOOP;
  IF t ~ '[a-z][*#%•]+[a-z]' THEN
    FOREACH part IN ARRAY ARRAY['a', 'i', 'u', 'o', 'e'] LOOP
      result := result || ' 0 ' || regexp_replace(t, '([a-z])[*#%•]+(?=[a-z])', '\\1' || part, 'g');
    END LOOP;
  END IF;
  RETURN regexp_replace(result, ${q(RULES.fine)}, ' ', 'g');
END;
$$;

-- 3. The check itself ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.has_blocked_words(txt text) RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  t text;
  latin text;
  other text;
BEGIN
  IF COALESCE(txt, '') = '' THEN RETURN false; END IF;
  t := public.word_forms(txt);
  IF t ~ ${q(RULES.latin)}
     OR t ~ ${q(RULES.anywhere)}
     OR t ~ ${q(RULES.hindi)}
     OR t ~ '(^|[^a-z0-9])f([*]{2,}(k|ing|er)|[*]{3,})(?![a-z0-9*])|🖕' THEN
    RETURN true;
  END IF;
  -- The list reviewers can change. Not for words inside code.
  t := public.word_forms(regexp_replace(txt, '\`\`\`.*?\`\`\`', ' ', 'g'));
  SELECT string_agg(regexp_replace(regexp_replace(translate(word, '013457', 'oieast'), '([a-z])', '\\1+', 'g'), '\\s+', '[^a-z0-9]+', 'g'), '|') INTO latin
    FROM public.moderation_words WHERE word ~ '^[a-z0-9 ]+$';
  SELECT string_agg(regexp_replace(replace(normalize(word, NFKD), 'ँ', 'ं'), '\\u093c', '', 'g'), '|') INTO other
    FROM public.moderation_words WHERE word !~ '^[a-z0-9 ]+$';
  RETURN (latin IS NOT NULL AND t ~ ('(^|[^a-z0-9])(' || latin || ')s?(?![a-z0-9])'))
      OR (other IS NOT NULL AND t ~ ('(^|[^\\u0900-\\u097F])(' || other || ')([^\\u0900-\\u097F]|$)'));
END;
$$;
REVOKE ALL ON FUNCTION public.word_forms(text), public.has_blocked_words(text) FROM PUBLIC, anon, authenticated;

-- 4. What was posted before these rules ------------------------------------------------------------
-- Hidden, not deleted, and never again after a reviewer decided to keep it
UPDATE public.posts SET hidden_at = now() WHERE hidden_at IS NULL AND reviewed_at IS NULL AND public.has_blocked_words(content);
UPDATE public.comments SET hidden_at = now() WHERE hidden_at IS NULL AND reviewed_at IS NULL AND public.has_blocked_words(content);

COMMIT;
NOTIFY pgrst, 'reload schema';
`
if (process.argv[1]?.endsWith("word-check-sql.mjs")) { fs.writeFileSync(file, sql); console.log("wrote", path.basename(file), sql.length, "characters") }
