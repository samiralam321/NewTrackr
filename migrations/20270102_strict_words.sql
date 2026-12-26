-- ==============================================================================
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
  t := regexp_replace(t, '[\u0300-\u036f\u093c\u00ad\u200b-\u200f\u2060\ufe00-\ufe0f\ufeff]', '', 'g');
  t := replace(replace(replace(replace(t, 'ँ', 'ं'), 'ण्ड', 'ंड'), 'न्ड', 'ंड'), '_', ' ');
  t := regexp_replace(t, '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}', ' ', 'g');
  raw := translate(t, '<>', '  ');
  t := regexp_replace(t, '```.*?```', ' ', 'g');
  t := regexp_replace(t, '</?(br|div|p|li|ul|ol)[^>]*>', ' ', 'g');
  t := regexp_replace(t, '</?[a-z][^>]*>', '', 'g');
  t := regexp_replace(t, '&[a-z]+;|&#[0-9]+;', ' ', 'g');
  plain := regexp_replace(t, '[0-9]', '', 'g');
  t := regexp_replace(t, '(^|[^a-z0-9])[0-9]+(?![a-z0-9])', '\1', 'g');
  t := regexp_replace(t, '([a-z0-9])@(?=[a-z0-9])', '\1a', 'g');
  t := regexp_replace(t, '([a-z])!(?=[a-z])', '\1i', 'g');
  t := translate(t, 'асеорхуіѕԁαοε013457$', 'aceopxyisdaoeoieasts');
  result := t || ' 0 ' || regexp_replace(t, $re$([a-z])[.,'’*~|/+-]+(?=[a-z])$re$, '\1', 'g') || ' 0 ' || plain || ' 0 ' || raw;
  FOR part IN SELECT m[1] FROM regexp_matches(t, '((?:^|[^a-z0-9])[a-z](?:[ .*-]+[a-z](?![a-z0-9])){3,})', 'g') m LOOP
    result := result || ' 0 ' || regexp_replace(part, '[^a-z]', '', 'g');
  END LOOP;
  IF t ~ '[a-z][*#%•]+[a-z]' THEN
    FOREACH part IN ARRAY ARRAY['a', 'i', 'u', 'o', 'e'] LOOP
      result := result || ' 0 ' || regexp_replace(t, '([a-z])[*#%•]+(?=[a-z])', '\1' || part, 'g');
    END LOOP;
  END IF;
  RETURN regexp_replace(result, $re$(^|[^a-z0-9])(moby[^a-z0-9]+dick|dick[^a-z0-9]+(smith|cheney|van[^a-z0-9]+dyke|johnson)|philip[^a-z0-9]+k[^a-z0-9]+dick|(cum|summa|magna)[^a-z0-9]+laude|niki[^a-z0-9]+lauda|lund[^a-z0-9]+(university|universitet|sweden)|(university[^a-z0-9]+of|at|in)[^a-z0-9]+lund)(?![a-z0-9])$re$, ' ', 'g');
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
  IF t ~ $re$(^|[^a-z0-9])((m+o+t+h+e+r+[^a-z0-9]{0,4}|m+u+t+h+a+[^a-z0-9]{0,4})?f+u+[ck]*k+(i+n+g+|i+n+|e+r+s*|e+d+|s+|u+|y+o+u+|o+f+f+|a+l+l+|b+o+y+|f+a+c+e+|h+e+a+d+)?|f+c+k+(i+n+g+|i+n+|e+r+s*|e+d+|u+|y+o+u+|o+f+f+)?|f+u+c+|f+u+q+|f+c+u+k+(i+n+g+)?|p+h+u+c+k+(i+n+g+)?|f+k+n+|s+t+f+u+|g+t+f+o+|m+o+t+h+e+r+f+|(s+o+n+[^a-z0-9]+o+f+[^a-z0-9]+a+[^a-z0-9]+)?b+[iy]+a*t+c+h+(e+s+|y+|i+n+g+|a+s+s+|a+)?|b+t+c+h+|b+i+a+t+c+h+|a+[sz]+[sz]+[^a-z0-9]{0,4}h+o+l+e+s*|a+r+s+e+[^a-z0-9]{0,4}h+o+l+e+s*|(d+u+m+b+|j+a+c+k+|d+i+p+)[^a-z0-9]{0,4}(a+s+s+|s+h+i+t+)|(a+p+e+|b+u+l+l+|h+o+r+s+e+|h+o+l+y+|p+i+e+c+e+[^a-z0-9]+o+f+)?[^a-z0-9]{0,4}s+h+i+t+(s+|t+y+|t+e+r+|h+e+a+d+|h+e+a+d+s+|h+o+l+e+|s+h+o+w+|b+a+g+|b+l+i+m+p+)?|b+a+s+t+a+r+d+(s+|o+)?|a+s+s+(m+u+n+c+h+|h+a+t+|w+i+p+e+|l+i+c+k+|l+i+c+k+e+r+|f+u+c+k+)|(s+m+a+r+t+|l+a+z+y+|f+a+t+|b+i+g+|m+y+|y+o+u+r+|u+r+|h+i+s+|h+e+r+)[^a-z0-9]+a+s+s+|b+u+t+t+[^a-z0-9]{0,4}(h+o+l+e+|h+o+l+e+s+|p+l+u+g+|c+h+e+e+k+s+|f+u+c+k+)|b+u+n+g+[^a-z0-9]{0,4}h+o+l+e+|b+o+l+l+o+c+k+s+|p+i+s+s+[^a-z0-9]+o+f+f+|w+a+n+k+|t+o+s+s+e+r+|d+i+c+k+s*|c+o+c+k+s*|c+l+i+t+s*|a+n+a+l+|b+o+n+e+r+s*|j+i+z+z+|b+u+k+k+a+k+e+|b+d+s+m+|b+o+n+d+a+g+e+|c+a+m+e+l+[^a-z0-9]+t+o+e+|c+a+m+[^a-z0-9]{0,4}(g+i+r+l+|s+l+u+t+|w+h+o+r+e+)s*|c+i+r+c+l+e+[^a-z0-9]{0,4}j+e+r+k+|(c+u+n+n+i+|a+n+i+)l+i+n+g+u+s+|f+e+l+l+a+t+i+o+|c+u+m+m+i+n+g+|c+u+m+[^a-z0-9]+(o+n+|i+n+|i+n+s+i+d+e+)[^a-z0-9]+(m+y+|y+o+u+r+|h+e+r+|m+e+|y+o+u+)|d+o+g+(g+y+|g+i+e+|y+)[^a-z0-9]{0,4}s+t+y+l+e+|d+o+u+b+l+e+[^a-z0-9]+p+e+n+e+t+r+a+t+i+o+n+|d+r+y+[^a-z0-9]+h+u+m+p+(i+n+g+)?|f+i+n+g+e+r+[^a-z0-9]{0,4}b+a+n+g+|f+i+s+t+i+n+g+|f+o+o+t+[^a-z0-9]+f+e+t+i+s+h+|f+e+m+[^a-z0-9]{0,4}d+o+m+|f+u+t+a+n+a+r+i+|g+o+l+d+e+n+[^a-z0-9]+s+h+o+w+e+r+s*|g+o+a+t+s+e+|h+o+o+k+e+r+s*|i+n+c+e+s+t+|j+a+c+k+[^a-z0-9]+o+f+f+|j+e+r+k+[^a-z0-9]{0,4}o+f+f+|j+a+i+l+[^a-z0-9]{0,4}b+a+i+t+|p+t+h+c+|o+r+g+y+|o+r+g+i+e+s+|o+r+g+a+s+m+s*|p+a+n+t+(y+|i+e+s+)|r+i+m+m+i+n+g+|s+h+e+[^a-z0-9]{0,4}m+a+l+e+|s+o+d+o+m+(y+|i+z+e+)|s+t+r+a+p+[^a-z0-9]{0,4}o+n+|s+t+r+i+p+[^a-z0-9]+c+l+u+b+|t+h+r+e+e+s+o+m+e+|t+i+t+s+|t+i+t+t+(y+|i+e+s+)|t+o+p+l+e+s+s+|u+p+s+k+i+r+t+|v+o+y+e+u+r+|n+y+m+p+h+o+(m+a+n+i+a+|m+a+n+i+a+c+)?|e+c+c+h+i+|y+a+o+i+|b+i+m+b+o+s*|b+u+s+t+y+|a+u+t+o+[^a-z0-9]{0,4}e+r+o+t+i+c+|e+r+o+t+i+c+a*|b+e*a*s+t+i+a+l+i+t+y+|b+l+u+m+p+k+i+n+|b+u+l+l+d+y+k+e+|c+a+r+p+e+t+[^a-z0-9]{0,4}m+u+n+c+h+e+r+|c+o+r+n+h+o+l+e+|d+i+r+t+y+[^a-z0-9]+s+a+n+c+h+e+z+|d+o+m+i+n+a+t+r+i+x+|f+e+l+c+h+(i+n+g+)?|f+u+d+g+e+[^a-z0-9]{0,4}p+a+c+k+e+r+|h+u+m+p+i+n+g+|j+i+g+g*e+r+b+o+o+|k+i+n+k+y+|m+u+f+f+[^a-z0-9]{0,4}d+i+v+(e+r+|i+n+g+)|n+a+m+b+l+a+|p+o+o+n+[^a-z0-9]{0,4}t+a+n+g+|p+u+n+a+n+y+|q+u+e+e+f+|s+c+h+l+o+n+g+|s+h+o+t+a+|s+p+l+o+o+g+e+|s+p+o+o+g+e+|s+m+u+t+|s+p+r+e+a+d+[^a-z0-9]+l+e+g+s+|t+u+b+[^a-z0-9]{0,4}g+i+r+l+|z+o+o+p+h+i+l+i+a+|t+w+o+[^a-z0-9]+g+i+r+l+s+[^a-z0-9]+o+n+e+[^a-z0-9]+c+u+p+|o+n+e+[^a-z0-9]+c+u+p+[^a-z0-9]+t+w+o+[^a-z0-9]+g+i+r+l+s+|n+s+f+w+|b+o+o+t+y+[^a-z0-9]+c+a+l+l+|b+i+g+[^a-z0-9]+b+r+e+a+s+t+s+|b+a+r+e+l+y+[^a-z0-9]+l+e+g+a+l+|r+e+v+e+r+s+e+[^a-z0-9]+c+o+w+g+i+r+l+|t+e+a+[^a-z0-9]+b+a+g+g+i+n+g+|y+i+f+f+y+|v+o+y+e+u+r+w+e+b+|m+o+u+n+d+[^a-z0-9]+o+f+[^a-z0-9]+v+e+n+u+s+|w+e+t+b+a+c+k+s*|t+r+a+n+n+(y+|i+e+s+)|(r+a+g+|t+o+w+e+l+)[^a-z0-9]{0,4}h+e+a+d+s*|k+i+k+e+s*|s+p+i+c+s*|c+o+o+n+s*|n+i+g+[^a-z0-9]{0,4}n+o+g+s*|b+e+a+n+e+r+s*|d+a+r+k+i+e+s+|j+i+g+g*a+b+o+o+|s+l+a+n+t+[^a-z0-9]{0,4}e+y+e+|w+h+i+t+e+[^a-z0-9]+p+o+w+e+r+|c+h+i+n+k+(s+|i+|i+s+|y+|i+e+s+)?|p+a+k(?!k)i+s+|p+a+k(?!k)i+[^a-z0-9]+(b+a+s+t+a+r+d+|t+e+r+r+o+r+i+s+t+|d+o+g+)s*|c+u+n+t+[a-z]*|t+w+a+t+s*|w+a+n+k+e+r+s*|w+h+o+r+e+s*|s+l+u+t+s*|s+l+u+t+t+y+|p+u+s+s+(y+|i+e+s+)|d+i+c+k+[^a-z0-9]{0,4}(h+e+a+d+|f+a+c+e+|s+u+c+k+e+r+s*)|c+o+c+k+[^a-z0-9]{0,4}s+u+c+k+e+r+s*|(s+u+c+k+|l+i+c+k+|r+i+d+e+|m+y+|y+o+u+r+|u+r+|b+i+g+|h+u+g+e+|s+m+a+l+l+|t+i+n+y+)[^a-z0-9]+(m+y+[^a-z0-9]+|y+o+u+r+[^a-z0-9]+|u+r+[^a-z0-9]+)?(d+i+c+k+|c+o+c+k+|p+e+n+i+s+|v+a+g+i+n+a+)s*|s+u+c+k+[^a-z0-9]+m+y+[^a-z0-9]+b+a+l+l+s+|n+i+g+g+(a+|e+r+)(s+|z+)?|f+a+g+g+[oi]+t+(s+)?|k+i+l+l+[^a-z0-9]+(y+o+u+r+|u+r+) ?s+e+l+f+|k+y+s+|h+a+n+g+[^a-z0-9]+(y+o+u+r+|u+r+)s+e+l+f+|(i+|w+e+)[^a-z0-9]+(w+i+l+l+|w+i+l+|l+l+|a+m+[^a-z0-9]+g+o+i+n+g+[^a-z0-9]+t+o+|a+m+[^a-z0-9]+g+o+n+n+a+|m+[^a-z0-9]+g+o+n+n+a+)[^a-z0-9]+(k+i+l+l+|r+a+p+e+|m+u+r+d+e+r+)[^a-z0-9]+(y+o+u+|u+|u+r+|y+o+u+r+|h+e+r+|h+i+m+)|(r+a+p+e+|r+a+p+i+n+g+)[^a-z0-9]+(y+o+u+|u+|h+e+r+|h+i+m+|t+h+e+m+)|(s+h+o+u+l+d+|m+u+s+t+)[^a-z0-9]+b+e+[^a-z0-9]+r+a+p+e+d+|p+o+r+n+(o+|s+|h+u+b+|s+t+a+r+|s+t+a+r+s+|s+i+t+e+|s+i+t+e+s+|o+g+r+a+p+h+y+|o+g+r+a+p+h+i+c+)?|x+n+x+x+|x+v+i+d+e+o+s*|x+h+a+m+s+t+e+r+|r+e+d+t+u+b+e+|y+o+u+p+o+r+n+|b+r+a+z+z+e+r+s+|o+n+l+y+f+a+n+s+|c+h+a+t+u+r+b+a+t+e+|h+e+n+t+a+i+|c+h+i+l+d+[^a-z0-9]+p+o+r+n+|c+p+[^a-z0-9]+l+i+n+k+s+|(b+l+o+w+|h+a+n+d+|r+i+m+|f+o+o+t+)[^a-z0-9]{0,4}j+o+b+s*|c+u+m+[^a-z0-9]{0,4}s+h+o+t+s*|c+r+e+a+m+p+i+e+|d+e+e+p+[^a-z0-9]{0,4}t+h+r+o+a+t+|g+a+n+g+[^a-z0-9]{0,4}b+a+n+g+|m+i+l+f+s*|d+i+l+d+o+s*|h+o+r+n+y+|b+o+o+b+s+|b+o+o+b+i+e+s+|s+e+x+t+i+n+g+|(s+e+n+d+|s+h+a+r+e+|s+h+o+w+|p+o+s+t+|w+a+n+t+|l+e+a+k+e+d*|y+o+u+r+|u+r+|h+e+r+)[^a-z0-9]+(m+e+[^a-z0-9]+|u+s+[^a-z0-9]+)?(y+o+u+r+[^a-z0-9]+|u+r+[^a-z0-9]+|s+o+m+e+[^a-z0-9]+|h+e+r+[^a-z0-9]+)?n+u+d+e+s*|n+u+d+e+[^a-z0-9]+(p+i+c+|p+i+c+s+|p+h+o+t+o+|p+h+o+t+o+s+|i+m+a+g+e+|i+m+a+g+e+s+|v+i+d+e+o+|v+i+d+e+o+s+|g+i+r+l+s*|s+e+l+f+i+e+s*)|n+u+d+e+s+|(g+r+o+u+p+|g+a+y+|l+i+v+e+|p+h+o+n+e+|a+n+a+l+|o+r+a+l+|d+e+s+i+) ?s+e+x+|s+e+x+[^a-z0-9]{0,4}(v+i+d+e+o+s*|c+h+a+t+s*|t+a+p+e+s*|c+a+l+l+s*|c+a+m+|c+l+i+p+s*|s+t+o+r+y+|s+t+o+r+i+e+s+|t+o+y+s*|s+e+r+v+i+c+e+s*)|s+e+x+y+[^a-z0-9]+(v+i+d+e+o+s*|p+h+o+t+o+s*|p+i+c+s*|g+i+r+l+s*|b+h+a+b+h+i+|a+u+n+t+y+)|(w+a+n+t+|w+a+n+n+a+|l+e+t+[^a-z0-9]+u+s+|l+e+t+s+)[^a-z0-9]+(t+o+[^a-z0-9]+)?(h+a+v+e+[^a-z0-9]+)?s+e+x+|(h+o+t+|d+e+s+i+)[^a-z0-9]+(b+h+a+b+h+i+|a+u+n+t+y+)|(l+e+a+k+e+d+|v+i+r+a+l+|d+e+s+i+)[^a-z0-9]+m+m+s+|c+a+l+l+[^a-z0-9]{0,4}g+i+r+l+s*|e+s+c+o+r+t+[^a-z0-9]+(s+e+r+v+i+c+e+s*|g+i+r+l+s*)|m+a*d+h*[aeiu]*r+[aeiu]*[^a-z0-9]{0,4}c+h+[ou]+d+(h+|a+|e+|o+|o+n+|i+|u+|s+|n+e+|n+i+)?|m+a*d+h*[aeiu]*r*[aeiu]*c+h+[ou]+d+(h+|a+|e+|o+|o+n+|i+|u+|s+|n+e+|n+i+)?|m+d+r+c+h+d+|m+a+d+a+r+[^a-z0-9]{0,4}j+[aou]+[dt]+|(b+a*e*h+[aei]*n+|b+e+n+|b+a+n+|b+h*n+|p+e+n+|b+h+a+i+n+)[aeo]*[^a-z0-9]{0,4}c+h+[ou]+d+(h+|a+|e+|o+|o+n+|i+|u+|s+|n+e+|n+i+)?|(b+h*e+n+|b+e+h+e+n+|b+a+h+e+n+|b+h+a+i+n+|p+e+n+|b+a+n+)c+h+o+|b+e+t+i+[^a-z0-9]{0,4}c+h+o+d+|b+h*[ou]+s+a*d+[iy]*(k+|k+e+|k+a+|k+i+|a+|e+|i+|o+|u+|w+a+l+[aei]+|k+a+y+|k+e+y+)|b+h*s+d+[iy]*k+[aeiy]*|b+h+[ou]+s+a*d+(a+|e+|i+|o+)?[^a-z0-9]{0,4}(k+[aeiy]+|w+a+l+[aei]+)|b+h+[ou]+s+d+[a-z]*|b+h+o+s+a+d+|b+h+o*n*s+r+i+[^a-z0-9]{0,4}k+[aeiy]+|b+h+o+n*s+[dr]+i+w+a+l+[aei]+|b+k+l+|b+a+k+l+[ou]+l+|c+h(?!h)(u+|o+o+)t(?!t)(i+|y+|i+y+)[aeo]+(p+a+|p+a+n+t+i+|s+|o+n+)?|c+h+(u+|o+o+)t+m+a+r+(i+|i+y+a+|i+k+e+|i+k+a+)?|c+h(?!h)(u+|o+o+)t(?!t)(a+d+|i+y+a+d+)|c+h(?!h)(u+|o+o+)t(?!t)(?! *(g+a+|g+y+|g+i+|j+a+|r+a+|r+h+|n+a+|n+e+|p+a+|c+h+|h+u+|d+i+|t+i+|s+i+))|c+h+u+d+a+i+(k+h+a+n+a+|b+a+a+z+)?|c+h+o+d+a+i+|c+h+u+d+a+a+p+|t+u+[^a-z0-9]+c+h+u+d+a+|c+h+o+d+u+[^a-z0-9]+(b+h+a+g+a+t+|h+a+i+|s+a+a*l+[ae]+)|c+h+o+d+e+(l+a+|r+a+)|c+h+o+d+r+a+|m+a+c+h+u+d+i+|c+h+u+d+(w+a+|w+a+n+a+|w+a+n+e+|w+a+l+e+|a+k+k+a+d+|a+k+a+d+|a+s+i+|e+n+g+e+|u+n+g+a+)|c+h+u+d+[^a-z0-9]+(g+a+|g+y+|g+i+|j+a+|l+e+)[a-z]*|(m+a+|b+h*e*h+e*n+|g+a+n+d+|g+a+a+n+d+) ?(k+o+[^a-z0-9]+)?[^a-z0-9]{0,4}c+h+o+d+[a-z]*|t+u+j*h*e+[^a-z0-9]+c+h+o+d+(u+|u+n+g+a+|e+n+g+e+)|g+a+n+d+(u+|o+|o+o+)?|g+a+a+n+d+(?!h+)[a-z]*|g+a+n+d+(m+a+r+|m+a+s+|f+a+|p+h+a+|k+a+t+|n+a+t+|p+a+i+|c+h+o+d+)[a-z]*|g+a+a*n+d+[^a-z0-9]+(m+a+|m+e+|p+e+|f+a+|p+h+a+)[a-z]*|l+(a+|o+)[uvw]+d+(a+|e+|o+|u+|i+|o+n+|i+y+a+)|l+o+d+a+|l+o+d+u+|l+u+n+d+u*[^a-z0-9]{0,4}(l+e+|l+o+|p+e+|p+a+r+|c+h+u+s+|c+h+o+o+s+|c+h+o+o+t+|k+h+a+d+a+|k+h+o+r+|f+a+k+i+r+)[a-z]*|l+u+n+d+(t+o+p+i+|u+r+e+|o+o+s+|u+|b+a+a+z+)|(m+e+r+a+|m+e+r+e+|t+e+r+a+|t+e+r+e+|u+s+k+a+|a+p+n+a+|s+a+b+k+a+)[^a-z0-9]+(l+u+n+d+|l+a+u+d+a+|l+o+d+a+)|l+u+n+d+|(b+h*e*h+e*n+|m+a+|m+a+a+) ?k+[aei]+[^a-z0-9]{0,4}(l+o+d+|l+o+[uvw]+d+|l+a+[uvw]+d+)[aeiou]+|b+a+a*k+[^a-z0-9]{0,4}c+h+[ou]+d+(i+|e+|u+|a+)?|r+a+a+n+d+[a-z]*|r+u+n+d+i+|r+a+n+d+a+a+p+|r+[au]+n+d+[iy]+(y+a+|y+o+|y+o+n+|k+h+a+n+a+|b+a+a+z+|b+a+z+|b+a+z+i+|r+o+n+a+|s+)?|r+a+n+d+(w+a+|w+e+|i+k+h+a+n+a+)|r+a+n+d+[^a-z0-9]+k+[iey]+[^a-z0-9]+(a+u+l+a+d+|o+l+a+d+|b+a+c+c+h*[ae]+)|j+h+a+a+n+t+(u+|o+|e+|a+)?|j+h+a+n+t+(u+|o+|e+|a+|e+n+|e+i+n+)?|j+h+a+a+t+(u+|o+|e+|o+n+)?|j+h+a+t+u+|h+a+r+a+m+(i+|i+o+|i+y+o+|z+a+d+[aei]+|j+a+d+[aei]+|k+h+o+r+|k+h*o+r+[aeio]*|i+p+a+n+|i+p+a+n+a+)|k+a+m+[ie]+n+(a+|e+|e+y+|o+n+|a+p+a+n+|e+p+a+n+)|k+u+t+[aei]+(y+a+)?[^a-z0-9]+(s+a+l+[aei]+|k+a+m+i+n+[ae]+|h+a+r+a+m+i+)|(s+a+a*l+[aei]+|a+b+e+|o+y+e+)[^a-z0-9]+(k+u+t+[aei]+|k+u+t+i+y+a+|s+u+a+r+)|(k+u+t+[aeiy]+|s+u+a+r+|s+o+o+a+r+|s+u+w+a+r+|g+a+d+h+e+)[^a-z0-9]+k+[iey]+[^a-z0-9]+(a+u+l+a+a*d+|o+l+a+a*d+|j+a+a*t+|p+i+l+[ae]+)|k+u+t+[iy]+a+|s+u+a+r+|s+u+w+a+r+|s+o+o+w*e+r+|b+a+k+l+a+n+d+|b+h+o+o*t+n+i+[^a-z0-9]+k+[aeiy]+|b+h+a+n+g+i+|c+h+o+o+c+h+(i+|e+|i+y+a+|i+y+a+n+)|c+h+u+c+h+(i+|e+|i+y+a+|i+y+a+n+)|g+h*a+s+h+t+i+|g+h+a+s+t+i+|m+u+t+h*t+h+a+l+|t+a+t+t+[ei]+|t+h+a+r+a*k+i+|t+h+a+r+a+k+|p+u+c+c+h+i+|n+a+j+a+y+a+z+[^a-z0-9]+(a+u+l+a+a*d+|p+a+i+d+a+)[a-z]*|m+u+h+[^a-z0-9]+m+e+(i+|n+|i+n+)?[^a-z0-9]+l+e+(l+e+)?|m+u+l+[aei]+[^a-z0-9]{0,4}k+a+t+u+[aei]+|k+a+t+u+[ae]+|m+u+l+[aei]+[^a-z0-9]{0,4}k+e+[^a-z0-9]{0,4}b+a+a+l+|(m+o+m+e+d+a+n+|m+u+s+a+l+m+a+n+)[^a-z0-9]{0,4}k+a+t+u+[ae]+|b+h+[ae]+n*d+h*[wv]+[aeiou]+|c+h+h*i+n+a+l+|b+e+t+i+c+h+o+d+|m+u+t+h+[^a-z0-9]+(m+a+r+|m+a+a+r+)[a-z]*|p+h+u+d+[iy]+|f+u+d+d+[iy]+|t+e+r+[iey]+[^a-z0-9]+(m+a+|m+a+a+|m+a+a+n+|b+e+h+e*n+|b+h*e*h+e+n+|b+a+h+a+n+)[^a-z0-9]+k+[aiey]+([^a-z0-9]+(c+h+u+|c+h+o+|b+h+o+|s+a+l+|s+a+a+|g+a+n+d+|g+a+a+n+d+)[a-z]*|[^a-z0-9]+a*a+n+k+h+|(?! *[a-z]+))|(m+a+|m+a+a+|b+e+h+e+n+|b+h+e+n+)[^a-z0-9]+[^a-z0-9]{0,4}c+h+u+d+(a+|w+|v+|g+|n+|e+)[a-z]*|t+m+k+[cb]+|m+k+c+|m+c+[^a-z0-9]+b+c+|b+c+[^a-z0-9]+m+c+|(a+b+e+|o+y+e+|s+a+a*l+[ae]+|t+e+r+i+|k+y+a+|y+a+a+r+|y+a+r+|b+h+a+i+|t+u+|h+a+i+)[^a-z0-9]+b+c+|(a+b+e+|o+y+e+|s+a+a*l+[ae]+)[^a-z0-9]+m+c+|b+c+[^a-z0-9]+(k+y+a+|t+u+|t+e+r+e+|t+e+r+i+|a+b+e+|s+a+a*l+[ae]+|y+a+a+r+|y+a+r+|c+h+u+p+|k+a+u+n+))(?![a-z0-9])$re$
     OR t ~ $re$f+u+c+k+|m+o+t+h+e+r+f+u+c+|m+a+d+a+r+c+h(?!h)[ou]+d+|b+(e+h+|h+)[ea]*n+c+h(?!h)[ou]+d+|b+a+h+e+n+c+h(?!h)[ou]+d+|b+h+o+s+d+[ik]+|c+h(?!h)u+t(?!t)i+y+[ae]+(?!n+)|(b+a+l+|b+h+a+i+|b+a+c+h+[aei]+|b+o+s+a+d+|b+h+o+s+a+d+|b+u+m+|b+h+a+g+a+t+|f+a+k+e+e+r+|p+a+r+i+|p+a+t+i+|b+i+w+i+|k+h+a+n+d+a+n+|m+a+d+h+a+v+|b+e+t+i+|d+i+d+i+)c+h+o+d+|c+h+u+d+a+i+(?!l+|p+)|p+o+r+n+h+u+b+|x+v+i+d+e+o+s+|a+[s]+[s]+h+o+l+e+$re$
     OR t ~ $re$(^|[^ऀ-ॿ])(मा?दर ?च[ोौु][दत]|(बहन|बहिन|बेहन|बहेन|भेन|भैन|बेन|भहन) ?(के ?ल|च[ोौु]द|चो([^ऀ-ॿ]|$))|भ[ोौु]स[िीा]?ड|भोसरी ?के|च[ुू]त[िी]य|च[ुू]त(ड|मार|([^ऀ-ॿ]|$))|गांड([ूुोमफ]|([^ऀ-ॿ]|$))|लंड([^ऀ-ॿ]|$)|ल[ोौ]ड[ाेू]([^ऀ-ॿ]|$)|लवड[ाेू]|रंड[ीि]|झां?ट[ूुोे]?([^ऀ-ॿ]|$)|हराम(ी|ि|जा|जद|खो)|कमीन[ाेो]|भड[वु][ाेएआ]|छिना?ल([^ऀ-ॿ]|$)|चोद|चुद(ा|व|ने|ी|ेग|ते|ती)|(कुत्ते|सूअर|सुअर|गधे) (की औलाद|के पिल्ल)|साल[ाेी] (कुत्त|सूअर|सुअर)|(मां|मा) ?(की|के) ?(चूत|चुत|भोस)|तेरी (मां|मा|बहन) (की|का|के)( आंख([^ऀ-ॿ]|$)|[^ऀ-ॿ ]| *$| *[^ऀ-ॿ ])|फुद्दी|मुठ मार|पोर्न|सेक्सी? (वीडियो|विडियो|फोटो|चैट)|नंगी (फोटो|तस्वीर|वीडियो|विडियो|लडकी|पिक)|फक ?(यू|ऑफ)|फकिंग|बास्टर्ड)$re$
     OR t ~ '(^|[^a-z0-9])f([*]{2,}(k|ing|er)|[*]{3,})(?![a-z0-9*])|🖕' THEN
    RETURN true;
  END IF;
  -- The list reviewers can change. Not for words inside code.
  t := public.word_forms(regexp_replace(txt, '```.*?```', ' ', 'g'));
  SELECT string_agg(regexp_replace(regexp_replace(translate(word, '013457', 'oieast'), '([a-z])', '\1+', 'g'), '\s+', '[^a-z0-9]+', 'g'), '|') INTO latin
    FROM public.moderation_words WHERE word ~ '^[a-z0-9 ]+$';
  SELECT string_agg(regexp_replace(replace(normalize(word, NFKD), 'ँ', 'ं'), '\u093c', '', 'g'), '|') INTO other
    FROM public.moderation_words WHERE word !~ '^[a-z0-9 ]+$';
  RETURN (latin IS NOT NULL AND t ~ ('(^|[^a-z0-9])(' || latin || ')s?(?![a-z0-9])'))
      OR (other IS NOT NULL AND t ~ ('(^|[^\u0900-\u097F])(' || other || ')([^\u0900-\u097F]|$)'));
END;
$$;
REVOKE ALL ON FUNCTION public.word_forms(text), public.has_blocked_words(text) FROM PUBLIC, anon, authenticated;

-- 4. What was posted before these rules ------------------------------------------------------------
-- Hidden, not deleted, and never again after a reviewer decided to keep it
UPDATE public.posts SET hidden_at = now() WHERE hidden_at IS NULL AND reviewed_at IS NULL AND public.has_blocked_words(content);
UPDATE public.comments SET hidden_at = now() WHERE hidden_at IS NULL AND reviewed_at IS NULL AND public.has_blocked_words(content);

COMMIT;
NOTIFY pgrst, 'reload schema';
