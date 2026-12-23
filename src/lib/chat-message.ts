/** Messages sent through the Contact page arrive as one block of text; this takes it apart again. */
export function parseContact(content: string): { name: string; email: string; message: string } | null {
  const m = content.match(/^📬 \[Contact Admin \/ Creator Submission\]\s*From: (.*) \(([^()]*)\)\s*Message:\n?([\s\S]*)$/)
  return m ? { name: m[1], email: m[2] === "noreply@trackr.app" ? "" : m[2], message: m[3].trim() } : null
}

/** The photo in a message. Only files from this app's own storage: any other address would tell its owner who opened the chat. */
export function chatImage(content: string): string | null {
  if (!content.startsWith("[IMAGE]: ")) return null
  const url = content.slice(9).trim()
  return url.startsWith("blob:") || url.startsWith(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/`) ? url : null
}

/** Puts a message back where it was in time, after deleting it did not work */
export function restoreMessage<T extends Msg & { created_at: string }>(list: T[], m: T): T[] {
  if (list.some(x => x.id === m.id)) return list
  const at = list.findIndex(x => Date.parse(x.created_at) > Date.parse(m.created_at))
  return at < 0 ? [...list, m] : [...list.slice(0, at), m, ...list.slice(at)]
}

/** One line for the conversation list */
export function messagePreview(content: string) {
  if (content.startsWith("[IMAGE]: ")) return "Photo"
  return parseContact(content)?.message ?? content
}

type Msg = { id: string; sender_id: string; receiver_id: string; content: string; status?: string; client_id?: string }

/**
 * Adds a message that arrived live. The same message can come twice (once straight from the sender with a
 * temporary id, once from the database), so a match replaces the temporary copy instead of showing it again.
 */
export function mergeMessage<T extends Msg>(list: T[], incoming: T): T[] {
  if (list.some(m => m.id === incoming.id)) return list
  if (!incoming.id.startsWith("temp-")) {
    const isImage = incoming.content.startsWith("[IMAGE]: ")
    const i = list.findIndex(m =>
      m.id.startsWith("temp-") && m.status !== "error" && m.sender_id === incoming.sender_id && m.receiver_id === incoming.receiver_id &&
      (m.content === incoming.content || (isImage && m.content.startsWith("[IMAGE]: blob:"))))
    if (i >= 0) return list.map((m, j) => (j === i ? { ...incoming, status: "sent", client_id: m.client_id || m.id } : m))
  }
  return [...list, incoming]
}

/** The database's answer to a message we sent: swaps it in for the temporary copy, once. */
export function confirmMessage<T extends Msg>(list: T[], tempId: string, saved: T): T[] {
  const next = { ...saved, status: "sent", client_id: tempId }
  if (list.some(m => m.id === tempId)) return list.filter(m => m.id !== saved.id).map(m => (m.id === tempId ? next : m))
  return list
}

/** Messages that can be selected, and deleted, in one go */
export const MAX_PICKED = 100
