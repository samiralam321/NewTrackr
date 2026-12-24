'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import { usePathname, useRouter } from 'next/navigation'
import { Download } from 'lucide-react'
import { usePWA } from '@/lib/hooks/use-pwa'
import { isPhoneLayout } from '@/lib/layout-width'
import { installOverlayHistory } from '@/lib/overlay-history'
import type { InstallView } from './install-sheet'

const loadSheet = () => import('./install-sheet')
const InstallSheet = dynamic(loadSheet, { ssr: false })

const PWA_INSTALLED_KEY = 'trackr_pwa_installed'
const PWA_SESSION_DISMISSED_KEY = 'trackr_pwa_dismissed_session'
// "2": the redesigned card is offered again to people who put the old one off
const PWA_PROMPT_COUNT_KEY = 'trackr_pwa_prompt_count2'
const PWA_SNOOZE_UNTIL_KEY = 'trackr_pwa_snooze_until2'
const MAX_PROMPT_COUNT = 3
const PHONE_DELAY_MS = 1200 // on phones it opens with the first visit
const COMPUTER_DELAY_MS = 12000
const SNOOZE_MS = 7 * 24 * 60 * 60 * 1000
const OPEN_EVENT = 'trackr:install'

/** Browsers inside other apps can't install anything */
const insideOtherApp = () => /; wv\)|FBAN|FBAV|Instagram|LinkedInApp|Snapchat|Telegram/i.test(navigator.userAgent)

/** Installed earlier, and still there? The note about it stays behind when someone removes the app. */
async function stillInstalled() {
  try {
    if (localStorage.getItem(PWA_INSTALLED_KEY) !== 'true') return false
    if (!window.__deferredPrompt) { // Chrome only offers to install what isn't there
      const nav = navigator as Navigator & { getInstalledRelatedApps?: () => Promise<unknown[]> }
      if (!nav.getInstalledRelatedApps || (await nav.getInstalledRelatedApps()).length) return true
    }
    localStorage.removeItem(PWA_INSTALLED_KEY)
    return false
  } catch { return true }
}

/** Something the person is in the middle of: setting up, typing, or another sheet */
const isOccupied = () =>
  document.hidden ||
  document.documentElement.hasAttribute('data-setup') ||
  !!document.activeElement?.matches('input, textarea, select, [contenteditable="true"]') ||
  [...document.querySelectorAll('[aria-modal="true"]')].some(e => !e.closest('[inert]'))

const remember = (key: string, value: string, store: 'localStorage' | 'sessionStorage' = 'localStorage') => {
  try { window[store].setItem(key, value) } catch {}
}

