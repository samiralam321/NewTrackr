import type { SupabaseClient } from "@supabase/supabase-js"

const EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg", "image/jpg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif",
  "application/octet-stream": "bin", // a locked chat photo (lib/secret-chat.ts)
  "application/pdf": "pdf", "application/msword": "doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
}

/**
 * Uploads a file and returns its link. The name is random, so nobody can guess the link of a chat photo or a resume,
 * and starts with the owner's id, which the database checks (migrations/20261226_security_v3.sql).
 * `size` ("800x600") goes into the name of photos whose place has to be there before they load.
 */
export async function uploadFile(supabase: SupabaseClient, bucket: "post_images" | "avatars" | "resumes" | "chat_files", owner: string, file: Blob, inChat = false, size = "") {
  const extension = EXTENSIONS[file.type.toLowerCase()]
  if (!extension) throw new Error("photo_invalid")
  const name = `${inChat ? "chat-" : ""}${owner}-${crypto.randomUUID()}${size && `-${size}`}.${extension}`
  const { error } = await supabase.storage.from(bucket).upload(name, file, { contentType: file.type, cacheControl: "31536000" })
  if (error) throw /row-level security/i.test(error.message) ? new Error("upload_limit") : error
  return supabase.storage.from(bucket).getPublicUrl(name).data.publicUrl
}
