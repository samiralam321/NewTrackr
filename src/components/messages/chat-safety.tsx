'use client'

import { useState } from "react"
import { KeyRound, Loader2, Lock, X } from "lucide-react"
import { BottomSheet } from "@/components/ui/smooth-sheet"
import { MIN_PIN, enterPin, setPin, useSecretChat } from "@/lib/secret-chat"
import { showToast } from "@/lib/toast"

const INK = "text-[#0f1419] dark:text-[#e7e9ea]"
const MUTED = "text-[#536471] dark:text-[#8b98a5]"
const ASKED = "trackr_chat_pin_asked"

/** One line about the lock, at the start of a chat and under the list of chats */
export function LockLine({ children, onClick }: { children: React.ReactNode; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className={`mx-auto block max-w-[320px] cursor-pointer rounded-xl px-3 py-2 text-center text-[13px] leading-[18px] ${MUTED} hover:bg-black/[0.03] dark:hover:bg-white/[0.05]`}>
      <Lock className="mr-1.5 inline h-3.5 w-3.5 -translate-y-px" aria-hidden="true" />{children}
    </button>
  )
}

/**
 * Above the chats: on a new phone, the way to earlier messages. Otherwise, once, the offer to set a PIN. Closed means
 * closed: it does not come back, and the lock line leads to the same screen.
 */
export function PinCard({ uid, chats, onOpen }: { uid?: string; chats: number; onOpen: () => void }) {
  const { ready, backup } = useSecretChat(uid)
  const [hidden, setHidden] = useState(() => { try { return localStorage.getItem(ASKED) } catch { return null } })
  const other = backup === "other"
  if (!ready || hidden === backup || !(other || (backup === "none" && chats > 0))) return null
  const close = () => { try { localStorage.setItem(ASKED, backup) } catch {} setHidden(backup) }
  return (
    <div className="relative mx-4 mb-2 rounded-2xl bg-[#f2effc] dark:bg-violet-500/[0.13] py-3 pl-4 pr-11">
      <p className={`text-[15px] font-bold leading-5 ${INK}`}>{other ? "Open your earlier chats here" : "Changing phones one day?"}</p>
      <p className={`mt-0.5 text-[14px] leading-[19px] ${MUTED}`}>{other ? "Enter the chat PIN you set on your other device." : "With a chat PIN your messages open on the new one too."}</p>
      <button type="button" onClick={onOpen} className="mt-2 h-9 cursor-pointer rounded-full bg-violet-600 px-4 text-[14px] font-bold text-white hover:bg-violet-700">{other ? "Enter PIN" : "Set a PIN"}</button>
      <button type="button" onClick={close} aria-label="Close" className={`absolute right-1.5 top-1.5 grid h-9 w-9 cursor-pointer place-items-center rounded-full ${MUTED} hover:bg-black/5 dark:hover:bg-white/10`}><X className="h-4 w-4" /></button>
    </div>
  )
}

