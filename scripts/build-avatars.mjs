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

// Big sparkly eyes with lashes
const eyesLashes = `
  <g class="eyes">
    <ellipse cx="44" cy="76" rx="7.5" ry="8.8" fill="${INK}"/>
    <ellipse cx="76" cy="76" rx="7.5" ry="8.8" fill="${INK}"/>
    <circle cx="46.8" cy="72" r="2.9" fill="#fff"/>
    <circle cx="78.8" cy="72" r="2.9" fill="#fff"/>
    <circle cx="41.6" cy="79.6" r="1.3" fill="#fff" opacity="0.75"/>
    <circle cx="73.6" cy="79.6" r="1.3" fill="#fff" opacity="0.75"/>
  </g>
  <g stroke="${INK}" stroke-width="2.4" stroke-linecap="round" fill="none">
    <path d="M36.8 70.5 L32.6 67.6"/><path d="M38.4 67.6 L35.6 63.8"/>
    <path d="M83.2 70.5 L87.4 67.6"/><path d="M81.6 67.6 L84.4 63.8"/>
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
  o: `<ellipse cx="60" cy="94" rx="4.2" ry="5" fill="${INK}"/>`,
  cat: `<path d="M51 90 Q55.5 96 60 90 Q64.5 96 69 90" stroke="${INK}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`,
  tongue: `<path d="M50 89 Q60 100 70 89" stroke="${INK}" stroke-width="3" stroke-linecap="round" fill="none"/>
           <path d="M56 94 Q60 104 65 94 Z" fill="#FF7AA8" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>`,
}

// A five-point star centred on (cx, cy)
function star(cx, cy, r, fill, stroke = "", sw = 0, cls = "") {
  const pts = []
  for (let i = 0; i < 10; i++) {
    const rr = i % 2 ? r * 0.45 : r
    const a = -Math.PI / 2 + (i * Math.PI) / 5
    pts.push(`${(cx + rr * Math.cos(a)).toFixed(1)},${(cy + rr * Math.sin(a)).toFixed(1)}`)
  }
  return `<polygon ${cls ? `class="${cls}"` : ""} points="${pts.join(" ")}" fill="${fill}"${stroke ? ` stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round"` : ""}/>`
}

const eyesStar = `<g class="eyes">${star(44, 75, 10, "#FACC15", INK, 2.2)}${star(76, 75, 10, "#FACC15", INK, 2.2)}</g>`

const eyesSleepy = `
  <g stroke="${INK}" stroke-width="3.4" stroke-linecap="round" fill="none">
    <path d="M37 75 Q44 81 51 75"/>
    <path d="M69 75 Q76 81 83 75"/>
  </g>`

