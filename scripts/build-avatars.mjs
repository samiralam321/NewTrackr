// Builds the Trackr avatar set: public/avatars/*.svg
// Each avatar is the Trackr berry mascot in its own colour, face and accessory, gently animated
// (leaf sway, blink, a small bob) with CSS inside the SVG, so it moves wherever it is shown as an <img>.
// Run: node scripts/build-avatars.mjs

import { mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"

const OUT = join(process.cwd(), "public", "avatars")
mkdirSync(OUT, { recursive: true })

// Mascot drawing space is 120 x 124 (same as components/challenges/arena-mascot.tsx),
// placed into a 256 x 256 tile.
const PLACE = "translate(17 24) scale(1.85)"
const INK = "#2A1B4D"

const leaf = `
  <g class="leaf">
    <path d="M60 36 C60 30 60 26 61 22" stroke="#3F8F35" stroke-width="5" stroke-linecap="round" fill="none"/>
    <path d="M60 24 C48 8 30 10 27 18 C25 26 42 32 60 25 Z" fill="url(#leaf)" stroke="#2F7A2A" stroke-width="2.4" stroke-linejoin="round"/>
    <path d="M61 24 C72 7 91 9 94 17 C96 25 79 32 61 25 Z" fill="url(#leaf)" stroke="#2F7A2A" stroke-width="2.4" stroke-linejoin="round"/>
    <path d="M33 19 C42 18 50 20 58 24" stroke="#2F7A2A" stroke-width="1.4" fill="none" opacity="0.55"/>
    <path d="M88 18 C79 17 71 19 63 24" stroke="#2F7A2A" stroke-width="1.4" fill="none" opacity="0.55"/>
  </g>`

const eyesOpen = `
  <g class="eyes">
    <ellipse cx="44" cy="75" rx="7.5" ry="8.5" fill="${INK}"/>
    <ellipse cx="76" cy="75" rx="7.5" ry="8.5" fill="${INK}"/>
    <circle cx="46.5" cy="71.5" r="2.6" fill="#fff"/>
    <circle cx="78.5" cy="71.5" r="2.6" fill="#fff"/>
    <circle cx="42" cy="78.5" r="1.1" fill="#fff" opacity="0.7"/>
    <circle cx="74" cy="78.5" r="1.1" fill="#fff" opacity="0.7"/>
  </g>`

const eyesHappy = `
  <g stroke="${INK}" stroke-width="3.4" stroke-linecap="round" fill="none">
    <path d="M37 76 Q44 67 51 76"/>
    <path d="M69 76 Q76 67 83 76"/>
  </g>`

const eyesWink = `
  <g stroke="${INK}" stroke-width="3.4" stroke-linecap="round" fill="none">
    <path d="M37 76 Q44 69 51 76"/>
  </g>
  <g class="eyes">
    <ellipse cx="76" cy="75" rx="7.5" ry="8.5" fill="${INK}"/>
    <circle cx="78.5" cy="71.5" r="2.6" fill="#fff"/>
    <circle cx="74" cy="78.5" r="1.1" fill="#fff" opacity="0.7"/>
  </g>`

const eyesFocus = `
  <g stroke="${INK}" stroke-width="3" stroke-linecap="round">
    <path d="M36 62 L50 65"/>
    <path d="M84 62 L70 65"/>
  </g>
  <g class="eyes">
    <ellipse cx="44" cy="76" rx="6.5" ry="7" fill="${INK}"/>
    <ellipse cx="76" cy="76" rx="6.5" ry="7" fill="${INK}"/>
    <circle cx="46" cy="73" r="2.2" fill="#fff"/>
    <circle cx="78" cy="73" r="2.2" fill="#fff"/>
  </g>`

const mouths = {
  smile: `<path d="M51 90 Q60 99 69 90" stroke="${INK}" stroke-width="3" stroke-linecap="round" fill="none"/>`,
  grin: `<path d="M48 88 Q60 104 72 88 Z" fill="${INK}" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>
         <path d="M53 95 Q60 100 67 95 Q60 92 53 95 Z" fill="#FF7AA8"/>`,
  smirk: `<path d="M52 92 Q62 98 70 89" stroke="${INK}" stroke-width="3" stroke-linecap="round" fill="none"/>`,
  calm: `<path d="M54 92 Q60 95 66 92" stroke="${INK}" stroke-width="3" stroke-linecap="round" fill="none"/>`,
}

const blush = `
  <ellipse cx="33" cy="86" rx="7" ry="4.2" fill="#FF8FB8" opacity="0.5"/>
  <ellipse cx="87" cy="86" rx="7" ry="4.2" fill="#FF8FB8" opacity="0.5"/>`

const accessories = {
  none: "",
  glasses: `
    <g fill="rgba(255,255,255,0.18)" stroke="#1B1433" stroke-width="3">
      <circle cx="44" cy="75" r="12"/>
      <circle cx="76" cy="75" r="12"/>
    </g>
    <path d="M56 74 Q60 70.5 64 74" stroke="#1B1433" stroke-width="3" fill="none" stroke-linecap="round"/>
    <path d="M37 69 L41 66" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity="0.7"/>`,
  shades: `
    <path d="M30 68 H57 Q57 86 44 86 Q30 86 30 72 Z" fill="#14102A"/>
    <path d="M63 68 H90 V72 Q90 86 76 86 Q63 86 63 68 Z" fill="#14102A"/>
    <path d="M57 70 H63" stroke="#14102A" stroke-width="3.2"/>
    <path d="M35 72 L43 72" stroke="#fff" stroke-width="2.4" stroke-linecap="round" opacity="0.55"/>
    <path d="M68 72 L76 72" stroke="#fff" stroke-width="2.4" stroke-linecap="round" opacity="0.55"/>`,
  headphones: (c) => `
    <path d="M17 78 C15 30 105 30 103 78" stroke="#1B1433" stroke-width="6" fill="none" stroke-linecap="round"/>
    <rect x="8" y="64" width="16" height="28" rx="7" fill="${c}" stroke="#1B1433" stroke-width="3"/>
    <rect x="96" y="64" width="16" height="28" rx="7" fill="${c}" stroke="#1B1433" stroke-width="3"/>`,
  cap: `
    <path d="M36 40 Q60 30 84 40 L84 48 Q60 40 36 48 Z" fill="#1B1433"/>
    <path d="M60 14 L101 28 L60 42 L19 28 Z" fill="#241B45" stroke="#1B1433" stroke-width="2.4" stroke-linejoin="round"/>
    <g class="tassel"><path d="M60 28 L92 36 L92 50" stroke="#FACC15" stroke-width="2.6" fill="none" stroke-linecap="round"/>
    <circle cx="92" cy="53" r="3.6" fill="#FACC15"/></g>`,
  beanie: (c) => `
    <path d="M20 60 C20 22 100 22 100 60 Z" fill="${c}" stroke="#1B1433" stroke-width="2.6"/>
    <rect x="16" y="52" width="88" height="14" rx="7" fill="${c}" stroke="#1B1433" stroke-width="2.6"/>
    <path d="M30 52 V66 M42 52 V66 M54 52 V66 M66 52 V66 M78 52 V66 M90 52 V66" stroke="#1B1433" stroke-width="1.4" opacity="0.25"/>
    <circle cx="60" cy="22" r="8" fill="#fff" stroke="#1B1433" stroke-width="2.4"/>`,
  crown: `
    <g class="crown">
      <path d="M38 40 L42 18 L52 30 L60 12 L68 30 L78 18 L82 40 Z" fill="#FACC15" stroke="#A16207" stroke-width="2.4" stroke-linejoin="round"/>
      <circle cx="60" cy="31" r="3.2" fill="#EF4444"/>
      <circle cx="46" cy="34" r="2.2" fill="#3B82F6"/>
      <circle cx="74" cy="34" r="2.2" fill="#22C55E"/>
    </g>`,
  bow: `
    <g transform="translate(86 38) rotate(18)">
      <path d="M0 0 L-14 -9 L-14 9 Z" fill="#F472B6" stroke="#9D174D" stroke-width="2.2" stroke-linejoin="round"/>
      <path d="M0 0 L14 -9 L14 9 Z" fill="#F472B6" stroke="#9D174D" stroke-width="2.2" stroke-linejoin="round"/>
      <circle r="4" fill="#EC4899" stroke="#9D174D" stroke-width="2"/>
    </g>`,
  spark: `
    <g class="spark">
      <path d="M100 22 L103 30 L111 33 L103 36 L100 44 L97 36 L89 33 L97 30 Z" fill="#FDE047" stroke="#A16207" stroke-width="1.6" stroke-linejoin="round"/>
    </g>`,
  laptop: `
    <g transform="translate(0 2)">
      <rect x="34" y="96" width="52" height="22" rx="3" fill="#E5E7EB" stroke="#1B1433" stroke-width="2.6"/>
      <path d="M28 118 H92 L88 124 H32 Z" fill="#CBD5E1" stroke="#1B1433" stroke-width="2.4" stroke-linejoin="round"/>
      <path d="M52 104 L48 107 L52 110 M68 104 L72 107 L68 110 M62 102 L58 112" stroke="#7C3AED" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
    </g>`,
}

const AVATARS = [
  { id: "grape",     name: "Grape",     body: ["#C4B5FD", "#8B5CF6", "#6D28D9"], line: "#4C1D95", bg: ["#F5F3FF", "#C4B5FD"], eyes: "open",  mouth: "smile", acc: "none" },
  { id: "blueberry", name: "Blueberry", body: ["#BFDBFE", "#3B82F6", "#1D4ED8"], line: "#1E3A8A", bg: ["#EFF6FF", "#93C5FD"], eyes: "open",  mouth: "smile", acc: "glasses" },
  { id: "cherry",    name: "Cherry",    body: ["#FECACA", "#EF4444", "#B91C1C"], line: "#7F1D1D", bg: ["#FFF1F2", "#FDA4AF"], eyes: "open",  mouth: "grin",  acc: "headphones", accColor: "#F43F5E" },
  { id: "lime",      name: "Lime",      body: ["#D9F99D", "#84CC16", "#4D7C0F"], line: "#365314", bg: ["#F7FEE7", "#BEF264"], eyes: "wink",  mouth: "grin",  acc: "none" },
  { id: "mango",     name: "Mango",     body: ["#FED7AA", "#F97316", "#C2410C"], line: "#7C2D12", bg: ["#FFF7ED", "#FDBA74"], eyes: "open",  mouth: "smirk", acc: "shades" },
  { id: "peach",     name: "Peach",     body: ["#FBCFE8", "#EC4899", "#BE185D"], line: "#831843", bg: ["#FDF2F8", "#F9A8D4"], eyes: "happy", mouth: "grin",  acc: "bow" },
  { id: "lemon",     name: "Lemon",     body: ["#FEF08A", "#FACC15", "#CA8A04"], line: "#854D0E", bg: ["#FEFCE8", "#FDE047"], eyes: "open",  mouth: "smile", acc: "cap" },
  { id: "plum",      name: "Plum",      body: ["#DDD6FE", "#8B5CF6", "#4C1D95"], line: "#2E1065", bg: ["#2E1065", "#6D28D9"], eyes: "focus", mouth: "calm",  acc: "headphones", accColor: "#22D3EE", dark: true },
  { id: "mint",      name: "Mint",      body: ["#CCFBF1", "#14B8A6", "#0F766E"], line: "#134E4A", bg: ["#F0FDFA", "#5EEAD4"], eyes: "open",  mouth: "smile", acc: "beanie", accColor: "#F97316" },
  { id: "midnight",  name: "Midnight",  body: ["#C7D2FE", "#6366F1", "#3730A3"], line: "#1E1B4B", bg: ["#0B1026", "#312E81"], eyes: "focus", mouth: "calm",  acc: "laptop", dark: true },
  { id: "royal",     name: "Royal",     body: ["#DDD6FE", "#7C3AED", "#5B21B6"], line: "#3B0764", bg: ["#FFFBEB", "#FCD34D"], eyes: "happy", mouth: "grin",  acc: "crown" },
  { id: "sky",       name: "Sky",       body: ["#CFFAFE", "#06B6D4", "#0E7490"], line: "#164E63", bg: ["#ECFEFF", "#67E8F9"], eyes: "wink",  mouth: "smile", acc: "spark" },
]

const HIDES_LEAF = new Set(["cap", "beanie", "crown"])

function svgFor(a, i) {
  const acc = typeof accessories[a.acc] === "function" ? accessories[a.acc](a.accColor) : accessories[a.acc]
  const eyes = { open: eyesOpen, happy: eyesHappy, wink: eyesWink, focus: eyesFocus }[a.eyes]
  const delay = (i * 0.37) % 3 // so a feed full of avatars never moves in step
  const stars = a.dark
    ? `<g fill="#fff">
         <circle class="tw" cx="40" cy="52" r="2"/><circle class="tw d2" cx="212" cy="66" r="2.4"/>
         <circle class="tw d3" cx="60" cy="196" r="1.6"/><circle class="tw" cx="200" cy="190" r="1.8"/>
         <circle class="tw d2" cx="182" cy="34" r="1.4"/>
       </g>`
    : `<g fill="#fff" opacity="0.55">
         <circle cx="36" cy="58" r="3"/><circle cx="220" cy="78" r="2.2"/><circle cx="48" cy="204" r="2"/>
       </g>`
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256" role="img" aria-label="${a.name} Trackr avatar">
<title>${a.name}</title>
<style>
  .bob{animation:bob 3.6s ease-in-out ${delay}s infinite;transform-origin:128px 200px}
  .leaf,.crown{animation:sway 3.6s ease-in-out ${delay}s infinite;transform-box:fill-box;transform-origin:50% 100%}
  .eyes{animation:blink 5.2s ${delay * 1.3}s infinite;transform-box:fill-box;transform-origin:50% 50%}
  .spark{animation:twinkle 2.4s ease-in-out ${delay}s infinite;transform-box:fill-box;transform-origin:50% 50%}
  .tassel{animation:sway 2.8s ease-in-out ${delay}s infinite;transform-box:fill-box;transform-origin:0% 0%}
  .tw{animation:tw 3s ease-in-out infinite}.d2{animation-delay:1s}.d3{animation-delay:2s}
  @keyframes bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-4px)}}
  @keyframes sway{0%,100%{transform:rotate(-5deg)}50%{transform:rotate(5deg)}}
  @keyframes blink{0%,93%,100%{transform:scaleY(1)}96%{transform:scaleY(0.1)}}
  @keyframes twinkle{0%,100%{transform:scale(1) rotate(0);opacity:1}50%{transform:scale(0.7) rotate(20deg);opacity:0.7}}
  @keyframes tw{0%,100%{opacity:0.25}50%{opacity:1}}
  @media (prefers-reduced-motion: reduce){*{animation:none!important}}
