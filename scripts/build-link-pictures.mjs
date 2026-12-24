// Makes public/avatars/link/*.jpg: what chats show under a profile link while its owner uses a Trackr avatar and
// has not opened "Share profile" yet. Run after adding an avatar: node scripts/build-link-pictures.mjs <folder with playwright-core>
import fs from "node:fs"
import path from "node:path"
import { createRequire } from "node:module"
const { chromium } = createRequire(path.resolve(process.argv[2] || ".", "x.js"))("playwright-core")
const data = (file, type) => `data:${type};base64,${fs.readFileSync(file).toString("base64")}`
const browser = await chromium.launch({ channel: "chrome", headless: true })
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } })
fs.mkdirSync("public/avatars/link", { recursive: true })
const logo = data("public/logo.webp", "image/webp")
for (const file of fs.readdirSync("public/avatars/still").filter(f => f.endsWith(".svg"))) {
  await page.setContent(`<style>body{margin:0;width:1200px;height:630px;position:relative;overflow:hidden;font-family:Inter,"Segoe UI",system-ui,sans-serif;color:#fff;
    background:radial-gradient(circle at 74% 40%,#8b5cf6,#5b21b6 38%,#22103f 82%)}
    .t{position:absolute;left:72px;top:190px;width:560px}.b{display:flex;align-items:center;gap:6px;margin-left:-20px;font-size:52px;font-weight:800;letter-spacing:-.03em}.b img{width:100px;height:100px;object-fit:cover}
    p{margin:18px 0 0;font-size:42px;line-height:54px;font-weight:500}
    .c{position:absolute;right:92px;top:95px;width:408px;height:408px;border-radius:50%;padding:16px;background:conic-gradient(from 210deg,#fff,#b9b2d6,#fff,#d9d4ec,#8f88ad,#fff);box-shadow:0 50px 80px #0008,0 10px 24px #0005}.c img{width:100%;height:100%;border-radius:50%;object-fit:cover;background:#fff;display:block}</style>
    <div class="t"><div class="b"><img src="${logo}">Trackr</div><p>Post what you learned today. Keep the streak going.</p></div>
    <div class="c"><img src="${data(`public/avatars/still/${file}`, "image/svg+xml")}"></div>`)
  await page.evaluate(() => Promise.all([...document.images].map(i => i.decode())))
  await page.screenshot({ path: `public/avatars/link/${file.replace(".svg", ".jpg")}`, type: "jpeg", quality: 84 })
}
await browser.close()