// A small five-petal flower
function flower(cx, cy, petal, centre = "#FDE047") {
  let out = ""
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / 5
    out += `<circle cx="${(cx + 4 * Math.cos(a)).toFixed(1)}" cy="${(cy + 4 * Math.sin(a)).toFixed(1)}" r="3.6" fill="${petal}" stroke="#9D174D" stroke-width="0.8"/>`
  }
  return out + `<circle cx="${cx}" cy="${cy}" r="2.6" fill="${centre}"/>`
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
  headband: `
    <path d="M18 60 Q60 46 102 60 L101 69 Q60 55 19 69 Z" fill="#EF4444" stroke="#7F1D1D" stroke-width="2" stroke-linejoin="round"/>
    <g class="tassel"><path d="M100 62 L117 54 L113 64 Z M100 65 L118 70 L109 73 Z" fill="#EF4444" stroke="#7F1D1D" stroke-width="1.6" stroke-linejoin="round"/></g>`,
  party: `
    <g class="crown">
      <path d="M60 2 L81 42 Q60 49 39 42 Z" fill="#22D3EE" stroke="#1B1433" stroke-width="2.4" stroke-linejoin="round"/>
      <path d="M50 22 L70 22 M45 32 L75 32" stroke="#F472B6" stroke-width="4"/>
      <circle cx="60" cy="4" r="5" fill="#FACC15" stroke="#1B1433" stroke-width="2"/>
    </g>
    <g class="spark">${star(100, 30, 6, "#FDE047", "#A16207", 1.2)}${star(18, 40, 4, "#F472B6")}</g>`,
  wizard: `
    <g class="crown">
      <path d="M20 46 Q60 32 100 46 Q60 56 20 46 Z" fill="#4C1D95" stroke="#1B1433" stroke-width="2.4" stroke-linejoin="round"/>
      <path d="M36 44 Q50 22 63 4 Q69 -2 72 6 Q71 26 86 44 Z" fill="#6D28D9" stroke="#1B1433" stroke-width="2.4" stroke-linejoin="round"/>
      ${star(58, 28, 5, "#FDE047")}${star(72, 16, 3.2, "#FDE047")}
    </g>`,
  flowers: `
    <g class="crown">
      <path d="M24 46 Q60 26 96 46" stroke="#4CB944" stroke-width="3" fill="none" stroke-linecap="round"/>
      ${flower(28, 44, "#F9A8D4")}${flower(44, 36, "#FBCFE8")}${flower(60, 33, "#F472B6")}${flower(76, 36, "#FBCFE8")}${flower(92, 44, "#F9A8D4")}
    </g>`,
  astro: {
    front: `
    <circle cx="60" cy="70" r="57" fill="rgba(186,230,253,0.16)" stroke="#E0F2FE" stroke-width="3.2"/>
    <path d="M18 54 Q28 24 58 16" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round" opacity="0.75"/>
    <rect x="22" y="114" width="76" height="11" rx="5.5" fill="#CBD5E1" stroke="#1B1433" stroke-width="2"/>
    <path d="M60 13 L60 3" stroke="#CBD5E1" stroke-width="3"/>
    <circle class="spark" cx="60" cy="2" r="4" fill="#F43F5E"/>`,
  },
  tophat: `
    <g transform="rotate(-9 60 40)">
      <rect x="40" y="4" width="40" height="32" rx="3" fill="#111827" stroke="#000" stroke-width="2"/>
      <rect x="40" y="26" width="40" height="7" fill="#DC2626"/>
      <ellipse cx="60" cy="38" rx="31" ry="5.5" fill="#111827" stroke="#000" stroke-width="1.6"/>
    </g>
    <circle cx="76" cy="75" r="12.5" fill="rgba(255,255,255,0.16)" stroke="#B45309" stroke-width="2.8"/>
    <path d="M87 81 Q94 96 89 112" stroke="#B45309" stroke-width="1.6" fill="none"/>`,
  cat: (c) => ({
    back: `
    <path d="M20 54 L24 14 L50 38 Z" fill="${c}" stroke="#1B1433" stroke-width="2.4" stroke-linejoin="round"/>
    <path d="M100 54 L96 14 L70 38 Z" fill="${c}" stroke="#1B1433" stroke-width="2.4" stroke-linejoin="round"/>
    <path d="M27 44 L29 24 L42 37 Z M93 44 L91 24 L78 37 Z" fill="#FBCFE8"/>`,
    front: `
    <g stroke="${INK}" stroke-width="1.6" stroke-linecap="round" opacity="0.7">
      <path d="M24 86 L6 81 M24 91 L6 94 M96 86 L114 81 M96 91 L114 94"/>
    </g>`,
  }),
  scarf: (c) => `
    <path d="M22 100 Q60 120 98 100 L99 111 Q60 131 21 111 Z" fill="${c}" stroke="#1B1433" stroke-width="2" stroke-linejoin="round"/>
    <path d="M36 107 L34 117 M50 111 L49 122 M64 112 L64 123 M78 110 L79 120" stroke="#FFF7ED" stroke-width="3" opacity="0.85"/>
    <path d="M80 110 L86 132 L97 129 L90 107 Z" fill="${c}" stroke="#1B1433" stroke-width="2" stroke-linejoin="round"/>`,
  gum: `
    <g class="gum">
      <circle cx="64" cy="99" r="11" fill="#F9A8D4" stroke="#DB2777" stroke-width="2"/>
      <path d="M58 94 Q60 91 64 91" stroke="#fff" stroke-width="2.2" fill="none" stroke-linecap="round"/>
    </g>`,
  pixel: `
    <g class="drop">
      <g fill="#0B0B0F">
        <rect x="26" y="67" width="68" height="5"/>
        <rect x="29" y="72" width="26" height="10"/><rect x="65" y="72" width="26" height="10"/>
        <rect x="33" y="82" width="18" height="4"/><rect x="69" y="82" width="18" height="4"/>
      </g>
      <g fill="#fff">
        <rect x="33" y="73" width="5" height="4"/><rect x="38" y="77" width="5" height="4"/>
        <rect x="69" y="73" width="5" height="4"/><rect x="74" y="77" width="5" height="4"/>
      </g>
    </g>`,
  // Long flowing hair with side-swept bangs and a flower clip
  longhair: (c) => ({
    back: `
    <path d="M11 116 C2 84 6 30 60 22 C114 30 118 84 109 116 C104 126 92 124 90 112 L90 84 Q60 66 30 84 L30 112 C28 124 16 126 11 116 Z" fill="${c}" stroke="#1B1433" stroke-width="2.6" stroke-linejoin="round"/>
    <path d="M18 96 C16 76 20 56 30 46 M102 96 C104 76 100 56 90 46" stroke="#fff" stroke-width="2.4" stroke-linecap="round" fill="none" opacity="0.18"/>`,
    front: `
    <path d="M15 72 C8 16 112 16 105 70 C99 56 87 48 75 52 C63 40 41 44 31 58 C25 60 19 65 15 72 Z" fill="${c}" stroke="#1B1433" stroke-width="2.6" stroke-linejoin="round"/>
    <path d="M40 36 C52 31 68 31 82 37" stroke="#fff" stroke-width="2.6" stroke-linecap="round" fill="none" opacity="0.28"/>
    <g class="spark">${flower(92, 50, "#FBCFE8", "#F59E0B")}</g>`,
  }),
  // Space buns with a scrunchie, bangs and little gold earrings
  buns: (c) => ({
    back: `
    <g class="crown">
      <circle cx="24" cy="36" r="15" fill="${c}" stroke="#1B1433" stroke-width="2.6"/>
      <circle cx="96" cy="36" r="15" fill="${c}" stroke="#1B1433" stroke-width="2.6"/>
      <path d="M17 31 Q22 26 28 28 M89 31 Q94 26 100 28" stroke="#fff" stroke-width="2.2" stroke-linecap="round" fill="none" opacity="0.3"/>
    </g>
    <path d="M14 50 Q24 42 34 46 M86 46 Q96 42 106 50" stroke="#F472B6" stroke-width="5" stroke-linecap="round" fill="none"/>`,
    front: `
    <path d="M16 72 C8 16 112 16 104 72 C97 60 88 54 80 58 Q70 50 60 58 Q50 50 40 58 C32 54 23 60 16 72 Z" fill="${c}" stroke="#1B1433" stroke-width="2.6" stroke-linejoin="round"/>
    <path d="M40 36 C52 31 68 31 80 36" stroke="#fff" stroke-width="2.4" stroke-linecap="round" fill="none" opacity="0.25"/>
    <circle cx="16.5" cy="92" r="3.4" fill="#FACC15" stroke="#A16207" stroke-width="1.4"/>
    <circle cx="103.5" cy="92" r="3.4" fill="#FACC15" stroke="#A16207" stroke-width="1.4"/>`,
  }),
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
  { id: "ninja",     name: "Ninja",     body: ["#9CA3AF", "#4B5563", "#1F2937"], line: "#111827", bg: ["#FEF2F2", "#FCA5A5"], eyes: "focus",  mouth: "calm",   acc: "headband" },
  { id: "party",     name: "Party",     body: ["#FDE68A", "#F59E0B", "#B45309"], line: "#78350F", bg: ["#ECFEFF", "#A5F3FC"], eyes: "star",   mouth: "grin",   acc: "party" },
  { id: "wizard",    name: "Wizard",    body: ["#C7D2FE", "#6366F1", "#3730A3"], line: "#1E1B4B", bg: ["#1E1B4B", "#4338CA"], eyes: "focus",  mouth: "smirk",  acc: "wizard", dark: true },
  { id: "blossom",   name: "Blossom",   body: ["#FCE7F3", "#F9A8D4", "#DB2777"], line: "#831843", bg: ["#F0FDF4", "#BBF7D0"], eyes: "happy",  mouth: "smile",  acc: "flowers" },
  { id: "astro",     name: "Astro",     body: ["#E0E7FF", "#818CF8", "#4338CA"], line: "#1E1B4B", bg: ["#020617", "#1E3A8A"], eyes: "open",   mouth: "o",      acc: "astro", dark: true },
  { id: "dapper",    name: "Dapper",    body: ["#99F6E4", "#0D9488", "#115E59"], line: "#042F2E", bg: ["#FFFBEB", "#FDE68A"], eyes: "open",   mouth: "smirk",  acc: "tophat" },
  { id: "kitty",     name: "Kitty",     body: ["#EDE9FE", "#A78BFA", "#6D28D9"], line: "#3B0764", bg: ["#FDF4FF", "#F5D0FE"], eyes: "open",   mouth: "cat",    acc: "cat" },
  { id: "cozy",      name: "Cozy",      body: ["#FECDD3", "#E11D48", "#9F1239"], line: "#4C0519", bg: ["#FFF7ED", "#FED7AA"], eyes: "sleepy", mouth: "calm",   acc: "scarf", accColor: "#15803D" },
  { id: "bubblegum", name: "Bubblegum", body: ["#F5D0FE", "#D946EF", "#A21CAF"], line: "#701A75", bg: ["#EFF6FF", "#BFDBFE"], eyes: "wink",   mouth: "o",      acc: "gum" },
  { id: "pixel",     name: "Pixel",     body: ["#BBF7D0", "#22C55E", "#15803D"], line: "#052E16", bg: ["#0A0A0A", "#14532D"], eyes: "open",   mouth: "tongue", acc: "pixel", dark: true },
  { id: "rosie",     name: "Rosie",     body: ["#FFE4E6", "#FDA4AF", "#E11D48"], line: "#881337", bg: ["#FFF1F2", "#FBCFE8"], eyes: "lashes", mouth: "smile",  acc: "longhair", accColor: "#5B3A29" },
  { id: "luna",      name: "Luna",      body: ["#EDE9FE", "#C4B5FD", "#7C3AED"], line: "#3B0764", bg: ["#F0F9FF", "#C7D2FE"], eyes: "lashes", mouth: "grin",   acc: "buns", accColor: "#1F1530" },
  { id: "mint",      name: "Mint",      body: ["#CCFBF1", "#14B8A6", "#0F766E"], line: "#134E4A", bg: ["#F0FDFA", "#5EEAD4"], eyes: "open",  mouth: "smile", acc: "beanie", accColor: "#F97316" },
  { id: "midnight",  name: "Midnight",  body: ["#C7D2FE", "#6366F1", "#3730A3"], line: "#1E1B4B", bg: ["#0B1026", "#312E81"], eyes: "focus", mouth: "calm",  acc: "laptop", dark: true },
  { id: "royal",     name: "Royal",     body: ["#DDD6FE", "#7C3AED", "#5B21B6"], line: "#3B0764", bg: ["#FFFBEB", "#FCD34D"], eyes: "happy", mouth: "grin",  acc: "crown" },
  { id: "sky",       name: "Sky",       body: ["#CFFAFE", "#06B6D4", "#0E7490"], line: "#164E63", bg: ["#ECFEFF", "#67E8F9"], eyes: "wink",  mouth: "smile", acc: "spark" },
]

