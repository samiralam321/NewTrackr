import type { Pose } from "@/components/guide/tracky"
import { isPhoneLayout } from "@/lib/layout-width"

/**
 * What makes Tracky look alive on his button: he follows the finger or the mouse, looks where the feed is going,
 * reads the post in the middle of the screen, makes a face at it, and dozes off when nobody is there.
 * Everything is written straight to his two halves (data-pose, --lx, --ly), so React draws nothing. He is only touched
 * when his look really changes, and between moments nothing runs but one slow timer.
 */
export function wakeSenses({ back, front, busyUntil, onScrollDown }: {
  back: HTMLElement
  front: HTMLElement
  /** Greeting or celebrating: that goes first */
  busyUntil: () => number
  onScrollDown: () => void
}): () => void {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return () => {}
  const both = [back, front]
  // On a phone he sits over the feed, so he hides behind the pencil while it runs, and nothing of him is drawn then
  let away = false
  const hide = (next: boolean) => {
    if (next === away) return
    away = next
    both.forEach(e => e.toggleAttribute("data-away", next))
  }
  const phone = isPhoneLayout()
  // The feed is to his left on a phone, to his right on a computer
  const side = phone ? -0.5 : 0.75

  let x = 0, y = 0
  const look = (nx: number, ny: number) => {
    const q = (n: number) => Math.round(Math.max(-1, Math.min(1, n)) * 4) / 4
    nx = q(nx); ny = q(ny)
    if (nx === x && ny === y) return
    x = nx; y = ny
    back.style.setProperty("--lx", String(x))
    back.style.setProperty("--ly", String(y))
  }

  // Where he sits only changes with the window
  let seat: { x: number; y: number } | null = null
  const forget = () => { seat = null }
  const lookAt = (px: number, py: number) => {
    if (!seat) { const r = back.getBoundingClientRect(); seat = { x: r.left + r.width / 2, y: r.top + r.height / 2 } }
    const dx = px - seat.x, dy = py - seat.y, far = Math.hypot(dx, dy) + 70
    look((dx / far) * 1.2, (dy / far) * 1.2)
  }

  let moodTimer: ReturnType<typeof setTimeout> | undefined, asleep = false
  const mood = (pose: Pose, ms: number) => {
    if (Date.now() < busyUntil()) return
    both.forEach(e => e.setAttribute("data-pose", pose))
    clearTimeout(moodTimer)
    if (ms) moodTimer = setTimeout(() => { if (Date.now() >= busyUntil()) both.forEach(e => e.setAttribute("data-pose", "idle")) }, ms)
  }

  let lastInput = 0
  const input = () => {
    lastInput = Date.now()
    if (asleep) { asleep = false; mood("wow", 650) }
  }

  // A look at the post in the middle, and what he makes of it. Each one once, and not at every stop.
  let after: ReturnType<typeof setTimeout> | undefined, seen: Element | null = null, seenAt = 0, reacting = false
  const then = (ms: number, run: () => void) => { clearTimeout(after); after = setTimeout(run, ms) }
  const rest = () => { reacting = false; if (phone) look(0, 0) }
  const react = (post: Element | null | undefined) => {
    if (!post || post === seen || Date.now() - seenAt < 3500 || Date.now() < busyUntil()) return then(500, rest)
    seen = post
    reacting = true
    seenAt = Date.now()
    const r = post.getBoundingClientRect()
    lookAt(r.left + r.width / 2, Math.max(60, Math.min(innerHeight - 60, r.top + r.height / 2)))
    then(550, () => {
      const long = (post.textContent?.length ?? 0) > 170
      if (post.querySelector("pre")) mood("think", 2300)
      else if ([...post.querySelectorAll("img")].some(i => i.clientWidth > 150)) mood("wow", 1300)
      else if (long) { back.setAttribute("data-read", ""); then(2300, () => { back.removeAttribute("data-read"); mood("think", 1500); then(1500, rest) }); return }
      else mood("wink", 700)
      then(1500, rest)
    })
  }
  const middle = () => document.elementFromPoint(innerWidth * (phone ? 0.42 : 0.5), innerHeight * 0.42)?.closest("article")

  let list: Element | null = null, top = 0, left = 0, at = 0, speed = 0, finger: { x: number; y: number } | null = null
  let going = "", windy = false
  let scrolling = false, stopTimer: ReturnType<typeof setTimeout> | undefined
  const size = new WeakMap<Element, boolean>()
  const onScroll = (e: Event) => {
    const t = e.target === document ? document.scrollingElement : e.target
    if (!(t instanceof Element)) return
    if (!size.has(t)) size.set(t, t.clientHeight > 240 && !t.closest("[aria-modal='true'], .jm-chat"))
    if (!size.get(t)) return
    const now = performance.now()
    if (t !== list) { list = t; top = t.scrollTop; left = t.scrollLeft; at = now; return }
    const dy = t.scrollTop - top, dx = t.scrollLeft - left
    if (Math.abs(dy) < 6 && Math.abs(dx) < 6) return
    top += dy; left += dx
    speed = speed * 0.6 + (Math.abs(dy) / Math.max(8, now - at)) * 0.4
    at = now
    input()
    scrolling = true
    reacting = false
    clearTimeout(after)
    back.removeAttribute("data-read")
    if (Math.abs(dx) > Math.abs(dy)) look(Math.sign(dx), 0)
    else {
      // While the feed moves he only changes with its direction, and when it gets fast: every change is a repaint
      const way = dy > 0 ? "down" : "up"
      if (way !== going) {
        going = way
        windy = false
        if (dy > 0) onScrollDown()
        if (phone) hide(dy > 0)
        look(finger ? (finger.x / innerWidth) * 1.6 - 1.2 : side, Math.sign(dy))
      }
      if (!windy && !away && speed > 1.6) {
        windy = true
        both.forEach(el => el.setAttribute("data-wind", way))
        if (speed > 4 && back.getAttribute("data-pose") === "idle") mood("wow", 900)
      }
    }
    clearTimeout(stopTimer)
    stopTimer = setTimeout(() => {
      scrolling = false
      speed = 0
      going = ""
      windy = false
      both.forEach(el => el.removeAttribute("data-wind"))
      if (!away) return react(middle())
      // Reading goes in small steps: he comes back when it is really quiet, and then looks at the post
      then(640, () => { hide(false); then(380, () => react(middle())) })
    }, 260)
  }

  let movedAt = 0, late: ReturnType<typeof setTimeout> | undefined
  const follow = (px: number, py: number) => {
    const wait = 90 - (performance.now() - movedAt)
    clearTimeout(late)
    // A few times a second is enough, but where it ended counts
    if (wait > 0) { late = setTimeout(() => follow(px, py), wait); return }
    if (scrolling || away) return
    movedAt = performance.now()
    reacting = false
    clearTimeout(after)
    input()
    back.removeAttribute("data-read")
    lookAt(px, py)
  }
  const onMouse = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") return
    follow(e.clientX, e.clientY)
    const over = e.target
    then(1800, () => react(over instanceof Element ? over.closest("article") : null))
  }
  const onTouch = (e: TouchEvent) => {
    const t = e.touches[0]
    finger = t ? { x: t.clientX, y: t.clientY } : null
    if (t) follow(t.clientX, t.clientY)
    else { clearTimeout(late); if (!scrolling && !reacting && !away) then(700, rest) }
  }
  const onType = (e: Event) => {
    if (!(e.target instanceof Element) || performance.now() - movedAt < 400) return
    const r = e.target.getBoundingClientRect()
    follow(r.left + r.width / 2, r.top + r.height / 2)
  }
  const onClick = (e: MouseEvent) => {
    input()
    if (e.target instanceof Element && /^like\b/i.test(e.target.closest("button")?.getAttribute("aria-label") ?? "")) mood("happy", 1300)
  }

  // A sign of life now and then. Left alone for long he falls asleep, and then nothing moves at all.
  const start = Date.now()
  let lifeTimer: ReturnType<typeof setTimeout>
  const life = () => {
    lifeTimer = setTimeout(life, 6000 + Math.random() * 6000)
    // Never in the middle of something he is looking at
    if (document.hidden || away || finger || asleep || Date.now() - lastInput < 5000 || Date.now() < busyUntil()) return
    if (Date.now() - Math.max(lastInput, start) > 50_000) { asleep = true; look(0, 0); mood("sleep", 0); return }
    // On a phone he peeks at the feed now and then. Otherwise he blinks, or his legs or leaves move.
    if (!phone || Math.random() < 0.5) {
      const what = ["blink", "blink", "legs", "leaves"][Math.floor(Math.random() * 4)]
      both.forEach(e => e.setAttribute("data-live", what))
      setTimeout(() => both.forEach(e => e.removeAttribute("data-live")), 1350)
    } else { look(-0.5 - Math.random() / 2, Math.random() * 1.4 - 1); then(1300, () => { look(Math.random() < 0.5 ? 0.5 : 0, 0); then(700, rest) }) }
  }
  lifeTimer = setTimeout(life, 2000)

  const quiet = { passive: true } as const, first = { passive: true, capture: true } as const
  document.addEventListener("scroll", onScroll, first)
  document.addEventListener("click", onClick, first)
  document.addEventListener("input", onType, first)
  if (phone) for (const n of ["touchstart", "touchmove", "touchend", "touchcancel"] as const) document.addEventListener(n, onTouch, quiet)
  else document.addEventListener("pointermove", onMouse, quiet)
  window.addEventListener("resize", forget)
  return () => {
    document.removeEventListener("scroll", onScroll, first)
    document.removeEventListener("click", onClick, first)
    document.removeEventListener("input", onType, first)
    for (const n of ["touchstart", "touchmove", "touchend", "touchcancel"] as const) document.removeEventListener(n, onTouch)
    document.removeEventListener("pointermove", onMouse)
    window.removeEventListener("resize", forget)
    ;[moodTimer, after, stopTimer, lifeTimer, late].forEach(clearTimeout)
  }
}
