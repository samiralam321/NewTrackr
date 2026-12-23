'use client'

import { AuthField, PasswordField } from "@/components/auth/auth-field"
import { Berry } from "@/components/profile/profile-banners"
import { safePath } from "@/lib/security/safe-path"
import { escapeLike } from "@/lib/utils/search"
import { createClient } from "@/lib/supabase/client"
import { useState, useEffect, useRef } from "react"
import { motion } from "framer-motion"
import { Loader2, Mail, Lock, Check, User, AtSign, AlertCircle, ArrowLeft, CheckCircle2 } from "lucide-react"
import {
  normalizeEmail,
  validateEmail,
  validateFullName,
  validateUsername,
  validatePassword,
  cleanUsername
} from "@/lib/auth/validation"
import { formatAuthError } from "@/lib/auth/auth-errors"

type Mode = "signin" | "signup" | "forgot" | "sent"
type FieldName = "fullname" | "username" | "email" | "password"
type NameState = { checking: boolean; available: boolean | null; error?: string; free?: string[] }

const NOTHING: NameState = { checking: false, available: null }
const PRIMARY = "auth-main relative flex h-[52px] w-full cursor-pointer items-center justify-center rounded-2xl bg-violet-600 text-[16px] font-semibold text-white outline-none transition-[background-color,transform] duration-150 hover:bg-violet-700 active:scale-[0.98] focus-visible:ring-4 focus-visible:ring-violet-200 disabled:cursor-default"
const LINK = "cursor-pointer rounded-md font-semibold text-violet-600 outline-none hover:text-violet-700 hover:underline focus-visible:ring-2 focus-visible:ring-violet-500"

/** "Áman Sharma" becomes "amansharma" */
const handleFrom = (name: string) => name.normalize("NFD").replace(/[^a-zA-Z0-9]/g, "").toLowerCase().slice(0, 20)

/** Other usernames close to the wanted one */
function alternatives(wanted: string, name: string) {
  const base = wanted.toLowerCase().replace(/_+$/, "").slice(0, 16), n = 10 + Math.floor(Math.random() * 89)
  const parts = name.normalize("NFD").replace(/[^a-zA-Z0-9 ]/g, "").toLowerCase().trim().split(/ +/).filter(Boolean)
  return [...new Set([parts.length > 1 ? parts.join("_") : `${base}_`, `its${base}`, `${base}_${n}`, `${base}${n + 1}`])].filter(u => u !== wanted.toLowerCase() && validateUsername(u).valid)
}

