import "server-only"
import { createCipheriv, createDecipheriv, createECDH, createHash, createHmac, hkdfSync, randomBytes } from "node:crypto"
import { sendNotification } from "web-push"

/**
 * Phone notifications, the server's side. One setting switches them on: `PUSH_SECRET`, any long random text.
 * Everything else is worked out from it: the key pair phones know Trackr by, and the key that locks the address of each
 * phone before it goes into the database. Changing it turns notifications off on every phone until its owner opens
 * Trackr again.
 */

const secret = () => {
  const s = process.env.PUSH_SECRET?.trim()
  return s && s.length >= 24 ? s : null
}
const derive = (s: string, use: string) => Buffer.from(hkdfSync("sha256", s, "trackr-push", use, 32))

let made: { from: string; publicKey: string; privateKey: string; lock: Buffer } | null = null
function keys() {
  const s = secret()
  if (!s) return null
  if (made?.from !== s) {
    const d = derive(s, "vapid")
    const pair = createECDH("prime256v1")
    pair.setPrivateKey(d)
    made = { from: s, publicKey: pair.getPublicKey().toString("base64url"), privateKey: d.toString("base64url"), lock: derive(s, "devices") }
  }
  return made
}

export const pushKey = () => keys()?.publicKey ?? null

export type Subscription = { endpoint: string; keys: { p256dh: string; auth: string } }

/** Only the notification services of browsers. Anything else could make this server call an address of someone's choice. */
const SERVICES = [/^fcm\.googleapis\.com$/, /^jmt17\.google\.com$/, /^updates\.push\.services\.mozilla\.com$/, /(^|\.)push\.apple\.com$/, /(^|\.)notify\.windows\.com$/]
export function isPushService(endpoint: string): boolean {
  try {
    const url = new URL(endpoint)
    return url.protocol === "https:" && !url.port && !url.username && SERVICES.some(s => s.test(url.hostname))
  } catch { return false }
}

/** A phone's name in the database. The app works out the same one when you log out (lib/push/client.ts). */
export const deviceKey = (endpoint: string) => createHash("sha256").update(endpoint).digest("base64url")
/** The word that removes a phone that is gone; the database only knows its fingerprint */
const removeWord = (key: string) => createHmac("sha256", keys()!.lock).update(`remove ${key}`).digest("base64url")

export function lockDevice(sub: Subscription) {
  const key = deviceKey(sub.endpoint)
  const iv = randomBytes(12)
  const c = createCipheriv("aes-256-gcm", keys()!.lock, iv).setAAD(Buffer.from(key))
  const box = Buffer.concat([iv, c.update(JSON.stringify(sub), "utf8"), c.final(), c.getAuthTag()])
  return { key, target: box.toString("base64url"), off: createHash("sha256").update(removeWord(key)).digest("hex") }
}

function openDevice(key: string, target: string): Subscription | null {
  try {
    const box = Buffer.from(target, "base64url")
    const d = createDecipheriv("aes-256-gcm", keys()!.lock, box.subarray(0, 12)).setAAD(Buffer.from(key))
    d.setAuthTag(box.subarray(-16))
    return JSON.parse(Buffer.concat([d.update(box.subarray(12, -16)), d.final()]).toString("utf8"))
  } catch { return null }
}

export type Device = { key: string; target: string }
export type Note = { title: string; body: string; url: string; tag: string; icon?: string }

/** Sends one notification to one phone. Answers with the word that removes the phone when it does not exist any more. */
export async function ring({ key, target }: Device, note: Note, urgent: boolean): Promise<{ gone: string } | null> {
  const k = keys()
  const sub = k && openDevice(key, target)
  if (!k || !sub || !isPushService(sub.endpoint)) return null
  try {
    await sendNotification(sub, JSON.stringify(note), {
      vapidDetails: { subject: "https://trackr-connect.vercel.app", publicKey: k.publicKey, privateKey: k.privateKey },
      TTL: urgent ? 24 * 60 * 60 : 3 * 24 * 60 * 60, // a phone that is off gets it later, but not a week later
      urgency: urgent ? "high" : "normal",
      // A phone that was off gets the newest of a kind, not all of them
      topic: createHash("sha256").update(note.tag).digest("base64url").slice(0, 32),
      timeout: 5000,
    })
  } catch (err) {
    const status = (err as { statusCode?: number }).statusCode
    if (status === 404 || status === 410) return { gone: removeWord(key) }
    console.warn("Notification not delivered:", status ?? (err as Error).message)
  }
  return null
}