/** What the lock means, and the PIN */
export function ChatSafety({ uid, open, onClose, onOpened }: { uid?: string; open: boolean; onClose: () => void; /** Earlier messages can be read now */ onOpened: () => void }) {
  const { ready, backup } = useSecretChat(uid)
  const [pin, setText] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [changing, setChanging] = useState(false)
  const [wasOpen, setWasOpen] = useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) { setText(""); setError(null); setChanging(false) }
  }
  const other = backup === "other" && !changing
  const set = backup === "here" && !changing

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (busy || !uid) return
    const value = pin.trim()
    if (value.length < MIN_PIN) return setError(`Use at least ${MIN_PIN} numbers or letters.`)
    if (!other && /^(.)\1+$|^(?:012345|123456|654321|111222|abcdef|password|qwerty)/i.test(value)) return setError("That one is easy to guess. Pick another.")
    if (!navigator.onLine) return setError("You're offline. Try again when you're connected.")
    setBusy(true)
    setError(null)
    try {
      if (other) {
        const r = await enterPin(uid, value)
        if (!r.ok) return setError(r.left > 0 ? `That's not your PIN. ${r.left} ${r.left === 1 ? "try" : "tries"} left today.` : "Too many tries. Please try again tomorrow.")
        onOpened()
        showToast({ text: "Your earlier chats are open", over: true })
      } else {
        await setPin(uid, value)
        showToast({ text: "Chat PIN saved. Don't forget it.", over: true })
      }
      onClose()
    } catch (err) {
      console.warn("Chat PIN:", err)
      setError("That didn't work. Check your connection and try again.")
    } finally { setBusy(false) }
  }

  return (
    <BottomSheet open={open} onClose={onClose} label="Private messages" zIndex={215} className="sheet-card md:w-[440px] md:mx-auto md:bottom-auto md:top-[16vh] md:rounded-[20px]">
      <div className="px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-2 md:pt-5">
        <h2 className={`text-[20px] font-extrabold leading-7 tracking-[-0.01em] ${INK}`}>Only you two can read your messages</h2>
        <p className={`mt-1.5 text-[15px] leading-[21px] ${MUTED}`}>
          Texts and photos are locked on your device and opened on theirs. Trackr only stores the locked version, so nobody else on the internet can read them.
        </p>
        <p className={`mt-2 text-[15px] leading-[21px] ${MUTED}`}>Messages from before this update, and chats with people who haven&apos;t opened the new Trackr yet, are not locked.</p>
        {ready && backup !== "asking" && (set ? (
          <div className="mt-5 flex items-center gap-3 rounded-2xl bg-[#f7f9f9] dark:bg-[#16181c] px-4 py-3">
            <KeyRound className="h-5 w-5 shrink-0 text-violet-600 dark:text-violet-400" aria-hidden="true" />
            <p className={`min-w-0 flex-1 text-[15px] leading-5 ${INK}`}>Your chat PIN is set.</p>
            <button type="button" onClick={() => setChanging(true)} className="h-9 cursor-pointer rounded-full px-3 text-[14px] font-bold text-violet-700 dark:text-violet-300 hover:bg-violet-600/10">Change</button>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-5">
            <label htmlFor="chat-pin" className={`block text-[15px] font-bold leading-5 ${INK}`}>{other ? "Enter your chat PIN" : changing ? "New chat PIN" : "Set a chat PIN"}</label>
            <p className={`mt-0.5 text-[14px] leading-[19px] ${MUTED}`}>{other ? "The one you set on your other device." : "You'll need it to read your chats on a new phone. We can't see it or reset it."}</p>
            <div className="mt-2.5 flex gap-2">
              <input
                id="chat-pin"
                type="password"
                autoComplete="off"
                maxLength={64}
                value={pin}
                onChange={e => { setText(e.target.value); setError(null) }}
                aria-invalid={!!error}
                aria-describedby={error ? "chat-pin-error" : undefined}
                placeholder={`${MIN_PIN} or more numbers or letters`}
                className={`h-12 min-w-0 flex-1 rounded-full border border-transparent bg-[#eff3f4] px-4 text-[16px] caret-violet-600 outline-none placeholder:text-[#536471] focus:border-violet-600 dark:bg-[#202327] dark:placeholder:text-[#8b98a5] ${INK}`}
              />
              <button type="submit" disabled={busy} className="grid h-12 min-w-[84px] shrink-0 cursor-pointer place-items-center rounded-full bg-violet-600 px-5 text-[15px] font-bold text-white hover:bg-violet-700 disabled:cursor-default">
                {busy ? <Loader2 className="h-5 w-5 animate-spin" aria-label="Working" /> : other ? "Open" : "Save"}
              </button>
            </div>
            {error && <p id="chat-pin-error" role="alert" className="mt-2 text-[14px] leading-5 text-[#d91c2a] dark:text-[#ff6b75]">{error}</p>}
          </form>
        ))}
      </div>
    </BottomSheet>
  )
}