const Sparkle = ({ className, size }: { className: string; size: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" className={`auth-sparkle absolute ${className}`} aria-hidden="true"><path d="M12 0l2.5 9.5L24 12l-9.5 2.5L12 24l-2.5-9.5L0 12l9.5-2.5L12 0z" /></svg>
)

/** The way in, from top to bottom: mascot and headline, sign in or create account, forgotten password, "check your email" */
export function AuthForm() {
  const [isLoading, setIsLoading] = useState(false)
  const [viaGoogle, setViaGoogle] = useState(false)
  const [mode, setMode] = useState<Mode>("signin")
  const isSignUp = mode === "signup"

  // Form fields
  const [fullName, setFullName] = useState("")
  const [username, setUsername] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [wrong, setWrong] = useState<Partial<Record<FieldName, string>>>({})
  const [nameState, setNameState] = useState<NameState>(NOTHING)
  const ownName = useRef(false) // the username was typed, not suggested
  const nameTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const nameRun = useRef(0)

  // The mascot doesn't look while a hidden password is typed
  const [secret, setSecret] = useState(false)

  // Alert and feedback messages
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)
  const [redirectTo, setRedirectTo] = useState<string>('/dashboard')
  const [wait, setWait] = useState(0) // seconds until another email can be sent

  const supabase = createClient()
  const isSubmitting = useRef(false)
  const form = useRef<HTMLFormElement>(null)

  // The card grows and shrinks smoothly with what is in it
  const inner = useRef<HTMLDivElement>(null)
  const [height, setHeight] = useState<number | "auto">("auto")
  useEffect(() => {
    const el = inner.current
    if (!el) return
    const seen = new ResizeObserver(() => setHeight(el.offsetHeight))
    seen.observe(el)
    return () => seen.disconnect()
  }, [])

  useEffect(() => {
    if (wait <= 0) return
    const t = setTimeout(() => setWait(wait - 1), 1000)
    return () => clearTimeout(t)
  }, [wait])

  // Coming back from Google's page with the Back button: the form can be used again
  useEffect(() => {
    const back = (e: PageTransitionEvent) => { if (e.persisted) { setIsLoading(false); setViaGoogle(false); isSubmitting.current = false } }
    window.addEventListener("pageshow", back)
    return () => window.removeEventListener("pageshow", back)
  }, [])

  // Extract redirectTo param safely and monitor active sessions
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search)
      const target = params.get('redirectTo') || params.get('next')
      // eslint-disable-next-line react-hooks/set-state-in-effect -- the address is only known in the browser
      if (target) setRedirectTo(safePath(target))

      // Check URL error params
      const urlError = params.get('error_description') || params.get('error')
      if (urlError) {
        setErrorMsg(formatAuthError(urlError))
      }
    }

    const projectRef = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace('https://', '').split('.')[0] || 'bsqqdfkdycziocmgiani'
    
    // Proactively clean up any legacy corrupted URL-encoded JSON cookie
    if (typeof document !== 'undefined') {
      const corruptCookieName = `sb-${projectRef}-auth-token`
      if (document.cookie.includes(`${corruptCookieName}=%7B`) || document.cookie.includes(`${corruptCookieName}={`)) {
        document.cookie = `${corruptCookieName}=; max-age=0; path=/; SameSite=Lax`
      }
    }

    const checkActiveSession = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession()
        if (session) {
          window.location.href = redirectTo || '/dashboard'
        }
      } catch (err) {
        console.warn("Client session restore skipped:", err)
      }
    }

    checkActiveSession()

    // Listen to auth state transitions
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      if ((event as string) === 'PASSWORD_RECOVERY' || window.location.pathname.includes('/auth/reset-password')) {
        return
      }

      if (session && (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED')) {
        window.location.href = redirectTo || '/dashboard'
      }
    })

    return () => {
      subscription.unsubscribe()
    }
  }, [supabase, redirectTo])

  // Google OAuth Authentication
  const handleGoogleLogin = async () => {
    if (isLoading || isSubmitting.current) return
    setIsLoading(true)
    setViaGoogle(true)
    setErrorMsg(null)

    try {
      const callbackUrl = new URL('/auth/callback', window.location.origin)
      if (redirectTo && redirectTo !== '/dashboard') {
        callbackUrl.searchParams.set('next', redirectTo)
      }

      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: callbackUrl.toString(),
        },
      })
      
      if (error) {
        throw error
      }
    } catch (err: unknown) {
      console.error('Google OAuth error:', err)
      setErrorMsg(formatAuthError(err))
      setIsLoading(false)
      setViaGoogle(false)
    }
  }

  const go = (to: Mode) => {
    if (isLoading) return
    setMode(to)
    setErrorMsg(null)
    setSuccessMsg(null)
    setWrong({})
  }

  const clear = (field: FieldName) => {
    if (errorMsg) setErrorMsg(null)
    if (wrong[field]) setWrong(w => ({ ...w, [field]: undefined }))
  }

  /** Which of these usernames are free. Null when it can't be found out right now. */
  const freeOf = async (names: string[]) => {
    const { data, error } = await supabase.from('profiles').select('username').or(names.map(n => `username.ilike.${escapeLike(n)}`).join(','))
    if (error) return null
    const taken = new Set((data ?? []).map(d => (d.username ?? "").toLowerCase()))
    return names.filter(n => !taken.has(n.toLowerCase()))
  }

  // Looked up a moment after the last key
  const lookUp = (wanted: string, name: string, suggested: boolean) => {
    if (nameTimer.current) clearTimeout(nameTimer.current)
    const run = ++nameRun.current
    if (!wanted) return setNameState(NOTHING)
    const format = validateUsername(wanted)
    if (!format.valid) {
      // Not while the first letters are still being typed
      const early = wanted.length < 3
      return setNameState({ checking: false, available: early ? null : false, error: early ? undefined : format.error })
    }
    setNameState({ checking: true, available: null })
    nameTimer.current = setTimeout(async () => {
      const others = alternatives(wanted, name)
      const free = await freeOf([wanted, ...others]).catch(() => null)
      if (run !== nameRun.current) return
      if (!free) return setNameState(NOTHING)
      if (free[0] === wanted) return setNameState({ checking: false, available: true })
      if (suggested && free[0]) {
        setUsername(free[0])
        return setNameState({ checking: false, available: true })
      }
      setNameState({ checking: false, available: false, error: `@${wanted} is taken.`, free: free.slice(0, 2) })
    }, 350)
  }

  const typeName = (val: string) => {
    setFullName(val)
    clear("fullname")
    if (ownName.current) return
    const idea = handleFrom(val)
    setUsername(idea)
    clear("username")
    lookUp(idea, val, true)
  }

  const typeUsername = (val: string) => {
    const clean = cleanUsername(val).replace(/\s+/g, '').slice(0, 20)
    ownName.current = clean !== ""
    setUsername(clean)
    clear("username")
    lookUp(clean, fullName, false)
  }

  /** Marks the fields that need attention and goes to the first one */
  const stop = (found: Partial<Record<FieldName, string>>) => {
    setWrong(found)
    const first = (["fullname", "username", "email", "password"] as const).find(f => found[f])
    if (first) form.current?.querySelector<HTMLInputElement>(`#${first}`)?.focus()
  }

  const release = () => { setIsLoading(false); isSubmitting.current = false }

  // Password Recovery Request
  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault()
    if (isLoading || isSubmitting.current) return
    setErrorMsg(null)
    setSuccessMsg(null)

    const address = normalizeEmail(email)
    const emailCheck = validateEmail(address)
    if (!emailCheck.valid) return stop({ email: "Enter the email address of your account." })
    isSubmitting.current = true
    setIsLoading(true)

    try {
      const callbackUrl = new URL('/auth/callback', window.location.origin)
      callbackUrl.searchParams.set('next', '/auth/reset-password')

      const { error } = await supabase.auth.resetPasswordForEmail(address, {
        redirectTo: callbackUrl.toString(),
      })

      if (error) throw error

      // Generic success message to prevent user enumeration
      setSuccessMsg("If there is an account with this email, a link to reset the password is on its way. Look in spam too.")
      setWait(60)
    } catch (err: unknown) {
      console.error("Reset password error:", err)
      setErrorMsg(formatAuthError(err))
    } finally {
      release()
    }
  }

  const callback = () => {
    const url = new URL('/auth/callback', window.location.origin)
    if (redirectTo && redirectTo !== '/dashboard') url.searchParams.set('next', redirectTo)
    return url.toString()
  }

  // Email/Password Authentication (Sign In & Sign Up)
  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault()
    if (isLoading || isSubmitting.current) return
    setErrorMsg(null)
    setSuccessMsg(null)

    // Everything that is wrong is shown at once, next to the field it is about
    const address = normalizeEmail(email), chosen = cleanUsername(username)
    const found: Partial<Record<FieldName, string>> = {}
    if (!validateEmail(address).valid) found.email = !address ? "Enter your email address." : !address.includes("@") ? "This needs your email address, with an @." : "This email address doesn't look right."
    if (isSignUp) {
      const name = validateFullName(fullName), handle = validateUsername(chosen), pass = validatePassword(password)
      if (!name.valid) found.fullname = fullName.trim() ? name.error : "Enter your name."
      if (!handle.valid) found.username = chosen ? handle.error : "Choose a username."
      else if (nameState.available === false) found.username = nameState.error || "Choose another username."
      if (!pass.valid) found.password = password ? pass.error : "Choose a password."
    } else if (!password) found.password = "Enter your password."
    if (Object.keys(found).length) return stop(found)
    setWrong({})
    isSubmitting.current = true
    setIsLoading(true)

    try {
      if (isSignUp) {
        // Once more right before creating
        const free = await freeOf([chosen]).catch(() => null)
        if (free && !free.length) {
          release()
          setNameState({ checking: false, available: false, error: `@${chosen} is taken.` })
          setTimeout(() => stop({ username: `@${chosen} was just taken. Choose another one.` }))
          return
        }

        const { data, error } = await supabase.auth.signUp({
          email: address,
          password: password,
          options: {
            emailRedirectTo: callback(),
            data: {
              full_name: fullName.trim(),
              username: chosen,
              avatar_url: `https://api.dicebear.com/7.x/adventurer/svg?seed=${encodeURIComponent(chosen)}`
            }
          }
        })

        if (error) throw error

        if (data?.session) {
          window.location.href = redirectTo || '/dashboard'
        } else {
          // Email confirmation is required by Supabase project settings
          release()
          setPassword("")
          setMode("sent")
          setWait(60)
        }
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({ email: address, password: password })

        if (error) throw error

        if (data?.session) {
          window.location.href = redirectTo || '/dashboard'
        }
      }
    } catch (err: unknown) {
      console.error("Auth submit error:", err)
      setErrorMsg(formatAuthError(err))
      release()
    }
  }

  const sendAgain = async () => {
    if (wait > 0 || isSubmitting.current) return
    isSubmitting.current = true
    setErrorMsg(null)
    setSuccessMsg(null)
    const { error } = await supabase.auth.resend({ type: "signup", email: normalizeEmail(email), options: { emailRedirectTo: callback() } })
    isSubmitting.current = false
    if (error) return setErrorMsg(formatAuthError(error))
    setSuccessMsg("Sent again.")
    setWait(60)
  }

  const passwordOk = validatePassword(password).valid
  const emailField = (
    <AuthField
      id="email" label="Email address" icon={Mail} type="email" inputMode="email" placeholder="name@university.edu"
      autoComplete={isSignUp ? "email" : "username"} autoCapitalize="none" spellCheck={false} enterKeyHint={mode === "forgot" ? "send" : "next"}
      value={email} onValue={v => { setEmail(v); clear("email") }} error={wrong.email} disabled={isLoading}
    />
  )
  const messages = (
    <>
      {errorMsg && (
        <div role="alert" className="auth-note flex items-start gap-2.5 rounded-2xl bg-red-50 px-4 py-3 text-[14px] font-medium leading-5 text-red-800">
          <AlertCircle className="mt-px h-[18px] w-[18px] shrink-0 text-red-600" aria-hidden="true" />
          <span>
            {isSignUp && /already exists/.test(errorMsg)
              ? <>There is already an account with this email. <button type="button" onClick={() => go("signin")} className="cursor-pointer font-bold underline">Sign in instead</button></>
              : errorMsg}
          </span>
        </div>
      )}
      {successMsg && (
        <div role="status" className="auth-note flex items-start gap-2.5 rounded-2xl bg-emerald-50 px-4 py-3 text-left text-[14px] font-medium leading-5 text-emerald-900">
          <CheckCircle2 className="mt-px h-[18px] w-[18px] shrink-0 text-emerald-600" aria-hidden="true" />
          <span>{successMsg}</span>
        </div>
      )}
    </>
  )

  return (
    <div>
      {/* Mascot */}
      <div className="relative mx-auto mb-2.5 grid h-16 w-16 place-items-center rounded-full bg-violet-50">
        <Sparkle size={14} className="-left-3 -top-2 text-yellow-300" />
        <Sparkle size={10} className="-top-4 right-0 text-violet-200" />
        <Sparkle size={10} className="-right-4 top-8 text-yellow-300" />
        <div className="grid h-12 w-12 place-items-center rounded-full bg-violet-100/60">
          <svg viewBox="-48 -70 96 118" className="bn-root -mt-1 h-12 w-auto overflow-visible" role="img" aria-label="Trackr">
            <Berry uid="auth" x={0} y={0} body={["#C4B5FD", "#8B5CF6", "#5B21B6"]} sleepy={secret} look />
          </svg>
        </div>
      </div>

      <h1 className="text-balance text-[26px] font-bold leading-8 tracking-tight text-gray-900 sm:text-[28px]">
        {mode === "forgot" ? "Reset your password" : mode === "sent" ? "Check your email" : <>Welcome to <span className="text-violet-600">Trackr</span></>}
      </h1>
      <p className="mx-auto mb-4 mt-1 max-w-[340px] text-balance text-[13.5px] leading-5 text-gray-600">
        {mode === "forgot"
          ? "Enter the email of your account and we'll send you a link."
          : mode === "sent"
            ? <>We sent a link to <span className="break-words font-semibold text-gray-900">{normalizeEmail(email)}</span>. Open it to finish creating your account.</>
            : "Track daily learning progress, build streaks, and grow with fellow student developers."}
      </p>

      <motion.div initial={false} animate={{ height }} transition={{ duration: 0.3, ease: [0.2, 0.8, 0.2, 1] }} className="auth-grow -mx-1.5 -mb-1.5 overflow-hidden">
        <div ref={inner} className="px-1.5 pb-1.5 text-left">
          {mode === "sent" ? (
            <div className="space-y-3">
              {messages}
              <button type="button" onClick={() => go("signin")} className={PRIMARY}>Back to sign in</button>
              <p className="pt-1 text-center text-[14px] leading-5 text-gray-600">
                Nothing there? Look in spam, or{" "}
                {wait > 0 ? <span className="tabular-nums">send it again in {wait}s</span> : <button type="button" onClick={sendAgain} className={LINK}>send it again</button>}.
              </p>
            </div>
          ) : mode === "forgot" ? (
            <form ref={form} onSubmit={handleResetPassword} noValidate className="space-y-3">
              {emailField}
              {messages}
              <button type="submit" disabled={isLoading || wait > 0} className={`${PRIMARY} disabled:opacity-60`}>
                {isLoading ? <Loader2 className="h-5 w-5 animate-spin" aria-label="Sending" /> : wait > 0 ? <span className="tabular-nums">Send again in {wait}s</span> : "Send reset link"}
              </button>
              <button type="button" onClick={() => go("signin")} className="mx-auto flex h-11 cursor-pointer items-center gap-1.5 rounded-full px-4 text-[15px] font-semibold text-gray-700 outline-none hover:text-gray-900 focus-visible:ring-2 focus-visible:ring-violet-500">
                <ArrowLeft className="h-[18px] w-[18px]" aria-hidden="true" /> Back to sign in
              </button>
            </form>
          ) : (
            <>
              <div role="group" aria-label="Sign in or create an account" className="flex rounded-2xl bg-gray-100 p-1">
                {([["signin", "Sign In"], ["signup", "Create Account"]] as const).map(([id, label]) => (
                  <button key={id} type="button" aria-pressed={mode === id} onClick={() => go(id)} className={`relative h-11 flex-1 cursor-pointer select-none rounded-xl text-[15px] font-semibold outline-none transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-violet-500 ${mode === id ? "text-gray-900" : "text-gray-600 hover:text-gray-900"}`}>
                    {mode === id && <motion.span layoutId="auth-sliding-pill" className="absolute inset-0 rounded-xl bg-white shadow-sm" transition={{ type: "spring", stiffness: 500, damping: 38 }} />}
                    <span className="relative">{label}</span>
                  </button>
                ))}
              </div>

              <button type="button" onClick={handleGoogleLogin} disabled={isLoading} className="mt-3 flex h-[52px] w-full cursor-pointer items-center justify-center gap-3 rounded-2xl border border-gray-200 bg-white text-[16px] font-semibold text-gray-900 outline-none transition-[background-color,transform] duration-150 hover:bg-gray-50 active:scale-[0.98] focus-visible:ring-4 focus-visible:ring-violet-100 disabled:cursor-default">
                {viaGoogle ? <Loader2 className="h-5 w-5 animate-spin text-gray-500" aria-hidden="true" /> : (
                  <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" aria-hidden="true">
      <path
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
        fill="#4285F4"
      />
      <path
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
        fill="#34A853"
      />
      <path
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
        fill="#FBBC05"
      />
      <path
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
        fill="#EA4335"
      />
          </svg>
                )}
                <span>{viaGoogle ? "Opening Google" : isSignUp ? "Sign up with Google" : "Continue with Google"}</span>
              </button>

              <div className="my-3.5 flex items-center gap-3 text-[13px] leading-5 text-gray-500">
                <span className="h-px flex-1 bg-gray-200" />or use your email<span className="h-px flex-1 bg-gray-200" />
              </div>

              <form ref={form} onSubmit={handleEmailAuth} noValidate className="space-y-2.5">
                {isSignUp && (
                  <div className="auth-extra grid gap-2.5 sm:grid-cols-[1fr_1.12fr]">
                    <AuthField
                      id="fullname" label="Full name" icon={User} placeholder="Your name" autoComplete="name" autoCapitalize="words" maxLength={50} enterKeyHint="next"
                      value={fullName} onValue={typeName} error={wrong.fullname} disabled={isLoading}
                    />
                    {/* Not "username" for password managers: they would keep this one instead of the email */}
                    <AuthField
                      id="username" label="Username" icon={AtSign} placeholder="username" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={21} enterKeyHint="next"
                      value={username} onValue={typeUsername} bad={!!wrong.username || nameState.available === false} disabled={isLoading} aria-describedby="username-note"
                      end={nameState.checking
                        ? <Loader2 className="h-[18px] w-[18px] animate-spin text-gray-400" aria-hidden="true" />
                        : nameState.available ? <span className="auth-tick grid h-[22px] w-[22px] place-items-center rounded-full bg-emerald-500 text-white"><Check className="h-3.5 w-3.5" strokeWidth={3.2} aria-hidden="true" /></span> : <span />}
                    />
                    <div id="username-note" aria-live="polite" className={wrong.username || nameState.available === false ? "-mt-1 px-1 text-[13px] leading-[18px] sm:col-span-2" : "sr-only"}>
                      {wrong.username || nameState.available === false ? (
                        <p className="auth-note flex flex-wrap items-center gap-x-2 gap-y-1.5 font-medium text-red-600">
                          {wrong.username || nameState.error}
                          {nameState.free?.map(n => (
                            <button key={n} type="button" onClick={() => typeUsername(n)} className="h-8 cursor-pointer rounded-full bg-violet-50 px-3 font-semibold text-violet-700 outline-none hover:bg-violet-100 focus-visible:ring-2 focus-visible:ring-violet-500">@{n}</button>
                          ))}
                        </p>
                      ) : nameState.available ? `@${username} is free` : null}
                    </div>
                  </div>
                )}

                {emailField}

                <div>
                  <PasswordField
                    id="password" label="Password" icon={Lock} placeholder={isSignUp ? "Choose a password" : "Your password"} autoComplete={isSignUp ? "new-password" : "current-password"} maxLength={72} enterKeyHint="go"
                    value={password} onValue={v => { setPassword(v); clear("password") }} error={wrong.password} disabled={isLoading} onSecret={setSecret} aria-describedby={isSignUp ? "password-note" : undefined}
                  />
                  {isSignUp ? !wrong.password && (
                    <p id="password-note" className={`flex items-center gap-1.5 px-1 pt-1.5 text-[13px] leading-[18px] transition-colors ${passwordOk ? "font-medium text-emerald-700" : "text-gray-500"}`}>
                      {passwordOk && <Check className="auth-tick h-4 w-4 shrink-0" strokeWidth={2.6} aria-hidden="true" />}
                      {passwordOk ? "Good password" : "8 or more characters, with a number"}
                    </p>
                  ) : (
                    <div className="flex justify-end pt-0.5"><button type="button" onClick={() => go("forgot")} className={`${LINK} px-1 py-2 text-[14px] leading-5`}>Forgot password?</button></div>
                  )}
                </div>

                {messages}

                <div className="pt-1">
                  <button type="submit" disabled={isLoading} className={PRIMARY}>
                    {isLoading && !viaGoogle ? <Loader2 className="h-5 w-5 animate-spin" aria-label={isSignUp ? "Creating your account" : "Signing in"} /> : isSignUp ? "Create Account" : "Sign In"}
                  </button>
                </div>
              </form>
            </>
          )}
        </div>
      </motion.div>
    </div>
  )
}
