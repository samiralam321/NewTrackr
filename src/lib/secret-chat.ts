'use client'

/**
 * End-to-end encrypted messages.
 *
 * Each device makes a key pair (P-256). The public half goes to the database (`chat_keys`), the private half stays in
 * this browser. A message is locked with a key of its own (AES-GCM), and that key is locked once for each device of
 * the two people in the chat (ECDH, HKDF, AES-KW). The database only ever sees `[E2E1]:…`. Who wrote it and to whom is
 * part of the lock, so a message can't be passed off as somebody else's.
 *
 * A person can also keep their private keys in the database, locked with a PIN only they know, to read earlier
 * messages on a new phone.
 *
 * Before migrations/20261231_photos_private_chats_push.sql has run, or while the other person has not opened this
 * version of Trackr yet, there is no key to lock for: messages then go out as before and the chat says so. Once
 * someone has had a key, messages to them are never sent unlocked again.
 */

import { useSyncExternalStore } from "react"
import { createClient } from "@/lib/supabase/client"

const MARK = "[E2E1]:"
/** Stands in for a message this device has no key for */
export const LOCKED = "[LOCKED]"
export const isLocked = (content: string) => content === LOCKED

type PublicKey = { id: string; key: string }
type Own = PublicKey & { secret: CryptoKey }
/** `keys[0]` is the one this device uses; the others only open earlier messages */
type Device = { uid: string; keys: Own[]; /** Kept behind the PIN as well */ backedUp?: boolean; toldAt?: number }

const te = new TextEncoder()
const td = new TextDecoder()
const CURVE = { name: "ECDH", namedCurve: "P-256" } as const

function b64(bytes: ArrayBuffer | Uint8Array): string {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
  let s = ""
  for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192))
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")
}
function unb64(s: string): Uint8Array<ArrayBuffer> {
  const raw = atob(s.replace(/-/g, "+").replace(/_/g, "/"))
  const b = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i++) b[i] = raw.charCodeAt(i)
  return b
}
const idOf = async (key: string) => b64((await crypto.subtle.digest("SHA-256", unb64(key))).slice(0, 8))
const supported = () => typeof crypto !== "undefined" && !!crypto.subtle && typeof indexedDB !== "undefined"

// ---- This device's private keys (IndexedDB) ----

function store<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((done, fail) => {
    const open = indexedDB.open("trackr-private", 1)
    open.onupgradeneeded = () => open.result.createObjectStore("devices", { keyPath: "uid" })
    open.onerror = () => fail(open.error)
    open.onsuccess = () => {
      const db = open.result
      const tx = db.transaction("devices", mode)
      const req = run(tx.objectStore("devices"))
      tx.oncomplete = () => { db.close(); done(req.result) }
      tx.onabort = tx.onerror = () => { db.close(); fail(tx.error) }
    }
  })
}
const readDevice = (uid: string) => store<Device | undefined>("readonly", s => s.get(uid))
const saveDevice = (d: Device) => store("readwrite", s => s.put(d))

let device: Device | null = null
let starting: { uid: string; run: Promise<Device | null> } | null = null
const TELL_AGAIN = 3 * 24 * 60 * 60_000
const missing = (code?: string) => /^(42P01|42883|PGRST202|PGRST205)$/.test(code || "")

/** This device's keys, made the first time. Null while the database has no place for them, or without support. */
export function startSecretChat(uid: string): Promise<Device | null> {
  if (starting?.uid !== uid) {
    device = null
    const run = begin(uid).catch(err => { console.warn("Encryption is not ready:", err); return null })
    starting = { uid, run }
    void run.then(d => { if (!d && starting?.run === run) starting = null; if (starting?.run === run) { device = d; changed() } })
  }
  return starting!.run
}

async function begin(uid: string): Promise<Device | null> {
  if (!supported() || recently(`trackr_no_secret_chat`, 10 * 60_000)) return null
  // Two tabs opened together must not make two keys
  const once = <T,>(run: () => Promise<T>): Promise<T> => (navigator.locks ? navigator.locks.request(`trackr-keys-${uid}`, run) as Promise<T> : run())
  return once(async () => {
    let d = await readDevice(uid)
    if (!d) {
      const pair = await crypto.subtle.generateKey(CURVE, true, ["deriveBits"])
      const key = b64(await crypto.subtle.exportKey("raw", pair.publicKey))
      d = { uid, keys: [{ id: await idOf(key), key, secret: pair.privateKey }] }
    }
    if (!d.toldAt || Date.now() - d.toldAt > TELL_AGAIN) {
      const { error } = await createClient().rpc("keep_chat_key", { p_id: d.keys[0].id, p_public: d.keys[0].key })
      if (error) {
        if (missing(error.code)) remember("trackr_no_secret_chat")
        // A key the database knows already still works
        if (!d.toldAt) return null
      } else {
        d = { ...d, toldAt: Date.now() }
        await saveDevice(d)
        void navigator.storage?.persist?.().catch(() => {}) // so the browser does not clear it to make room
      }
    }
    return d
  })
}