export function InstallPWA() {
  const { isMounted, isStandalone, isIOS, isAndroid, isInstalled, canInstall, promptInstall } = usePWA()
  const [open, setOpen] = useState(false)
  const [used, setUsed] = useState(false)
  const [phone, setPhone] = useState(true)
  const [view, setView] = useState<InstallView>('offer')
  const [busy, setBusy] = useState(false)
  // In a chat it would cover the text box
  const pathname = usePathname(), router = useRouter()
  const inChat = !!pathname?.startsWith('/messages')
  const shown = useRef(false)

  const show = useCallback((first: InstallView) => {
    shown.current = true
    setPhone(isPhoneLayout())
    setView(first)
    setBusy(false)
    setUsed(true)
    setOpen(true)
  }, [])

  // The phone's Back button closes the sheet on the public pages too. In the app the app shell sees to it.
  useEffect(() => installOverlayHistory((href, replace) => (replace ? router.replace(href) : router.push(href))), [pathname, router])

  // By itself. On the front page every time it is opened on a phone; inside the app now and then, at most three times.
  useEffect(() => {
    if (!isMounted || isStandalone || inChat || shown.current) return
    // "Desktop site" on a phone says it is a computer
    const mobile = isIOS || isAndroid || document.documentElement.classList.contains('phone-desktop-mode')
    if (!canInstall && !mobile) return
    if (insideOtherApp()) return
    let count = 0
    try {
      count = parseInt(localStorage.getItem(PWA_PROMPT_COUNT_KEY) || '0', 10)
      const front = pathname === '/' && mobile
      if (!front && sessionStorage.getItem(PWA_SESSION_DISMISSED_KEY) === 'true') return
      if (!front && count >= MAX_PROMPT_COUNT) return
      if (!front && parseInt(localStorage.getItem(PWA_SNOOZE_UNTIL_KEY) || '0', 10) > Date.now()) return
    } catch { return }

    let timer = 0, gone = false
    const ask = async () => {
      if (await stillInstalled() || gone) return
      if (isOccupied()) { timer = window.setTimeout(ask, 2500); return }
      // The code and the picture first, so the sheet slides up complete
      const picture = new Image()
      picture.src = '/install-scene.webp'
      try { await Promise.all([loadSheet(), picture.decode().catch(() => {})]) } catch { return }
      if (gone || shown.current) return
      if (isOccupied()) { timer = window.setTimeout(ask, 2500); return }
      remember(PWA_PROMPT_COUNT_KEY, String(count + 1))
      show('offer')
    }
    timer = window.setTimeout(ask, isPhoneLayout() ? PHONE_DELAY_MS : COMPUTER_DELAY_MS)
    return () => { gone = true; window.clearTimeout(timer) }
  }, [isMounted, isStandalone, canInstall, isIOS, isAndroid, inChat, pathname, show])

  // The "Install App" buttons, when the browser can't do it right away
  useEffect(() => {
    const onAsk = () => show('steps')
    window.addEventListener(OPEN_EVENT, onAsk)
    return () => window.removeEventListener(OPEN_EVENT, onAsk)
  }, [show])

  // Installed, from here or from the browser's own menu
  useEffect(() => {
    if (!isInstalled || isStandalone) return
    remember(PWA_INSTALLED_KEY, 'true')
  }, [isInstalled, isStandalone])
  useEffect(() => {
    const onInstalled = () => { remember(PWA_INSTALLED_KEY, 'true'); setView('done') }
    window.addEventListener('appinstalled', onInstalled)
    return () => window.removeEventListener('appinstalled', onInstalled)
  }, [])
  useEffect(() => {
    if (view !== 'done' || !open) return
    const t = setTimeout(() => setOpen(false), 4500)
    return () => clearTimeout(t)
  }, [view, open])

  const close = useCallback(() => {
    remember(PWA_SESSION_DISMISSED_KEY, 'true', 'sessionStorage')
    remember(PWA_SNOOZE_UNTIL_KEY, String(Date.now() + SNOOZE_MS))
    setOpen(false)
  }, [])

  const install = async () => {
    if (isIOS) { setView('steps'); return }
    setBusy(true)
    // On a first visit Chrome often gets ready only after the first tap, so give it a moment
    for (let i = 0; i < 20 && !window.__deferredPrompt; i++) await new Promise(r => setTimeout(r, 100))
    if (!window.__deferredPrompt) setView('steps')
    else if (await promptInstall()) setView('done')
    setBusy(false)
  }

  if (!used) return null
  return <InstallSheet open={open && !inChat} phone={phone} mobile={phone || isIOS || isAndroid} view={view} ios={isIOS} ready={canInstall} busy={busy} onInstall={install} onClose={close} />
}

export function InstallButton({ className = "", iconClassName = "w-4 h-4", textClassName = "" }: {
  className?: string
  iconClassName?: string
  textClassName?: string
}) {
  const { isMounted, isStandalone, isIOS, canInstall, promptInstall } = usePWA()

  if (isMounted && isStandalone) return null

  const handleClick = () => {
    if (canInstall && !isIOS) promptInstall()
    else window.dispatchEvent(new Event(OPEN_EVENT))
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      className={className || "flex items-center gap-4 px-4 py-2.5 rounded-full font-medium text-violet-600 dark:text-violet-400 hover:bg-violet-50 dark:hover:bg-violet-950/30 transition-colors text-left cursor-pointer w-full"}
    >
      <Download className={`${iconClassName} shrink-0`} />
      <span className={textClassName}>Install App</span>
    </button>
  )
}
