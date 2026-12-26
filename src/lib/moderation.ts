/** What to tell someone when the database refused something (migrations/20261224_moderation.sql) */
const REASONS: Record<string, string> = {
  blocked_words: "This has abusive or sexual words, so it can't be shared here. Change them and try again.",
  account_suspended: "Your account is suspended for now, so you can't post, comment or message.",
  blocked_user: "You can't do that. One of you has blocked the other.",
  post_rate_limit: "You're posting very fast. Wait a minute and try again.",
  post_duplicate: "You already posted this.",
  message_rate_limit: "You're sending messages very fast. Wait a minute and try again.",
  message_spam: "You've sent this same message to several people. Write something different.",
  report_rate_limit: "You've sent many reports today. Please try again tomorrow.",
  photo_slow: "Your photo is still being checked because the connection is slow. Wait a minute, then post again.",
  photo_unchecked: "We couldn't check this photo. Check your connection and try again.",
  photo_invalid: "This file isn't a picture we can use. Pick a JPG, PNG, WebP or GIF.",
  photo_moving: "This phone can't check moving pictures. Pick a normal photo.",
  photo_too_large: "This photo has too many pixels. Pick a smaller one.",
  upload_limit: "You've uploaded a lot today. Please try again later.",
  bad_link: "That picture or file link isn't allowed here.",
  too_fast: "You're doing that very fast. Wait a minute and try again.",
  photo_refused: "This photo looks like it has nudity or sexual content, so it can't be shared here. If that's wrong, try another photo.",
}

/** Throws "blocked_words" before anything is sent. If the rules can't be loaded, the database still checks. */
export async function checkWords(...texts: (string | null | undefined)[]) {
  const rules = await import("@/lib/word-check").catch(() => null)
  rules?.checkWords(...texts)
}

export function moderationMessage(err: unknown): string | null {
  const text = (err as { message?: string } | null)?.message || ""
  const key = Object.keys(REASONS).find(k => text.includes(k))
  return key ? REASONS[key] : null
}
