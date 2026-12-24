/**
 * Works out how light falls on the profile card's materials, once, and writes it as a small picture into
 * src/lib/share-card/light.ts, so no phone has to compute it. Run again after changing the lamps or materials:
 *   node scripts/build-card-light.mjs <folder with playwright-core>
 */
import { createRequire } from "node:module"
import fs from "node:fs"
import path from "node:path"

const require = createRequire(path.resolve(process.argv[2] || ".", "x.js"))
const { chromium } = require("playwright-core")
const SIZE = 96
const browser = await chromium.launch({ channel: "chrome", headless: true })
const page = await browser.newPage()
page.on("console", m => console.log(m.text()))
await page.route("http://bake.test/**", r => {
  const p = new URL(r.request().url()).pathname
  return p === "/" ? r.fulfill({ contentType: "text/html", body: "<body></body>" })
    : r.fulfill({ contentType: "text/javascript", body: fs.readFileSync("node_modules/three/build" + p) })
})
await page.goto("http://bake.test/")
const picture = await page.evaluate(async SIZE => {
  const T = await import("http://bake.test/three.module.js")
  const renderer = new T.WebGLRenderer()
  // Every lamp is white or has the banner's colour, so each part of the light is one grey picture
  const studio = tinted => {
    const room = new T.Scene(), lamp = (w, h, x, y, z, power, tint) => {
      if (!!tint !== tinted) power = 0
      const m = new T.Mesh(new T.BoxGeometry(w, h, 0.1), new T.MeshBasicMaterial({ color: new T.Color(power, power, power) }))
      m.position.set(x, y, z)
      m.lookAt(0, 0, 0)
      room.add(m)
    }
    room.background = tinted ? new T.Color(0, 0, 0) : new T.Color("#08070b")
    lamp(3, 2, -5, 7, 4.5, 11)
    lamp(1.2, 9, 7, 1, 3, 7)
    lamp(9, 1.4, 0, -7, 3, 2.4, true)
    lamp(6, 6, 0, 2, -8, 2, true)
    lamp(0.7, 7, -7, -1, 1, 6)
    return new T.PMREMGenerator(renderer).fromScene(room, 0.02).texture
  }
  const rooms = [studio(false), studio(true)]
  const kinds = [{ roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.06 }, { roughness: 0.32, clearcoat: 0.8, clearcoatRoughness: 0.12 }, { metalness: 0.88, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.05 }]
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 10)
  camera.position.z = 5
  const target = new T.WebGLRenderTarget(SIZE * 4, SIZE * 4, { type: T.FloatType })
  const shot = (kind, tinted, white) => {
    const scene = new T.Scene()
    scene.environment = rooms[+tinted]
    scene.add(new T.HemisphereLight(tinted ? "#000" : "#fff", tinted ? "#fff" : "#000", 1.5))
    if (!tinted) { const key = new T.DirectionalLight("#fff", 2.4); key.position.set(-3, 5, 6); scene.add(key) }
    scene.add(new T.Mesh(new T.SphereGeometry(1.02, 200, 160), new T.MeshPhysicalMaterial({ ...kind, color: white ? "#fff" : "#000" })))
    renderer.setRenderTarget(target)
    renderer.render(scene, camera)
    const all = new Float32Array(SIZE * SIZE * 256), out = new Float32Array(SIZE * SIZE)
    renderer.readRenderTargetPixels(target, 0, 0, SIZE * 4, SIZE * 4, all)
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
      let v = 0
      for (let i = 0; i < 16; i++) v += all[(((SIZE - 1 - y) * 4 + (i >> 2)) * SIZE * 4 + x * 4 + (i & 3)) * 4 + 1]
      out[y * SIZE + x] = v / 16
    }
    return out
  }
  const canvas = Object.assign(document.createElement("canvas"), { width: SIZE * 4, height: SIZE * kinds.length }), ctx = canvas.getContext("2d")
  kinds.forEach((kind, row) => [false, true].forEach(tinted => {
    const shine = shot(kind, tinted, false), full = shot(kind, tinted, true), paint = full.map((v, i) => Math.max(0, v - shine[i]))
    ;[paint, shine].forEach((tile, j) => {
      const image = ctx.createImageData(SIZE, SIZE)
      tile.forEach((v, i) => { image.data.fill(Math.round(Math.sqrt(Math.min(v, 4) / 4) * 255), i * 4, i * 4 + 3); image.data[i * 4 + 3] = 255 })
      ctx.putImageData(image, (tinted * 2 + j) * SIZE, row * SIZE)
    })
  }))
  return canvas.toDataURL("image/webp", 0.92)
}, SIZE)
await browser.close()
fs.writeFileSync("src/lib/share-card/light.ts", `/** Made by scripts/build-card-light.mjs: rows gloss, satin, metal; columns paint and shine by white light, paint and shine by coloured light */\nexport const LIGHT_SIZE = ${SIZE}\nexport const LIGHT = "${picture}"\n`)
fs.writeFileSync(path.resolve(process.argv[2] || ".", "light.webp"), Buffer.from(picture.split(",")[1], "base64"))
console.log("light.ts", picture.length, "characters")
