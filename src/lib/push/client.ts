'use client'

/**
 * Phone notifications, the app's side: switching them on for this device, and telling the server about something you
 * just did that the other person should hear about. The page never waits for any of this.
 */

import { useSyncExternalStore } from "react"
import { createClient } from "@/lib/supabase/client"

/** `install`: an iPhone only allows this for apps on the Home Screen. `missing`: not set up on the server. */
export type PushState = "asking" | "missing" | "unsupported" | "install" | "blocked" | "off" | "on"

const ON = "trackr_push_on" // whose notifications this device gets, and when it was last confirmed
const OFF_UNTIL = "trackr_push_missing"
const CONFIRM = 24 * 60 * 60_000

let state: PushState = "asking"
let serverKey: string | null = null
const listeners = new Set<() => void>()
const set = (next: PushState) => { if (next !== state) { state = next; listeners.forEach(l => l()) } }
export const usePush = () => useSyncExternalStore(l => { listeners.add(l); return () => { listeners.delete(l) } }, () => state, () => "asking" as PushState)

const read = (): { uid: string; at: number } | null => { try { return JSON.parse(localStorage.getItem(ON) || "null") } catch { return null } }
const write = (uid: string | null) => { try { if (uid) localStorage.setItem(ON, JSON.stringify({ uid, at: Date.now() })); else localStorage.removeItem(ON) } catch {} }

const isApple = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
const installed = () => matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true
const supported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window

const bytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0))

/** Browsers can keep these two waiting forever */
const soon = <T,>(p: Promise<T>, ms: number) => Promise.race([p, new Promise<never>((_, no) => setTimeout(() => no(new Error("too slow")), ms))])

async function subscription(make: boolean): Promise<PushSubscription | null> {
  const reg = await soon(navigator.serviceWorker.ready, 10_000)
  const now = await reg.pushManager.getSubscription()
  if (now && serverKey) {
    // Made for another key: it would never ring
    const key = now.options.applicationServerKey
    if (key && btoa(String.fromCharCode(...new Uint8Array(key))) === btoa(String.fromCharCode(...bytes(serverKey)))) return now
    await now.unsubscribe().catch(() => {})
  } else if (now) return now
  return make && serverKey ? soon(reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(serverKey) }), 25_000) : null
}

async function save(uid: string, sub: PushSubscription) {
  const { endpoint, keys } = sub.toJSON()
  const res = await fetch("/api/push/device", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ endpoint, keys }) })
  if (!res.ok) throw new Error(res.status === 503 ? "missing" : "failed")
  write(uid)
}

/** Works out where this device stands. One small request, answered from the browser's memory most of the time. */
export async function checkPush(uid: string) {
  if (!supported()) return set(isApple() && !installed() ? "install" : "unsupported")
  try { serverKey = (await (await fetch("/api/push/key")).json()).key } catch { return }
  if (!serverKey) return set("missing")
  if (Notification.permission === "denied") return set("blocked")
  const kept = read()
  if (Notification.permission !== "granted" || kept?.uid !== uid) return set("off")
  set("on")
  // Browsers renew a phone's address now and then
  if (Date.now() - kept.at > CONFIRM) {
    try { const sub = await subscription(true); if (sub) await save(uid, sub) } catch {}
  }
}

/** Has to run right from a tap: browsers only ask the question then */
export async function turnOnPush(uid: string): Promise<"on" | "blocked" | "closed" | "missing" | "failed"> {
  const answer = await Notification.requestPermission()
  if (answer === "denied") { set("blocked"); return "blocked" }
  if (answer !== "granted") return "closed"
  try {
    const sub = await subscription(true)
    if (!sub) return "failed"
    await save(uid, sub)
    set("on")
    return "on"
  } catch (err) {
    console.warn("Notifications:", err)
    if ((err as Error).message === "missing") { set("missing"); return "missing" }
    return "failed"
  }
}

/** Off for this device: from the settings, and when logging out. The next person here gets nothing of yours. */
export async function turnOffPush() {
  if (!read() || !supported()) return
  write(null)
  if (state === "on") set("off")
  const work = async () => {
    const reg = await navigator.serviceWorker.getRegistration()
    const sub = await reg?.pushManager.getSubscription()
    if (!sub) return
    const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(sub.endpoint)))
    const key = btoa(String.fromCharCode(...hash)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")
    await Promise.all([createClient().rpc("remove_push_device", { p_key: key }), sub.unsubscribe()])
  }
  // Logging out never hangs on this
  await Promise.race([work().catch(() => {}), new Promise(r => setTimeout(r, 2500))])
}

// ---- Telling the server ----

type Kind = "like" | "comment" | "follow" | "message"
/** Time to change your mind (or for the other person to see it, when they have the chat open) */
const WAIT: Record<Kind, number> = { like: 4000, follow: 4000, comment: 1500, message: 3000 }
const waiting = new Map<string, { t: ReturnType<typeof setTimeout>; go: () => void }>()
const lastMessage = new Map<string, number>()

const isMissing = () => { try { return Date.now() < Number(localStorage.getItem(OFF_UNTIL) || 0) } catch { return false } }

function send(kind: Kind, id: string) {
  void fetch("/api/push/send", { method: "POST", keepalive: true, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind, id }) })
    .then(r => r.json())
    // Not set up on the server: no more calls for an hour
    .then(a => { if (a?.off) try { localStorage.setItem(OFF_UNTIL, String(Date.now() + 60 * 60_000)) } catch {} })
    .catch(() => {})
}

/** Something you did that someone's phone may ring for. `to`: the person, for messages: one call for a row of them. */
export function tell(kind: Kind, id: string, to?: string) {
  if (typeof window === "undefined" || isMissing()) return
  if (to) {
    if (Date.now() - (lastMessage.get(to) || 0) < 45_000) return
    lastMessage.set(to, Date.now())
  }
  untell(kind, id)
  const name = `${kind}:${id}`
  const go = () => { waiting.delete(name); send(kind, id) }
  waiting.set(name, { t: setTimeout(go, WAIT[kind]), go })
}

/** Unliked or unfollowed before it was sent */
export function untell(kind: Kind, id: string) {
  const w = waiting.get(`${kind}:${id}`)
  if (!w) return
  clearTimeout(w.t)
  waiting.delete(`${kind}:${id}`)
}

// Leaving the app does not lose them
if (typeof window !== "undefined") window.addEventListener("pagehide", () => waiting.forEach(w => { clearTimeout(w.t); w.go() }))
