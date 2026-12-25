/**
 * Display settings: accent colour, background (Light / Dim / Dark) and snowfall.
 * Stored in localStorage and applied as attributes on <html> (also by the script in the root layout's
 * <head>, before first paint, so there is no flash of the wrong colours).
 */

export const ACCENTS = [
  { id: "violet", label: "Violet", swatch: "#7C3AED" },
  { id: "ocean", label: "Ocean", swatch: "#1D8FE0" },
  { id: "forest", label: "Forest", swatch: "#059669" },
  { id: "rose", label: "Rose", swatch: "#E11D4B" },
  { id: "sunset", label: "Sunset", swatch: "#EA580C" },
  { id: "graphite", label: "Graphite", swatch: "#2F3742" },
] as const
export type AccentId = (typeof ACCENTS)[number]["id"]
export type Background = "light" | "dim" | "dark"

const get = (k: string) => { try { return localStorage.getItem(k) } catch { return null } }
const set = (k: string, v: string) => { try { localStorage.setItem(k, v) } catch {} }

export function readAccent(): AccentId {
  const a = get("trackr-accent")
  return (ACCENTS.some(x => x.id === a) ? a : "violet") as AccentId
}
export function readBackground(): Background {
  const bg = get("trackr-bg")
  if (bg === "light" || bg === "dim" || bg === "dark") return bg
  return document.documentElement.classList.contains("dark") ? "dark" : "light"
}
export function readSnow(): boolean {
  return get("trackr-snow") === "1"
}

/** Tracky, the berry on the pencil (components/guide). He is there unless someone sent him away. */
export function readTracky(): boolean {
  return get("trackr-tracky") !== "0"
}

/** Put the saved accent and Dim on <html>. Marketing and auth pages keep the brand look. */
export function applyAppearanceClasses(lightOnly: boolean) {
  const root = document.documentElement
  const accent = readAccent()
  if (!lightOnly && accent !== "violet") root.dataset.accent = accent
  else delete root.dataset.accent
  root.classList.toggle("dim", !lightOnly && root.classList.contains("dark") && get("trackr-bg") === "dim")
  const meta = document.querySelector('meta[name="theme-color"]:not([media])') || (() => {
    const m = document.createElement("meta"); m.name = "theme-color"; document.head.appendChild(m); return m
  })()
  meta.setAttribute("content", root.classList.contains("dim") ? "#15202b" : root.classList.contains("dark") ? "#000000" : "#ffffff")
}

export function saveAccent(a: AccentId) {
  set("trackr-accent", a)
  window.dispatchEvent(new Event("trackr:appearance"))
}
export function saveBackground(bg: Background) {
  set("trackr-bg", bg)
  window.dispatchEvent(new Event("trackr:appearance"))
}
export function saveSnow(on: boolean) {
  set("trackr-snow", on ? "1" : "0")
  window.dispatchEvent(new Event("trackr:appearance"))
}

export function saveTracky(on: boolean) {
  set("trackr-tracky", on ? "1" : "0")
  window.dispatchEvent(new Event("trackr:appearance"))
}

/** Inline in <head>: apply accent + Dim before paint (theme class is set by the script before it). */
export const APPEARANCE_SCRIPT = `
(function(){try{
  var p = location.pathname, r = document.documentElement;
  var lightOnly = p === '/' || p.indexOf('/auth') === 0 || p === '/privacy' || p === '/terms';
  if (lightOnly) return;
  var a = localStorage.getItem('trackr-accent');
  if (a && a !== 'violet') r.setAttribute('data-accent', a);
  if (r.classList.contains('dark') && localStorage.getItem('trackr-bg') === 'dim') r.classList.add('dim');
}catch(e){}})();
`