function recently(name: string, ms: number) { try { return Date.now() - Number(localStorage.getItem(name) || 0) < ms } catch { return false } }
function remember(name: string) { try { localStorage.setItem(name, String(Date.now())) } catch {} }

// ---- Other people's public keys ----

type Known = { at: number; active: PublicKey[] }
const FRESH = 90_000
const people = new Map<string, Known>()
const owners = new Map<string, { uid: string; key: string }>() // every key seen, by id
const keptKeys = (uid: string) => `trackr_chat_keys_${uid}`

function known(uid: string): Known | undefined {
  let k = people.get(uid)
  if (!k) {
    try { k = JSON.parse(localStorage.getItem(keptKeys(uid)) || "null") ?? undefined } catch {}
    if (k) { people.set(uid, k); k.active.forEach(x => owners.set(x.id, { uid, key: x.key })) }
  }
  return k
}

type KeyRow = { id: string; user_id: string; public_key: string; active: boolean }
/** An id is the fingerprint of its key: one that does not match is not used */
async function learn(rows: KeyRow[]) {
  const good: KeyRow[] = []
  for (const r of rows) if (await idOf(r.public_key).catch(() => "") === r.id) { good.push(r); owners.set(r.id, { uid: r.user_id, key: r.public_key }) }
  return good
}

/** The keys to lock a message for. Asks for both people at once, at most every minute and a half. */
async function activeKeys(uids: string[], again = false): Promise<PublicKey[][]> {
  const old = uids.filter(u => { const k = known(u); return again || !k || Date.now() - k.at > FRESH })
  if (old.length) {
    const { data, error } = await createClient().from("chat_keys").select("id, user_id, public_key, active").in("user_id", old).eq("active", true)
    if (error) { if (old.some(u => !known(u))) throw error }
    else {
      const rows = await learn(data as KeyRow[])
      for (const u of old) {
        const active = rows.filter(r => r.user_id === u).map(r => ({ id: r.id, key: r.public_key }))
        // Never back to unlocked: someone who had a key keeps the last ones we saw
        const k = { at: Date.now(), active: active.length ? active : known(u)?.active ?? [] }
        people.set(u, k)
        if (k.active.length) try { localStorage.setItem(keptKeys(u), JSON.stringify(k)) } catch {}
      }
      changed()
    }
  }
  return uids.map(u => known(u)?.active ?? [])
}

/** Asked when a chat opens, so that the first message goes out without waiting */
export async function prepareChat(uid: string, other: string) {
  if (await startSecretChat(uid)) await activeKeys([other, uid]).catch(() => {})
}

// ---- Locking and opening ----

const pairs = new Map<string, Promise<CryptoKey>>()
/** The key two devices share without ever sending it */
function shared(mine: Own, theirs: PublicKey): Promise<CryptoKey> {
  const name = `${mine.id}.${theirs.id}`
  let k = pairs.get(name)
  if (!k) {
    k = (async () => {
      const pub = await crypto.subtle.importKey("raw", unb64(theirs.key), CURVE, false, [])
      const bits = await crypto.subtle.deriveBits({ name: "ECDH", public: pub }, mine.secret, 256)
      const base = await crypto.subtle.importKey("raw", bits, "HKDF", false, ["deriveKey"])
      const info = te.encode(`trackr-chat-1|${[mine.id, theirs.id].sort().join("|")}`)
      return crypto.subtle.deriveKey({ name: "HKDF", hash: "SHA-256", salt: new Uint8Array(32), info }, base, { name: "AES-KW", length: 256 }, false, ["wrapKey", "unwrapKey"])
    })()
    k.catch(() => pairs.delete(name))
    pairs.set(name, k)
  }
  return k
}

const opened = new Map<string, string>() // locked text → words, so a list is opened once
function keepOpened(sealed: string, text: string) {
  if (opened.size > 1500) opened.clear()
  opened.set(sealed, text)
}

/** Locks a message for the two people in the chat. Returns the text itself while the other person has no key yet. */
export async function seal(text: string, from: string, to: string): Promise<string> {
  const d = await startSecretChat(from)
  if (!d) {
    if (known(to)?.active.length) throw new Error("secret_not_ready")
    return text
  }
  const [theirs, ours] = await activeKeys([to, from])
  if (!theirs.length) return text
  const { hasBlockedWords } = await import("@/lib/chat-words")
  if (hasBlockedWords(text)) throw new Error("blocked_words")
  const mine = d.keys[0]
  const targets = [...new Map([...theirs, ...ours, mine].map(k => [k.id, k])).values()]
  const key = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt"])
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const [body, ...wraps] = await Promise.all([
    crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: te.encode(`${from}|${to}`) }, key, te.encode(text)),
    ...targets.map(async t => `${t.id}:${b64(await crypto.subtle.wrapKey("raw", key, await shared(mine, t), "AES-KW"))}`),
  ])
  const sealed = `${MARK}${mine.id}.${wraps.join(",")}.${b64(iv)}.${b64(body as ArrayBuffer)}`
  keepOpened(sealed, text)
  return sealed
}

