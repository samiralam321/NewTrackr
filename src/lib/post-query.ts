/**
 * How a post is loaded for a list. The database counts the likes and comments and says whether you are among the
 * likes; loading a row for every like of every post grew with each student who liked something.
 */
const AUTHOR = "profiles!posts_user_id_fkey(id, full_name, username, avatar_url, bio, college, consistency_score, last_post_date, streak)"

/** Use together with `.eq("mine.user_id", uid)`. Bookmarks: the database only ever returns your own. */
export const POST_SELECT = `*, ${AUTHOR}, likes(count), comments(count), mine:likes(user_id), bookmarks(user_id)`

/** Matches nobody, for a visitor who isn't signed in */
export const NOBODY = "00000000-0000-0000-0000-000000000000"

type Counted = { count: number }[] | null | undefined
type Loaded = { likes?: Counted; comments?: Counted; mine?: unknown[] | null; bookmarks?: { user_id: string }[] | null }

export const countOf = (rows: Counted) => rows?.[0]?.count ?? 0

export function postNumbers(p: Loaded, uid: string | null) {
  return {
    user_has_liked: !!p.mine?.length,
    user_has_bookmarked: (p.bookmarks || []).some(b => b.user_id === uid),
    likes_count: countOf(p.likes),
    comments_count: countOf(p.comments),
    bookmarks_count: (p.bookmarks || []).length,
  }
}