const HIDES_LEAF = new Set(["cap", "beanie", "crown", "party", "wizard", "astro", "tophat", "cat", "longhair", "buns"])

function svgFor(a, i) {
  const raw = typeof accessories[a.acc] === "function" ? accessories[a.acc](a.accColor || a.body[1]) : accessories[a.acc]
  // An accessory is front-only (a string), or has parts behind the head (headphones band, cat ears)
  const parts = typeof raw === "string" ? (a.acc === "headphones" ? { back: raw, front: "" } : { back: "", front: raw }) : { back: raw.back || "", front: raw.front || "" }
  const eyes = { open: eyesOpen, happy: eyesHappy, wink: eyesWink, focus: eyesFocus, star: eyesStar, sleepy: eyesSleepy, lashes: eyesLashes }[a.eyes]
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
  return `<svg id="s" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256" role="img" aria-label="${a.name} Trackr avatar">
<title>${a.name}</title>
<style>
  .bob{animation:bob 3.6s ease-in-out ${delay}s infinite;transform-origin:128px 200px}
  .leaf,.crown{animation:sway 3.6s ease-in-out ${delay}s infinite;transform-box:fill-box;transform-origin:50% 100%}
  .eyes{animation:blink 5.2s ${delay * 1.3}s infinite;transform-box:fill-box;transform-origin:50% 50%}
  .spark{animation:twinkle 2.4s ease-in-out ${delay}s infinite;transform-box:fill-box;transform-origin:50% 50%}
  .tassel{animation:sway 2.8s ease-in-out ${delay}s infinite;transform-box:fill-box;transform-origin:0% 0%}
  .gum{animation:gum 3.4s ease-in-out ${delay}s infinite;transform-box:fill-box;transform-origin:20% 20%}
  .drop{animation:drop 6s ease-in-out ${delay}s infinite}
  .tw{animation:tw 3s ease-in-out infinite}.d2{animation-delay:1s}.d3{animation-delay:2s}
  @keyframes bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-4px)}}
  @keyframes sway{0%,100%{transform:rotate(-5deg)}50%{transform:rotate(5deg)}}
  @keyframes blink{0%,93%,100%{transform:scaleY(1)}96%{transform:scaleY(0.1)}}
  @keyframes twinkle{0%,100%{transform:scale(1) rotate(0);opacity:1}50%{transform:scale(0.7) rotate(20deg);opacity:0.7}}
  @keyframes gum{0%,100%{transform:scale(0.55)}55%{transform:scale(1.12)}62%{transform:scale(1.05)}}
  @keyframes drop{0%,8%{transform:translateY(-34px);opacity:0}18%,88%{transform:translateY(0);opacity:1}96%,100%{transform:translateY(-34px);opacity:0}}
  @keyframes tw{0%,100%{opacity:0.25}50%{opacity:1}}
  svg:target *{animation:none!important}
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
  ${parts.back}
  <ellipse cx="60" cy="74" rx="44" ry="40" fill="url(#body)" stroke="${a.line}" stroke-width="3.2"/>
  <ellipse cx="40" cy="52" rx="12" ry="7" fill="#fff" opacity="0.35" transform="rotate(-25 40 52)"/>
  <circle cx="84" cy="56" r="2.6" fill="#fff" opacity="0.4"/>
  ${blush}
  ${eyes}
  ${mouths[a.mouth]}
  ${parts.front}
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