/** Whether a message to this person would be locked, for photos, which are uploaded before their message */
export async function willLock(from: string, to: string) {
  if (!(await startSecretChat(from))) return false
  return (await activeKeys([to, from]))[0].length > 0
}

type Row = { sender_id: string; receiver_id: string; content: string }

async function open(row: Row, d: Device): Promise<string> {
  const [from, wraps, iv, body] = row.content.slice(MARK.length).split(".")
  const writer = d.keys.find(k => k.id === from) ?? owners.get(from)
  // The key has to belong to the person the message says it is from
  if (!writer || ("uid" in writer ? writer.uid : d.uid) !== row.sender_id) throw new Error("unknown writer")
  for (const part of wraps.split(",")) {
    const [id, wrapped] = part.split(":")
    const mine = d.keys.find(k => k.id === id)
    if (!mine) continue
    const key = await crypto.subtle.unwrapKey("raw", unb64(wrapped), await shared(mine, { id: from, key: writer.key }), "AES-KW", "AES-GCM", false, ["decrypt"])
    const text = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(iv), additionalData: te.encode(`${row.sender_id}|${row.receiver_id}`) }, key, unb64(body))
    return td.decode(text)
  }
  throw new Error("not for this device")
}

/** Rows from the database with their words readable. What this device can't open says `LOCKED`. */
export async function openRows<T extends Row>(rows: T[], uid: string): Promise<T[]> {
  if (!rows.some(r => r.content.startsWith(MARK))) return rows
  const d = await startSecretChat(uid)
  const need = [...new Set(rows.filter(r => r.content.startsWith(MARK) && !opened.has(r.content)).map(r => r.content.slice(MARK.length, MARK.length + 11)))]
    .filter(id => !owners.has(id) && !d?.keys.some(k => k.id === id))
  if (d && need.length) {
    rows.forEach(r => { known(r.sender_id); known(r.receiver_id) })
    const ask = need.filter(id => !owners.has(id)).slice(0, 200)
    if (ask.length) {
      const { data } = await createClient().from("chat_keys").select("id, user_id, public_key, active").in("id", ask)
      await learn((data ?? []) as KeyRow[])
    }
  }
  return Promise.all(rows.map(async r => {
    if (!r.content.startsWith(MARK)) return r
    let text = opened.get(r.content)
    if (text === undefined && d) {
      text = await open(r, d).catch(() => undefined)
      if (text !== undefined) keepOpened(r.content, text)
    }
    return { ...r, content: text ?? LOCKED }
  }))
}
export const openRow = async <T extends Row>(row: T, uid: string): Promise<T> => (await openRows([row], uid))[0]

// ---- Photos ----

/** Locks a photo. The key travels inside the (locked) message, after the `#` of its address. */
export async function sealPhoto(photo: Blob): Promise<{ file: Blob; tail: string }> {
  const raw = crypto.getRandomValues(new Uint8Array(32))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const key = await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt"])
  const body = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, await photo.arrayBuffer())
  return { file: new Blob([body], { type: "application/octet-stream" }), tail: `#${b64(raw)}.${b64(iv)}.${photo.type.split("/")[1]}` }
}

const photos = new Map<string, Promise<string>>()
export const isSealedPhoto = (url: string) => url.includes("/chat_files/")
/** A photo that was just sent is on this device already */
export const havePhoto = (url: string, local: string) => { photos.set(url, Promise.resolve(local)) }

/** An address the browser can show. Each photo is downloaded once; the browser keeps the locked file. */
export function openPhoto(url: string): Promise<string> {
  let p = photos.get(url)
  if (!p) {
    p = (async () => {
      const [address, tail = ""] = url.split("#")
      const [raw, iv, type] = tail.split(".")
      if (!/^(jpeg|png|webp|gif)$/.test(type)) throw new Error("photo_invalid")
      const res = await fetch(address, { cache: "force-cache" })
      if (!res.ok) throw new Error("photo_gone")
      const key = await crypto.subtle.importKey("raw", unb64(raw), "AES-GCM", false, ["decrypt"])
      return URL.createObjectURL(new Blob([await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(iv) }, key, await res.arrayBuffer())], { type: `image/${type}` }))
    })()
    p.catch(() => photos.delete(url))
    photos.set(url, p)
  }
  return p
}