</style>
<defs>
  <radialGradient id="bg" cx="30%" cy="22%" r="95%">
    <stop offset="0" stop-color="${a.bg[0]}"/><stop offset="1" stop-color="${a.bg[1]}"/>
  </radialGradient>
  <radialGradient id="body" cx="38%" cy="30%" r="75%">
    <stop offset="0" stop-color="${a.body[0]}"/><stop offset="0.55" stop-color="${a.body[1]}"/><stop offset="1" stop-color="${a.body[2]}"/>
  </radialGradient>
  <linearGradient id="leaf" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#8EE07A"/><stop offset="1" stop-color="#4CB944"/>
  </linearGradient>
</defs>
<rect width="256" height="256" fill="url(#bg)"/>
${stars}
<ellipse cx="128" cy="242" rx="58" ry="7" fill="#000" opacity="${a.dark ? 0.35 : 0.12}"/>
<g class="bob"><g transform="${PLACE}">
  ${HIDES_LEAF.has(a.acc) ? "" : leaf}
  ${a.acc === "headphones" ? acc : ""}
  <ellipse cx="60" cy="74" rx="44" ry="40" fill="url(#body)" stroke="${a.line}" stroke-width="3.2"/>
  <ellipse cx="40" cy="52" rx="12" ry="7" fill="#fff" opacity="0.35" transform="rotate(-25 40 52)"/>
  <circle cx="84" cy="56" r="2.6" fill="#fff" opacity="0.4"/>
  ${blush}
  ${eyes}
  ${mouths[a.mouth]}
  ${a.acc === "headphones" ? "" : acc}
</g></g>
</svg>
`
}

AVATARS.forEach((a, i) => writeFileSync(join(OUT, `${a.id}.svg`), svgFor(a, i)))
writeFileSync(
  join(process.cwd(), "src", "lib", "trackr-avatars.ts"),
  `// Generated by scripts/build-avatars.mjs: the Trackr avatar set in public/avatars\nexport const TRACKR_AVATARS = ${JSON.stringify(
    AVATARS.map(a => ({ id: a.id, name: a.name, src: `/avatars/${a.id}.svg` })),
    null,
    2
  )} as const\n`
)
console.log(`Wrote ${AVATARS.length} avatars to ${OUT}`)
