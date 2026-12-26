'use client'

/**
 * Edit profile. A full screen that slides up on phones, a dialog on desktop.
 *
 * The form is light so it opens at once: the only moving picture is the banner being edited. The avatar and
 * banner sets, and the college search, are screens of their own that slide in when asked for, over a live
 * preview, and their pictures stand still. The phone Back button goes back one screen.
 */

import { stillAvatar } from "@/lib/still-avatar"
import { uploadFile } from "@/lib/upload"
import { checkWords, moderationMessage } from "@/lib/moderation"
import { checkPhoto, startPhotoCheck } from "@/lib/photo-check"
import { checkImageFile } from "@/lib/image-size"
import { useCallback, useEffect, useId, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import { ArrowLeft, Camera, Check, ChevronRight, FileText, ImagePlus, Loader2, Paintbrush, Trash2, X } from "lucide-react"
import { CollegeSearch } from "@/components/profile/college-picker"
import { PROFILE_BANNERS, ProfileBanner, isBannerPhoto, resolveBannerId } from "@/components/profile/profile-banners"
import { PhotoPositioner } from "@/components/profile/photo-positioner"
import { SetupHint, useSetupHint } from "@/components/onboarding/setup-hint"
import { nextStep, useSetup } from "@/lib/onboarding"
import { useViewer } from "@/components/layout/viewer-context"
import { TRACKR_AVATARS } from "@/lib/trackr-avatars"
import { useBackToClose } from "@/lib/overlay-history"
import { cleanUsername, validateUsernameFormat, getUserHandle } from "@/lib/utils/user"
import { createClient } from "@/lib/supabase/client"
import {
  validateFileSecurity,
  IMAGE_UPLOAD_CONSTRAINTS,
  RESUME_UPLOAD_CONSTRAINTS,
  sanitizeText
} from "@/lib/security/api-security"

type ProfileProps = {
  id: string
  full_name: string | null
  username?: string | null
  bio: string | null
  college: string | null
  website?: string | null
  avatar_url: string | null
  resume_url?: string | null
  resume_name?: string | null
  banner?: string | null
}

type Screen = "avatar" | "banner" | "college"
/** Where Edit profile opens: the whole form, or straight at the photo or the banner */
export type EditAt = "form" | "avatar" | "banner"
type FormState = { dirty: boolean; back: (() => void) | null }
type HandleState = { checking: boolean; available: boolean | null; error?: string }

const BIO_MAX = 300 // the database accepts no more
const NAME_MAX = 80
// Phone photos are often larger than 5 MB. Only the part that is used gets uploaded, and that is small.
const PICKED_PHOTO = { ...IMAGE_UPLOAD_CONSTRAINTS, maxSizeBytes: 25 * 1024 * 1024 }
const INK = "text-[#0f1419] dark:text-[#e7e9ea]"
const MUTED = "text-[#536471] dark:text-[#71767b]"
const LINE = "border-[#eff3f4] dark:border-[#2f3336]"
const FIELD = `w-full bg-transparent outline-none caret-violet-600 text-[16px] leading-6 ${INK} placeholder:text-[#536471] dark:placeholder:text-[#71767b]`
const ROUND = `grid place-items-center w-10 h-10 shrink-0 rounded-full cursor-pointer hover:bg-black/[0.05] dark:hover:bg-white/[0.08] active:scale-95 transition-transform ${INK}`

export function EditProfileDialog({ profile, at, onAt }: { profile: ProfileProps; at: EditAt | null; onAt: (at: EditAt | null) => void }) {
  const open = at !== null
  // A fresh form every time, even if reopened while it is still sliding away. The last one stays while it does.
  const [visit, setVisit] = useState({ n: 0, at: "form" as EditAt, open: false })
  if (open !== visit.open) setVisit(v => ({ n: open ? v.n + 1 : v.n, at: at ?? v.at, open }))
  // The form reports here, so Escape and tapping outside can go back one screen or ask about unsaved changes
  const formRef = useRef<FormState>({ dirty: false, back: null })
  const [asking, setAsking] = useState(false)
  const close = useCallback(() => { formRef.current = { dirty: false, back: null }; setAsking(false); onAt(null) }, [onAt])
  const requestClose = useCallback(() => { 
    const { dirty, back } = formRef.current
    if (back) back()
    else if (dirty) setAsking(true)
    else close()
  }, [close])

  // Pause the profile page's own animations underneath
  useEffect(() => {
    if (!open) return
    const root = document.documentElement
    root.setAttribute("data-editing-profile", "")
    return () => root.removeAttribute("data-editing-profile")
  }, [open])

  return (
    <DialogPrimitive.Root open={open} onOpenChange={next => { if (next) onAt("form"); else requestClose() }}>
      <DialogPrimitive.Trigger data-setup-spot="details" className={`inline-flex items-center justify-center rounded-full h-9 px-4 text-[14px] font-bold border border-[#cfd9de] dark:border-[#536471] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] active:scale-[0.97] transition-transform cursor-pointer ${INK}`}>
        Edit profile
      </DialogPrimitive.Trigger>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Backdrop className="ep-backdrop fixed inset-0 z-[999] bg-black/50" />
        {/* clip, not hidden: a hidden box still scrolls when focus moves to a screen that is sliding in */}
        <DialogPrimitive.Popup className="ep-popup fixed z-[1000] inset-0 sm:inset-auto sm:left-1/2 sm:top-1/2 sm:w-[600px] sm:h-[min(760px,90dvh)] sm:rounded-3xl overflow-clip bg-white dark:bg-black sm:shadow-[0_24px_64px_-16px_rgba(15,20,25,0.45)] sm:dark:ring-1 sm:dark:ring-[#2f3336] outline-none">
          <DialogPrimitive.Title className="sr-only">Edit profile</DialogPrimitive.Title>
          <EditProfileForm key={visit.n} at={visit.at} open={open} profile={profile} formRef={formRef} asking={asking} onKeep={() => setAsking(false)} onRequestClose={requestClose} onClose={close} />
        </DialogPrimitive.Popup>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}

/** One line of the form: the label on the left, the value beside it. */
function Row({ label, htmlFor, children, note, error, hint }: { label: string; hint?: string; htmlFor?: string; children: React.ReactNode; note?: React.ReactNode; error?: string }) {
  return (
    <div data-hint={hint} className={`ml-4 sm:ml-6 pr-4 sm:pr-6 border-b ${LINE}`}>
      <div className="flex gap-3 py-[15px]">
        <label htmlFor={htmlFor} className={`w-[86px] shrink-0 text-[15px] leading-6 ${MUTED}`}>{label}</label>
        <div className="flex-1 min-w-0">
          {children}
          {error
            ? <p role="alert" className="mt-1 text-[13px] leading-[18px] text-rose-600 dark:text-rose-400">{error}</p>
            : note && <p className={`mt-1 text-[13px] leading-[18px] ${MUTED}`}>{note}</p>}
        </div>
      </div>
    </div>
  )
}

/** The top of the profile exactly as others will see it. */
function Preview({ banner, avatar, name, handle, onBanner, onAvatar }: { banner: string; avatar: string; name: string; handle: string; onBanner?: () => void; onAvatar?: () => void }) {
  const cover = (
    <>
      <ProfileBanner banner={banner} className="absolute inset-0" />
      {onBanner && (
        <span className="absolute left-3 sm:left-4 top-3 sm:top-4 inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full bg-black/60 text-white text-[13px] font-semibold">
          <Paintbrush className="w-4 h-4" aria-hidden="true" />Change banner
        </span>
      )}
    </>
  )
  const face = (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element -- avatars come from several hosts */}
      <img src={avatar} alt="" className="w-full h-full rounded-full object-cover bg-white border-4 border-white dark:border-black" />
      {onAvatar && (
        <span className="absolute bottom-0 right-0 grid place-items-center w-9 h-9 rounded-full bg-violet-600 text-white border-[3px] border-white dark:border-black">
          <Camera className="w-4 h-4" aria-hidden="true" />
        </span>
      )}
    </>
  )
  const coverClass = "relative block w-full h-[128px] sm:h-[184px] overflow-hidden bg-[#f7f9f9] dark:bg-[#16181c]"
  const faceClass = "absolute left-4 sm:left-6 -bottom-12 block w-24 h-24 sm:w-28 sm:h-28 rounded-full"
  return (
    <div className="relative mb-12">
      {onBanner ? <button type="button" data-offline-ok aria-label="Change banner" onClick={onBanner} className={`${coverClass} cursor-pointer`}>{cover}</button> : <div className={coverClass}>{cover}</div>}
      {onAvatar ? <button type="button" data-offline-ok aria-label={`Change photo of ${name || "your profile"}`} onClick={onAvatar} className={`${faceClass} cursor-pointer active:scale-95 transition-transform`}>{face}</button> : <div className={faceClass}>{face}</div>}
      <div className="absolute left-[124px] sm:left-[152px] right-4 top-full pt-1.5">
        <p className={`truncate text-[18px] leading-[22px] font-extrabold tracking-[-0.01em] ${INK}`}>{name.trim() || "Your name"}</p>
        <p className={`truncate text-[14px] leading-[18px] ${MUTED}`}>@{handle || "username"}</p>
      </div>
    </div>
  )
}

function EditProfileForm({ at, open, profile, formRef, asking, onKeep, onRequestClose, onClose }: {
  at: EditAt
  open: boolean
  profile: ProfileProps
  formRef: React.RefObject<FormState>
  asking: boolean
  onKeep: () => void
  onRequestClose: () => void
  onClose: () => void
}) {
  // What the form started with. It stays put if the profile refreshes while it is open.
  const [start] = useState(() => ({
    fullName: profile.full_name || "",
    username: (profile.username || getUserHandle(profile.full_name)).replace(/^@+/, ""),
    website: profile.website || "",
    bio: profile.bio || "",
    college: profile.college || "",
    banner: isBannerPhoto(profile.banner) ? profile.banner : resolveBannerId(profile.banner, profile.id) as string,
  }))
  const [form, setForm] = useState(start)
  const put = (patch: Partial<typeof start>) => { setForm(f => ({ ...f, ...patch })); setSaveError("") }
  const { fullName, username, website, bio, college, banner } = form

  const [handle, setHandle] = useState<HandleState>({ checking: false, available: null })
  const handleTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const [avatarFile, setAvatarFile] = useState<File | null>(null)
  const [bannerFile, setBannerFile] = useState<{ file: File; url: string } | null>(null) // used while `banner` is its url
  const [placing, setPlacing] = useState<{ file: File; kind: "avatar" | "banner" } | null>(null)
  const [dropping, setDropping] = useState(false)
  const canUploadBanner = useViewer()?.onboarding !== undefined // the database update that allows it comes with this column
  const [chosenAvatar, setChosenAvatar] = useState<string | null>(null) // a Trackr avatar, instead of an upload
  const [previewUrl, setPreviewUrl] = useState<string | null>(profile.avatar_url)
  const [resumeFile, setResumeFile] = useState<File | null>(null)
  const [resumeRemoved, setResumeRemoved] = useState(false)
  const [photoError, setPhotoError] = useState("")
  const [resumeError, setResumeError] = useState("")
  const [saveError, setSaveError] = useState("")
  const [saving, setSaving] = useState(false)

  // The screen on top of the form. It stays mounted while it slides away.
  const [screen, setScreen] = useState<Screen | null>(at === "form" ? null : at)
  const [last, setLast] = useState<Screen>("avatar")
  const [onTop, setOnTop] = useState(at !== "form")
  // Opened straight at the photo or banner: that screen saves and closes by itself
  const [direct, setDirect] = useState(at !== "form")
  const show = (s: Screen) => { setPhotoError(""); setLast(s); setScreen(s); setOnTop(true) }
  const back = useCallback(() => setOnTop(false), [])
  useEffect(() => {
    if (onTop || !screen) return
    const t = setTimeout(() => setScreen(null), 280)
    return () => clearTimeout(t)
  }, [onTop, screen])

  useBackToClose(true, onRequestClose)
  useBackToClose(onTop && !direct, back)
  const stopPlacing = useCallback(() => setPlacing(null), [])
  useBackToClose(!!placing, stopPlacing)

  const photoInput = useRef<HTMLInputElement>(null)
  const scroller = useRef<HTMLFormElement>(null)
  const [scrolled, setScrolled] = useState(false) // the preview is out of sight: a small one takes the title's place
  const resumeInput = useRef<HTMLInputElement>(null)
  const ids = useId()
  const router = useRouter()
  const supabase = createClient()

  const changed =
    (Object.keys(start) as (keyof typeof start)[]).some(k => form[k] !== start[k]) ||
    !!avatarFile || (!!chosenAvatar && chosenAvatar !== profile.avatar_url) || !!resumeFile || (resumeRemoved && !!profile.resume_name)
  useEffect(() => { formRef.current = { dirty: changed, back: placing ? stopPlacing : onTop && !direct ? back : null } }, [changed, onTop, direct, back, placing, stopPlacing, formRef])
  useEffect(() => () => clearTimeout(handleTimer.current), [])
  // Free the picture picked from the phone when it is replaced or the form closes
  useEffect(() => () => { if (previewUrl?.startsWith("blob:")) URL.revokeObjectURL(previewUrl) }, [previewUrl])
  useEffect(() => () => { if (bannerFile) URL.revokeObjectURL(bannerFile.url) }, [bannerFile])

  const takenBy = async (name: string) => {
    const { data } = await supabase
      .from("profiles")
      .select("id")
      .ilike("username", name.replace(/[\\%_]/g, "\\$&"))
      .neq("id", profile.id)
      .limit(1)
    return !!data?.length
  }

  const changeUsername = (value: string) => {
    const clean = cleanUsername(value).replace(/\s+/g, "")
    put({ username: clean })
    clearTimeout(handleTimer.current)
    if (!clean || clean.toLowerCase() === start.username.toLowerCase()) { setHandle({ checking: false, available: null }); return }
    const format = validateUsernameFormat(clean)
    if (!format.valid) { setHandle({ checking: false, available: false, error: format.error }); return }
    setHandle({ checking: true, available: null })
    handleTimer.current = setTimeout(async () => {
      const taken = await takenBy(clean).catch(() => false)
      setForm(now => {
        // Ignore the answer if the name was changed again meanwhile
        if (now.username === clean) setHandle(taken ? { checking: false, available: false, error: `@${clean} is taken. Try another.` } : { checking: false, available: true })
        return now
      })
    }, 350)
  }

  const pickPhoto = async (file?: File) => {
    if (photoInput.current) photoInput.current.value = "" // so the same file can be picked again
    if (!file || (screen !== "avatar" && screen !== "banner")) return
    const check = validateFileSecurity(file, PICKED_PHOTO)
    if (!check.valid) { setPhotoError(file.size > PICKED_PHOTO.maxSizeBytes ? "This picture is over 25 MB. Pick a smaller one." : "Pick a JPG, PNG or WebP picture."); return }
    try { await checkImageFile(file) } catch (err) { setPhotoError(moderationMessage(err) || "This picture couldn't be opened. Try another one."); return }
    setPhotoError("")
    setSaveError("")
    setPlacing({ file, kind: screen })
  }

  /** Moved into place: this part of the picture is what gets uploaded */
  const placed = (photo: File) => {
    void startPhotoCheck(photo)
    const url = URL.createObjectURL(photo)
    if (placing?.kind === "banner") {
      setBannerFile({ file: photo, url })
      put({ banner: url })
    } else {
      setAvatarFile(photo)
      setChosenAvatar(null)
      setPreviewUrl(url)
    }
    setPlacing(null)
  }

  const pickAvatar = (src: string) => {
    setPhotoError("")
    setSaveError("")
    setAvatarFile(null)
    setChosenAvatar(src)
    setPreviewUrl(src)
  }

  const pickResume = (file?: File) => {
    if (!file) return
    const check = validateFileSecurity(file, RESUME_UPLOAD_CONSTRAINTS)
    if (!check.valid) { setResumeError(check.error || "Choose a PDF or Word file under 5 MB."); return }
    setResumeError("")
    setResumeFile(file)
    setResumeRemoved(false)
  }

  const save = async () => {
    if (saving || !changed) return
    const cleanU = cleanUsername(username)
    const format = validateUsernameFormat(cleanU)
    if (!format.valid || handle.available === false) {
      setHandle(h => ({ checking: false, available: false, error: h.error || format.error || "Choose another username." }))
      if (direct) { setDirect(false); back() }
      document.getElementById(`${ids}-username`)?.focus()
      return
    }
    setSaving(true)
    setSaveError("")
    try {
      const { data: authData } = await supabase.auth.getUser()
      if (!authData.user || authData.user.id !== profile.id) throw new Error("You're signed out. Sign in again to save.")

      if (cleanU.toLowerCase() !== start.username.toLowerCase() && await takenBy(cleanU)) {
        setHandle({ checking: false, available: false, error: `@${cleanU} is taken. Try another.` })
        return
      }

      const cleanFullName = sanitizeText(fullName, NAME_MAX)
      const cleanBio = sanitizeText(bio, BIO_MAX)
      const cleanCollege = sanitizeText(college, 150)
      const cleanWebsite = sanitizeText(website.trim(), 200)

      // Only what changed: an old name does not stop someone from adding a photo
      await checkWords(...([[cleanFullName, profile.full_name], [cleanBio, profile.bio], [cleanCollege, profile.college], [cleanWebsite, start.website], [cleanU, start.username]] as const).map(([now, old]) => now === old ? null : now))

      const newBanner = bannerFile && banner === bannerFile.url ? bannerFile.file : null
      await Promise.all([avatarFile && checkPhoto(avatarFile), newBanner && checkPhoto(newBanner)])

      // The uploads and the account's own copy of the link don't depend on each other
      const [avatarUrl, finalResumeUrl, , bannerValue] = await Promise.all([
        avatarFile ? uploadFile(supabase, "avatars", profile.id, avatarFile) : chosenAvatar ?? profile.avatar_url,
        resumeFile ? uploadFile(supabase, "resumes", profile.id, resumeFile) : resumeRemoved ? null : profile.resume_url ?? null,
        website !== start.website
          ? supabase.auth.updateUser({ data: { website: cleanWebsite, link: cleanWebsite } }).catch(err => console.warn("Could not update auth user_metadata:", err))
          : null,
        newBanner ? uploadFile(supabase, "avatars", profile.id, newBanner) : banner,
      ])
      const finalResumeName = resumeFile ? sanitizeText(resumeFile.name, 100) : resumeRemoved ? null : profile.resume_name ?? null

      const updatePayload: Record<string, string | null> = {
        full_name: cleanFullName,
        bio: cleanBio,
        college: cleanCollege,
        avatar_url: avatarUrl,
        resume_url: finalResumeUrl,
        resume_name: finalResumeName,
        username: cleanU,
        website: cleanWebsite,
      }
      // Someone who never picked a banner keeps the automatic one
      let bannerSaved = banner !== start.banner
      if (bannerSaved) updatePayload.banner = bannerValue

      let { error } = await supabase
        .from('profiles')
        .update(updatePayload)
        .eq('id', profile.id)

      // Graceful fallback if database columns (e.g. 'website' or 'username') do not exist yet in public.profiles table
      if (error) {
        const errorMsg = (error.message || '').toLowerCase()
        const isColumnMissing = 
          error.code === 'PGRST204' || 
          error.code === '42703' || 
          errorMsg.includes('schema cache') || 
          errorMsg.includes('does not exist') ||
          // a banner the database doesn't allow yet (its update file hasn't been run)
          (error.code === '23514' && errorMsg.includes('banner'))

        if (isColumnMissing) {
          let hasChanges = false
          if (errorMsg.includes('website')) {
            delete updatePayload.website
            hasChanges = true
          }
          if (errorMsg.includes('banner')) {
            if (newBanner) throw new Error("Banner photos aren't available yet. Pick one of the scenes for now.")
            delete updatePayload.banner
            bannerSaved = false
            hasChanges = true
          }
          if (errorMsg.includes('username')) {
            delete updatePayload.username
            hasChanges = true
          }

          if (hasChanges) {
            const retryRes = await supabase
              .from('profiles')
              .update(updatePayload)
              .eq('id', profile.id)
            error = retryRes.error
          }
        }
      }

      if (error) {
        if (error.code === '23505') {
          throw new Error(`Username @${cleanU} is already taken.`)
        }
        // What the database says is for the log, except when it says why the text isn't allowed
        if (!moderationMessage(error)) console.error("Saving the profile failed:", error)
        throw moderationMessage(error) ? error : new Error("Couldn't save your profile. Try again.")
      }

      window.dispatchEvent(
        new CustomEvent("profile-updated", {
          detail: {
            full_name: cleanFullName,
            username: cleanU,
            bio: cleanBio,
            college: cleanCollege,
            avatar_url: avatarUrl,
            resume_url: finalResumeUrl,
            resume_name: finalResumeName,
            website: cleanWebsite,
            ...(bannerSaved ? { banner: bannerValue } : {}),
          }
        })
      )
      onClose()
      // After the screen has slid away, so the refresh never makes it stutter
      setTimeout(() => router.refresh(), 350)
    } catch (err) {
      console.error("Error updating profile:", err)
      setSaveError(moderationMessage(err) || (err as { message?: string })?.message || "Couldn't save your profile. Try again.")
    } finally {
      setSaving(false)
    }
  }

  const avatar = previewUrl || `https://ui-avatars.com/api/?name=${encodeURIComponent(fullName || "User")}&background=7C3AED&color=fff`
  const resumeName = resumeFile?.name ?? (resumeRemoved ? null : profile.resume_name)
  const canSave = changed && !saving && !handle.checking && handle.available !== false
  // The last step of the first-time setup: nothing has to be filled in to get to its last screen
  const { stage, setup } = useSetup()
  const canFinish = open && stage === "tour" && setup?.step === "details" && !changed && !saving
  const finishSetup = () => { onClose(); nextStep() }
  const picking = screen ?? last
  const hint = useSetupHint(open && !asking && !saving && !placing, {
    screen: onTop ? picking : null,
    photoPicked: !!avatarFile || (!!chosenAvatar && chosenAvatar !== profile.avatar_url),
    bannerPicked: banner !== start.banner, bannerUpload: canUploadBanner,
    changed: canSave, canFinish,
    bio, college, website,
  })

  return (
    <>
      <div className="ep-form absolute inset-0 flex flex-col" data-behind={onTop || undefined} inert={onTop}>
        <header className={`shrink-0 flex items-center gap-2 h-14 px-2 sm:px-3 border-b ${LINE}`}>
          <button type="button" data-offline-ok aria-label="Close" onClick={onRequestClose} className={ROUND}><X className="w-[22px] h-[22px]" aria-hidden="true" /></button>
          <div className="relative flex-1 min-w-0 h-full overflow-hidden">
            <h2 className={`absolute inset-0 flex items-center text-[19px] font-extrabold tracking-[-0.01em] transition-[transform,opacity] duration-200 ${INK} ${scrolled ? "opacity-0 -translate-y-3" : ""}`}>Edit profile</h2>
            <div aria-hidden="true" className={`absolute inset-0 flex items-center gap-2.5 transition-[transform,opacity] duration-200 ${scrolled ? "" : "opacity-0 translate-y-3"}`}>
              {/* eslint-disable-next-line @next/next/no-img-element -- avatars come from several hosts */}
              <img src={stillAvatar(avatar) || avatar} alt="" className="w-9 h-9 shrink-0 rounded-full object-cover bg-white" />
              <div className="min-w-0">
                <p className={`truncate text-[15px] leading-[19px] font-bold ${INK}`}>{fullName.trim() || "Your name"}</p>
                <p className={`truncate text-[13px] leading-4 ${MUTED}`}>{bio.trim() || `@${username}`}</p>
              </div>
            </div>
          </div>
          <button
            type="button"
            data-hint="save"
            data-offline-ok={canFinish || undefined}
            onClick={canFinish ? finishSetup : save}
            disabled={!canSave && !canFinish}
            className="relative mr-1.5 h-9 min-w-[72px] px-5 rounded-full bg-violet-600 text-white text-[14px] font-bold cursor-pointer active:scale-[0.96] transition-[transform,opacity] disabled:opacity-40 disabled:cursor-default"
          >
            <span className={saving ? "invisible" : ""}>{canFinish ? "Done" : "Save"}</span>
            {saving && <Loader2 className="absolute inset-0 m-auto w-4 h-4 animate-spin" aria-label="Saving" />}
          </button>
        </header>

        <form
          ref={scroller}
          onScroll={e => setScrolled(e.currentTarget.scrollTop > 150)}
          onSubmit={e => { e.preventDefault(); void save() }}
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain no-scrollbar pb-[max(2.5rem,env(safe-area-inset-bottom))]"
        >
          {saveError && !direct && <p role="alert" className="px-4 sm:px-6 py-3 text-[14px] leading-5 font-medium text-rose-700 dark:text-rose-300 bg-rose-500/10">{saveError}</p>}
          <Preview banner={banner} avatar={avatar} name={fullName} handle={username} onBanner={() => show("banner")} onAvatar={() => show("avatar")} />

          <div className="pt-3">
            <div data-hint="name">
            <Row label="Name" htmlFor={`${ids}-name`}>
              <input id={`${ids}-name`} value={fullName} onChange={e => put({ fullName: e.target.value })} maxLength={NAME_MAX} autoComplete="name" enterKeyHint="done" placeholder="Your name" className={`${FIELD} font-semibold`} />
            </Row>
            <Row
              label="Username"
              htmlFor={`${ids}-username`}
              error={handle.available === false ? handle.error || "That username isn't available." : undefined}
              note={handle.available ? "Available" : undefined}
            >
              <div className="flex items-center">
                <span aria-hidden="true" className={`text-[16px] leading-6 ${MUTED}`}>@</span>
                <input id={`${ids}-username`} value={username} onChange={e => changeUsername(e.target.value)} maxLength={20} autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="off" enterKeyHint="done" aria-invalid={handle.available === false} placeholder="username" className={FIELD} />
                {handle.checking && <Loader2 className={`w-4 h-4 shrink-0 animate-spin ${MUTED}`} aria-label="Checking" />}
                {handle.available && <Check className="w-[18px] h-[18px] shrink-0 text-emerald-600 dark:text-emerald-400" strokeWidth={2.6} aria-hidden="true" />}
              </div>
            </Row>
            </div>
            <Row label="Bio" hint="bio" htmlFor={`${ids}-bio`} note={bio.length > BIO_MAX - 100 ? `${BIO_MAX - bio.length} characters left` : undefined}>
              <textarea id={`${ids}-bio`} value={bio} onChange={e => put({ bio: e.target.value })} maxLength={BIO_MAX} rows={1} placeholder="What you study, what you're building" className={`${FIELD} block resize-none [field-sizing:content] min-h-6 max-h-48`} />
            </Row>
            <Row label="College" hint="college">
              <button type="button" data-offline-ok aria-label={college ? `College: ${college}. Change` : "Add your college"} onClick={() => show("college")} className="flex w-full items-start gap-2 text-left cursor-pointer">
                <span className={`flex-1 min-w-0 text-[16px] leading-6 ${college ? INK : MUTED}`}>{college || "Add your college"}</span>
                <ChevronRight className={`mt-0.5 w-5 h-5 shrink-0 ${MUTED}`} aria-hidden="true" />
              </button>
            </Row>
            <Row label="Link" hint="website" htmlFor={`${ids}-link`}>
              <input id={`${ids}-link`} value={website} onChange={e => put({ website: e.target.value })} maxLength={200} inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="url" enterKeyHint="done" placeholder="github.com/you" className={FIELD} />
            </Row>
            <Row label="Resume" error={resumeError || undefined} note={resumeName ? undefined : "PDF or Word, up to 5 MB"}>
              {resumeName ? (
                <div className="flex items-center gap-2">
                  <FileText className="w-5 h-5 shrink-0 text-violet-600 dark:text-violet-400" aria-hidden="true" />
                  <span className={`flex-1 min-w-0 truncate text-[16px] leading-6 ${INK}`}>{resumeName}</span>
                  <button type="button" data-offline-ok onClick={() => resumeInput.current?.click()} className="-my-2 h-10 px-2 text-[14px] font-semibold text-violet-700 dark:text-violet-400 cursor-pointer">Replace</button>
                  <button
                    type="button"
                    data-offline-ok
                    aria-label="Remove resume"
                    onClick={() => { setResumeFile(null); setResumeRemoved(true); setSaveError(""); if (resumeInput.current) resumeInput.current.value = "" }}
                    className={`-my-2 -mr-2 grid place-items-center w-10 h-10 rounded-full cursor-pointer hover:bg-rose-500/10 hover:text-rose-600 ${MUTED}`}
                  >
                    <Trash2 className="w-[18px] h-[18px]" aria-hidden="true" />
                  </button>
                </div>
              ) : (
                <button type="button" data-offline-ok onClick={() => resumeInput.current?.click()} className="w-full text-left text-[16px] leading-6 font-semibold text-violet-700 dark:text-violet-400 cursor-pointer">Add a file</button>
              )}
            </Row>
          </div>
          {/* Enter in a field saves */}
          <button type="submit" hidden />
        </form>
      </div>

      {screen && (
        <section aria-label={picking === "college" ? "College" : picking === "banner" ? "Banner" : "Photo"} data-out={!onTop || undefined} data-first={direct || undefined}
          onDragOver={e => { if (picking === "college" || (picking === "banner" && !canUploadBanner)) return; e.preventDefault(); setDropping(true) }}
          onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropping(false) }}
          onDrop={e => { e.preventDefault(); setDropping(false); if (picking === "avatar" || canUploadBanner) void pickPhoto(e.dataTransfer.files?.[0]) }}
          className="ep-screen absolute inset-0 z-10 flex flex-col bg-white dark:bg-black">
          <header className={`shrink-0 flex items-center gap-2 h-14 px-2 sm:px-3 border-b ${LINE}`}>
            {direct
              ? <button type="button" data-offline-ok aria-label="Close" onClick={onRequestClose} className={ROUND}><X className="w-[22px] h-[22px]" aria-hidden="true" /></button>
              : <button type="button" data-offline-ok aria-label="Back to edit profile" onClick={back} className={ROUND}><ArrowLeft className="w-[22px] h-[22px]" aria-hidden="true" /></button>}
            <h2 className={`flex-1 text-[19px] font-extrabold tracking-[-0.01em] ${INK}`}>{picking === "college" ? "Your college" : picking === "banner" ? "Choose a banner" : "Choose a photo"}</h2>
            {direct ? (
              <button type="button" data-hint="save-photo" onClick={save} disabled={!canSave} className="relative mr-1.5 h-9 min-w-[72px] px-5 rounded-full bg-violet-600 text-white text-[14px] font-bold cursor-pointer active:scale-[0.96] transition-[transform,opacity] disabled:opacity-40 disabled:cursor-default">
                <span className={saving ? "invisible" : ""}>Save</span>
                {saving && <Loader2 className="absolute inset-0 m-auto w-4 h-4 animate-spin" aria-label="Saving" />}
              </button>
            ) : picking !== "college" && <button type="button" data-offline-ok data-hint="save-photo" onClick={back} className="mr-1.5 h-9 px-4 rounded-full text-[15px] font-bold text-violet-700 dark:text-violet-400 hover:bg-violet-500/10 cursor-pointer">Done</button>}
          </header>
          {picking === "college" ? (
            <div className="flex-1 min-h-0"><CollegeSearch value={college} onPick={name => { put({ college: name }); back() }} /></div>
          ) : (
            <>
              <div className="shrink-0"><Preview banner={banner} avatar={avatar} name={fullName} handle={username} /></div>
              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain no-scrollbar px-4 sm:px-6 pt-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
                {(photoError || (direct && saveError)) && <p role="alert" className="mb-4 text-[14px] leading-5 text-rose-600 dark:text-rose-400">{photoError || saveError}</p>}
                {picking === "avatar" ? (
                  <>
                    <div role="radiogroup" aria-label="Photo" className="grid grid-cols-4 sm:grid-cols-6 gap-4">
                      <button type="button" data-offline-ok data-hint="upload" aria-label="Upload a photo" onClick={() => photoInput.current?.click()} className={`relative aspect-square rounded-full grid place-items-center cursor-pointer active:scale-95 transition-transform bg-violet-500/10 text-violet-700 dark:text-violet-300 ${dropping ? "scale-110 ring-[3px] ring-violet-600" : avatarFile ? "ring-[3px] ring-violet-600 ring-offset-[3px] ring-offset-white dark:ring-offset-black" : ""}`}>
                        <ImagePlus className="w-6 h-6" aria-hidden="true" />
                      </button>
                      {TRACKR_AVATARS.map(a => {
                        const on = previewUrl === a.src
                        return (
                          <button key={a.id} type="button" role="radio" aria-checked={on} aria-label={a.name} data-offline-ok onClick={() => pickAvatar(a.src)} className={`aspect-square rounded-full cursor-pointer active:scale-95 transition-transform ${on ? "ring-[3px] ring-violet-600 ring-offset-[3px] ring-offset-white dark:ring-offset-black" : ""}`}>
                            {/* Standing still; the preview above is the live one */}
                            {/* eslint-disable-next-line @next/next/no-img-element -- SVG */}
                            <img src={stillAvatar(a.src)!} alt="" width={76} height={76} decoding="async" className="w-full h-full rounded-full" />
                          </button>
                        )
                      })}
                    </div>
                  </>
                ) : (
                  <div role="radiogroup" aria-label="Banner" className="grid grid-cols-2 gap-x-3 gap-y-4">
                    {canUploadBanner && (
                      <button type="button" data-offline-ok onClick={() => photoInput.current?.click()} className="text-left cursor-pointer active:scale-[0.98] transition-transform">
                        <span data-hint="upload" className={`relative grid place-items-center aspect-[5/2] rounded-2xl overflow-hidden bg-violet-500/10 text-violet-700 dark:text-violet-300 ${dropping ? "ring-[3px] ring-violet-600 bg-violet-500/20" : isBannerPhoto(banner) ? "ring-[3px] ring-violet-600 ring-offset-[3px] ring-offset-white dark:ring-offset-black" : ""}`}>
                          {isBannerPhoto(banner) && <ProfileBanner banner={banner} className="absolute inset-0" />}
                          <ImagePlus className={`relative w-6 h-6 ${isBannerPhoto(banner) ? "box-content p-2 rounded-full bg-black/60 text-white" : ""}`} aria-hidden="true" />
                        </span>
                        <span className={`mt-2 block text-[14px] leading-5 ${isBannerPhoto(banner) ? "font-bold" : ""} ${INK}`}>{dropping ? "Drop it here" : isBannerPhoto(banner) ? "Your photo" : "Upload a photo"}</span>
                      </button>
                    )}
                    {PROFILE_BANNERS.map(b => {
                      const on = banner === b.id
                      return (
                        <button key={b.id} type="button" role="radio" aria-checked={on} data-offline-ok onClick={() => put({ banner: b.id })} className="text-left cursor-pointer active:scale-[0.98] transition-transform">
                          <span data-hint={b.id === PROFILE_BANNERS[0].id && !canUploadBanner ? "upload" : undefined} className={`bn-still relative block aspect-[5/2] rounded-2xl overflow-hidden ${on ? "ring-[3px] ring-violet-600 ring-offset-[3px] ring-offset-white dark:ring-offset-black" : ""}`}>
                            <ProfileBanner banner={b.id} className="absolute inset-0" />
                          </span>
                          <span className={`mt-2 flex items-center gap-1 text-[14px] leading-5 ${on ? `font-bold ${INK}` : MUTED}`}>{b.name}{on && <Check className="w-4 h-4 text-violet-600 dark:text-violet-400" strokeWidth={2.8} aria-hidden="true" />}</span>
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>
            </>
          )}
        </section>
      )}

      {placing && <PhotoPositioner file={placing.file} kind={placing.kind} face={avatar} onDone={placed} onBack={stopPlacing} />}

      {hint && <SetupHint {...hint} />}

      {asking && (
        <div className="absolute inset-0 z-20 flex items-end bg-black/45 animate-in fade-in duration-150" onClick={onKeep}>
          <div role="alertdialog" aria-labelledby={`${ids}-ask`} onClick={e => e.stopPropagation()} className="ep-ask w-full rounded-t-3xl bg-white dark:bg-[#16181c] px-5 sm:px-6 pt-6 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
            <p id={`${ids}-ask`} className={`text-[19px] font-extrabold ${INK}`}>Discard your changes?</p>
            <p className={`mt-1 text-[15px] leading-5 ${MUTED}`}>Your profile will stay the way it was.</p>
            <div className="mt-5 flex gap-3">
              <button type="button" autoFocus data-offline-ok onClick={onKeep} className={`flex-1 h-12 rounded-full border border-[#cfd9de] dark:border-[#536471] text-[15px] font-bold cursor-pointer ${INK}`}>Keep editing</button>
              <button type="button" data-offline-ok onClick={onClose} className="flex-1 h-12 rounded-full bg-rose-600 text-white text-[15px] font-bold cursor-pointer">Discard</button>
            </div>
          </div>
        </div>
      )}

      <input ref={photoInput} type="file" accept="image/jpeg,image/png,image/webp,image/jpg" className="hidden" onChange={e => void pickPhoto(e.target.files?.[0])} />
      <input ref={resumeInput} type="file" accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document" className="hidden" onChange={e => pickResume(e.target.files?.[0])} />
    </>
  )
}