// ---- The PIN ----

const ROUNDS = 600_000
export const MIN_PIN = 6

async function fromPin(pin: string, salt: string, uid: string) {
  const base = await crypto.subtle.importKey("raw", te.encode(pin.normalize("NFKC")), "PBKDF2", false, ["deriveBits"])
  const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: te.encode(`${salt}|${uid}`), iterations: ROUNDS }, base, 512))
  // One half opens the box, the other proves the PIN to the database, which learns nothing about the first
  return { key: await crypto.subtle.importKey("raw", bits.slice(0, 32), "AES-GCM", false, ["encrypt", "decrypt"]), proof: b64(bits.slice(32)) }
}

async function putBox(d: Device, salt: string, { key, proof }: Awaited<ReturnType<typeof fromPin>>) {
  const keys = await Promise.all(d.keys.slice(0, 12).map(async k => ({ id: k.id, key: k.key, secret: b64(await crypto.subtle.exportKey("pkcs8", k.secret)) })))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const box = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, te.encode(JSON.stringify(keys)))
  const { error } = await createClient().rpc("save_chat_backup", { p_salt: salt, p_proof: proof, p_box: `${b64(iv)}.${b64(box)}` })
  if (error) throw error
  await saveDevice({ ...d, backedUp: true })
  device = { ...d, backedUp: true }
  starting = { uid: d.uid, run: Promise.resolve(device) }
  backup = "here"
  changed()
}

export async function setPin(uid: string, pin: string) {
  const d = await startSecretChat(uid)
  if (!d) throw new Error("secret_not_ready")
  const salt = b64(crypto.getRandomValues(new Uint8Array(16)))
  await putBox(d, salt, await fromPin(pin, salt, uid))
}

/** Brings the keys of the other devices here. `left`: how many tries remain today when the PIN was wrong. */
export async function enterPin(uid: string, pin: string): Promise<{ ok: true } | { ok: false; left: number }> {
  const supabase = createClient()
  const d = await startSecretChat(uid)
  const { data: salt, error } = await supabase.rpc("chat_backup_salt")
  if (error || !salt || !d) throw error ?? new Error("secret_not_ready")
  const lock = await fromPin(pin, salt, uid)
  const { data, error: refused } = await supabase.rpc("open_chat_backup", { p_proof: lock.proof })
  if (refused) throw refused
  const answer = data as { box?: string; left?: number }
  if (!answer.box) return { ok: false, left: answer.left ?? 0 }
  const [iv, box] = answer.box.split(".")
  const kept = JSON.parse(td.decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(iv) }, lock.key, unb64(box)))) as { id: string; key: string; secret: string }[]
  const brought: Own[] = await Promise.all(kept.map(async k => ({ id: k.id, key: k.key, secret: await crypto.subtle.importKey("pkcs8", unb64(k.secret), CURVE, true, ["deriveBits"]) })))
  // From now on this device uses the same key as the others; its own only opens what came in meanwhile
  const own = d.keys.filter(k => !brought.some(b => b.id === k.id))
  const next: Device = { uid, keys: [...brought, ...own] }
  const { error: told } = await supabase.rpc("keep_chat_key", { p_id: next.keys[0].id, p_public: next.keys[0].key })
  if (told) throw told
  next.toldAt = Date.now()
  await putBox(next, salt, lock)
  for (const k of own) void supabase.rpc("retire_chat_key", { p_id: k.id }).then(() => {})
  people.delete(uid)
  try { localStorage.removeItem(keptKeys(uid)) } catch {}
  changed()
  return { ok: true }
}

// ---- What the screens show ----

/** `here`: this device has the kept keys. `other`: a PIN was set on another device. `none`: no PIN yet. */
let backup: "asking" | "none" | "other" | "here" = "asking"
let version = 0
const listeners = new Set<() => void>()
function changed() { version++; listeners.forEach(l => l()) }

/** One question when Messages opens, and none at all once this device has a PIN */
export async function checkBackup(uid: string) {
  const d = await startSecretChat(uid)
  if (!d) return
  if (d.backedUp) backup = "here"
  else {
    const { data, error } = await createClient().rpc("chat_backup_salt")
    if (error) return
    backup = data ? "other" : "none"
  }
  changed()
}

/** `ready`: this device can lock messages. `safe`: whether chats with this person are encrypted (null: not known yet). */
export function useSecretChat(uid?: string | null, other?: string | null) {
  useSyncExternalStore(l => { listeners.add(l); return () => { listeners.delete(l) } }, () => version, () => 0)
  const ready = !!uid && device?.uid === uid
  const k = ready && other ? known(other) : undefined
  return { ready, backup, safe: !ready || !k ? null : k.active.length > 0 }
}
