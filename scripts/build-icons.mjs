// Builds the PWA / home-screen icons from public/logo.png:
// the berry mascot, large, on a deep violet gradient tile with a soft glow. Run: node scripts/build-icons.mjs
import sharp from "sharp"
import { join } from "node:path"

const pub = join(process.cwd(), "public")
const mascot = await sharp(join(pub, "logo.png")).trim({ threshold: 10 }).toBuffer()

function tile(size, rounded) {
  const r = rounded ? size * 0.225 : 0
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#2A1260"/><stop offset="0.6" stop-color="#160A36"/><stop offset="1" stop-color="#0B0620"/>
    </linearGradient>
    <radialGradient id="glow" cx="50%" cy="56%" r="42%">
      <stop offset="0" stop-color="#A78BFA" stop-opacity="0.6"/><stop offset="1" stop-color="#E9D5FF" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="sheen" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#fff" stop-opacity="0.10"/><stop offset="0.5" stop-color="#fff" stop-opacity="0"/>
    </linearGradient>
  </defs>
  <rect width="${size}" height="${size}" rx="${r}" fill="url(#g)"/>
  <rect width="${size}" height="${size}" rx="${r}" fill="url(#glow)"/>
  <rect width="${size}" height="${size}" rx="${r}" fill="url(#sheen)"/>
  <ellipse cx="${size / 2}" cy="${size * 0.83}" rx="${size * 0.22}" ry="${size * 0.035}" fill="#000" opacity="0.5"/>
</svg>`)
}

async function make(file, size, { rounded = false, scale = 0.7 } = {}) {
  const h = Math.round(size * scale)
  const m = await sharp(mascot).resize({ height: h, fit: "inside" }).toBuffer()
  const meta = await sharp(m).metadata()
  const left = Math.round((size - meta.width) / 2)
  const top = Math.round(size * 0.53 - meta.height / 2)
  await sharp(tile(size, rounded)).composite([{ input: m, left, top }]).png({ compressionLevel: 9 }).toFile(join(pub, file))
  console.log("wrote", file)
}

await make("icon-192x192.png", 192, { rounded: true, scale: 0.68 })
await make("icon-512x512.png", 512, { rounded: true, scale: 0.68 })
// Maskable: full bleed, mascot inside the 80% safe zone
await make("icon-maskable-512x512.png", 512, { rounded: false, scale: 0.56 })
// iOS rounds the corners itself
await make("apple-touch-icon.png", 180, { rounded: false, scale: 0.66 })
