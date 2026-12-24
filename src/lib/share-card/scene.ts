/**
 * The profile card as a real 3D object, lit like a product photo. Runs on the person's own graphics chip and is
 * only loaded when the share screen opens. Made for cheap phones: the light is worked out beforehand (light.ts),
 * the card is built in short steps, and it is only drawn while something moves.
 */
import {
  AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, CapsuleGeometry, CircleGeometry, Color, CylinderGeometry, Group, type Material, Mesh,
  MeshBasicMaterial, MeshMatcapMaterial, type Object3D, PerspectiveCamera, PlaneGeometry, Scene, SphereGeometry, SRGBColorSpace,
  TorusGeometry, WebGLRenderer,
} from "three"
import { CARD, CHIP, FACE, GLASS, QR, drawLinkWords, flatCard, makeCanvas, type CardArt } from "./art"
import { LIGHT, LIGHT_SIZE } from "./light"
import { LINK_CARD, type CardProfile } from "./profile"
import { breathe, idle } from "./steps"

/** How the card stands in the pictures, and where it comes to rest on the screen */
const POSE = { x: -0.06, y: -0.36, z: 0.035 }
const LINK_POSE = { x: -0.04, y: -0.42, z: 0.05 }

export type CardView = {
  /** Shown on the screen; the pictures are made from the same object */
  canvas: HTMLCanvasElement
  size: (width: number, height: number, ratio: number) => void
  start: (enter: boolean) => void
  stop: () => void
  /** Turn the card, -1…1 each way; null lets go */
  turn: (at: { x: number; y: number } | null) => void
  /** Both wait until the card rests, so making them never disturbs a movement */
  picture: () => Promise<HTMLCanvasElement>
  linkPicture: (profile: CardProfile) => Promise<HTMLCanvasElement>
  dispose: () => void
}

const PICTURE = { width: 1600, height: 2000 }

/** Corner points of a rounded box, all the way round, with the direction each one faces */
function outline(w: number, h: number, r: number, steps: number) {
  const out: [number, number, number, number][] = []
  for (let corner = 0; corner < 4; corner++) {
    const cx = (corner === 0 || corner === 3 ? 1 : -1) * (w / 2 - r), cy = (corner < 2 ? 1 : -1) * (h / 2 - r)
    for (let i = 0; i <= steps; i++) {
      const a = (corner + i / steps) * Math.PI / 2, nx = Math.cos(a), ny = Math.sin(a)
      out.push([cx + nx * r, cy + ny * r, nx, ny])
    }
  }
  return out
}

function shape(position: number[], normal: number[], uv: number[], index: number[]) {
  const g = new BufferGeometry()
  g.setAttribute("position", new BufferAttribute(new Float32Array(position), 3))
  g.setAttribute("normal", new BufferAttribute(new Float32Array(normal), 3))
  g.setAttribute("uv", new BufferAttribute(new Float32Array(uv), 2))
  g.setIndex(index)
  return g
}

/** A flat rounded picture: 0…1 across the texture */
function pictureShape(w: number, h: number, r: number) {
  const edge = outline(w, h, r, 14), position = [0, 0, 0], normal = [0, 0, 1], uv = [0.5, 0.5], index: number[] = []
  edge.forEach(([x, y], i) => {
    position.push(x, y, 0)
    normal.push(0, 0, 1)
    uv.push(x / w + 0.5, y / h + 0.5)
    index.push(0, i + 1, ((i + 1) % edge.length) + 1)
  })
  return shape(position, normal, uv, index)
}

/** The polished edge and the back of a plate. Its front is left out: the print covers it. */
function plateShape(w: number, h: number, r: number, depth: number, bevel: number) {
  const position: number[] = [], normal: number[] = [], uv: number[] = [], index: number[] = [], bend = 4
  // From the front edge over the side to the back edge: how far in, how deep, and which way it faces
  const rows: [number, number, number][] = []
  for (const back of [0, 1]) for (let i = 0; i <= bend; i++) {
    const a = (back ? i : bend - i) / bend * Math.PI / 2
    rows.push([bevel * (1 - Math.cos(a)), back ? -depth + bevel - bevel * Math.sin(a) : -bevel + bevel * Math.sin(a), back ? -a : a])
  }
  const edge = outline(w, h, r, 14), n = edge.length
  rows.forEach(([inset, z, a], row) => edge.forEach(([x, y, nx, ny], i) => {
    position.push(x - nx * inset, y - ny * inset, z)
    normal.push(nx * Math.cos(a), ny * Math.cos(a), Math.sin(a))
    uv.push(0, 0)
    if (row) { const j = (i + 1) % n, at = row * n; index.push(at - n + i, at + i, at + j, at - n + i, at + j, at - n + j) }
  }))
  const last = (rows.length - 1) * n, middle = position.length / 3
  position.push(0, 0, -depth); normal.push(0, 0, -1); uv.push(0, 0)
  for (let i = 0; i < n; i++) index.push(middle, last + ((i + 1) % n), last + i)
  return shape(position, normal, uv, index)
}

/**
 * A soft shadow, drawn once. Because the parts float, it slides under them when the card turns. `fade`: it has to be
 * gone where the picture ends below, so it doesn't stop in a line.
 */
function shadow(w: number, h: number, r: number, blur: number, strength: number, fade = false) {
  const k = blur > 0.5 ? 48 : 90, m = blur * 1.6, [canvas, ctx] = makeCanvas((w + m * 2) * k, (h + m * 2) * k)
  ctx.shadowColor = `rgba(0,0,0,${strength})`
  ctx.shadowBlur = blur * k
  ctx.shadowOffsetX = 5000
  ctx.beginPath()
  const x = m * k - 5000, y = m * k, W = w * k, H = h * k, R = r * k
  ctx.moveTo(x + R, y)
  ctx.arcTo(x + W, y, x + W, y + H, R)
  ctx.arcTo(x + W, y + H, x, y + H, R)
  ctx.arcTo(x, y + H, x, y, R)
  ctx.arcTo(x, y, x + W, y, R)
  ctx.fill()
  if (fade) {
    const g = ctx.createLinearGradient(0, canvas.height * 0.8, 0, canvas.height * 0.93)
    g.addColorStop(0, "#000")
    g.addColorStop(1, "transparent")
    ctx.shadowColor = "transparent"
    ctx.globalCompositeOperation = "destination-in"
    ctx.fillStyle = g
    ctx.fillRect(0, 0, canvas.width, canvas.height)
  }
  const map = new CanvasTexture(canvas)
  return new Mesh(new PlaneGeometry(w + m * 2, h + m * 2), new MeshBasicMaterial({ map, transparent: true, depthWrite: false }))
}

/** Two slanted bands of light with soft edges */
function streak() {
  const [canvas, ctx] = makeCanvas(256, 256)
  const g = ctx.createLinearGradient(20, 60, 236, 166)
  for (const [at, a] of [[0, 0], [0.3, 0], [0.4, 0.85], [0.52, 0.6], [0.56, 0], [0.61, 0], [0.63, 0.4], [0.67, 0.3], [0.69, 0], [1, 0]]) g.addColorStop(at, `rgba(255,255,255,${a})`)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 256, 256)
  return canvas
}

/**
 * What the lamps around the card do to its materials, from the picture in light.ts. The lamps and the camera never
 * move, so how bright a spot is depends only on the way it faces: a "matcap", one lookup instead of real lighting.
 */
type Finish = "gloss" | "satin" | "metal"
async function lamps(tint: string) {
  const img = new Image()
  img.src = LIGHT
  await img.decode()
  const sheet = document.createElement("canvas"), ctx = sheet.getContext("2d", { willReadFrequently: true })!
  sheet.width = LIGHT_SIZE * 4
  sheet.height = LIGHT_SIZE * 3
  ctx.drawImage(img, 0, 0)
  const { data } = ctx.getImageData(0, 0, LIGHT_SIZE * 4, LIGHT_SIZE * 3)
  const at = (i: number, column: number, row: number) =>
    (data[(((Math.floor(i / LIGHT_SIZE) + row * LIGHT_SIZE) * 4 + column) * LIGHT_SIZE + (i % LIGHT_SIZE)) * 4] / 255) ** 2 * 4
  const lamp = new Color(tint).toArray(), encode = new Uint8ClampedArray(1025)
  for (let i = 0; i < 1025; i++) { const v = i / 1024; encode[i] = 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055) }
  return (color: string, finish: Finish, more: ConstructorParameters<typeof MeshMatcapMaterial>[0] = {}) => {
    const row = finish === "gloss" ? 0 : finish === "satin" ? 1 : 2, paint = new Color(color).toArray()
    const [canvas, out] = makeCanvas(LIGHT_SIZE, LIGHT_SIZE), image = out.createImageData(LIGHT_SIZE, LIGHT_SIZE)
    for (let i = 0; i < LIGHT_SIZE * LIGHT_SIZE; i++) {
      const paintWhite = at(i, 0, row), shineWhite = at(i, 1, row), paintTint = at(i, 2, row), shineTint = at(i, 3, row)
      for (let c = 0; c < 3; c++) image.data[i * 4 + c] = encode[Math.min(1024, Math.round((paint[c] * (paintWhite + paintTint * lamp[c]) + shineWhite + shineTint * lamp[c]) * 1024))]
      image.data[i * 4 + 3] = 255
    }
    out.putImageData(image, 0, 0)
    const matcap = new CanvasTexture(canvas)
    matcap.colorSpace = SRGBColorSpace
    return new MeshMatcapMaterial({ matcap, ...more })
  }
}

/** When the graphics chip has done everything it was asked to; the screen stays usable until then */
async function caughtUp(renderer: WebGLRenderer) {
  const gl = renderer.getContext() as WebGL2RenderingContext
  const mark = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
  if (!mark) return
  gl.flush()
  for (let i = 0; i < 400 && !gl.isContextLost() && gl.getSyncParameter(mark, gl.SYNC_STATUS) !== gl.SIGNALED; i++) await new Promise(go => setTimeout(go, 12))
  gl.deleteSync(mark)
}

/** Has the few kinds of material the card uses prepared before there is a card */
function warmUp(renderer: WebGLRenderer) {
  const scene = new Scene(), dot = new CanvasTexture(makeCanvas(1, 1)[0]), g = new PlaneGeometry(0.001, 0.001)
  dot.colorSpace = SRGBColorSpace
  const kinds = [
    new MeshBasicMaterial({ map: dot }), new MeshBasicMaterial({ map: dot, transparent: true }), new MeshBasicMaterial(),
    new MeshMatcapMaterial({ matcap: dot }), new MeshMatcapMaterial({ matcap: dot, transparent: true }),
  ]
  kinds.forEach(kind => scene.add(new Mesh(g, kind)))
  const ready = renderer.compileAsync(scene, new PerspectiveCamera())
  return { ready, done: () => { kinds.forEach(kind => kind.dispose()); dot.dispose(); g.dispose() } }
}

/** The Trackr berry */
function berry(paint: Awaited<ReturnType<typeof lamps>>, color: string, ink: string) {
  const g = new Group()
  const skin = paint(color, "satin")
  const leaf = paint("#4FB83D", "satin")
  const dark = paint(ink, "gloss")
  const add = (mesh: Mesh, x: number, y: number, z: number) => { mesh.position.set(x, y, z); g.add(mesh); return mesh }
  add(new Mesh(new SphereGeometry(1, 32, 24), skin), 0, 0, 0).scale.set(1.1, 0.98, 1)
  for (const side of [-1, 1]) {
    add(new Mesh(new SphereGeometry(0.15, 16, 12), dark), side * 0.4, 0.02, 0.9).scale.set(0.95, 1.25, 0.6)
    add(new Mesh(new SphereGeometry(0.05, 8, 6), new MeshBasicMaterial({ color: "#fff" })), side * 0.4 + 0.05, 0.1, 0.99)
    const l = add(new Mesh(new SphereGeometry(0.5, 20, 14), leaf), side * 0.44, 1.52, 0)
    l.scale.set(1, 0.52, 0.2)
    l.rotation.set(-0.25, 0, side * 0.42)
  }
  const smile = add(new Mesh(new TorusGeometry(0.17, 0.034, 6, 16, Math.PI), dark), 0, -0.13, 0.97)
  smile.rotation.z = Math.PI
  add(new Mesh(new CapsuleGeometry(0.075, 0.36, 4, 10), leaf), 0, 1.13, 0)
  return g
}

type Size = { width: number; height: number; ratio: number }

/**
 * The graphics chip gets ready while the artwork is still being drawn: starting it afterwards means waiting until all
 * of that drawing is done. `size` is how large the card will be shown, since changing it later also means a wait.
 */
export async function makeView(drawing: Promise<CardArt>, size: Size): Promise<CardView> {
  drawing.catch(() => {}) // awaited below
  const canvas = document.createElement("canvas")
  let renderer: WebGLRenderer
  try {
    canvas.width = Math.floor(size.width * size.ratio)
    canvas.height = Math.floor(size.height * size.ratio)
    renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "high-performance" })
  } catch {
    return makeFlatView(await drawing)
  }
  // Asking whether a shader is fine means waiting for it
  renderer.debug.checkShaderErrors = false
  renderer.setPixelRatio(size.ratio)
  renderer.setSize(size.width, size.height, false)
  const phone = matchMedia("(pointer: coarse)").matches, calm = matchMedia("(prefers-reduced-motion: reduce)").matches
  const crisp = Math.min(phone ? 4 : 8, renderer.capabilities.getMaxAnisotropy()) // asked now, while the answer comes at once
  const warm = warmUp(renderer)
  let art: CardArt
  try { art = await drawing } catch (error) { renderer.dispose(); renderer.forceContextLoss(); throw error }
  const p = art.palette
  renderer.outputColorSpace = SRGBColorSpace
  renderer.setClearColor(0, 0)
  const scene = new Scene(), camera = new PerspectiveCamera(24, 0.8, 0.1, 60)
  await breathe()
  const paint = await lamps(p.mid)

  const texture = (c: HTMLCanvasElement) => {
    const t = new CanvasTexture(c)
    t.colorSpace = SRGBColorSpace
    t.anisotropy = crisp
    return t
  }
  // Printed parts keep their exact colours; a clear layer on top carries only a streak of light, which slides over
  // the card when it turns. They are solid, so nothing behind them is drawn for nothing.
  const print = (map: CanvasTexture) => new MeshBasicMaterial({ map })
  const sheen = new CanvasTexture(streak())
  const gloss = (strength: number) => new MeshBasicMaterial({ map: sheen, opacity: strength, transparent: true, blending: AdditiveBlending, depthWrite: false })
  const card = new Group(), stand = new Group()
  stand.add(card)
  scene.add(stand)
  let order = 0
  const put = <T extends Object3D>(o: T, x: number, y: number, z: number) => {
    o.position.set(x, y, z)
    o.renderOrder = order++
    card.add(o)
    return o
  }
  const slab = (w: number, h: number, r: number, depth: number, bevel: number, material: Material) => new Mesh(plateShape(w, h, r, depth, bevel), material)

  // Shadow on the wall behind
  const wall = put(shadow(CARD.w * 0.94, CARD.h * 0.94, CARD.r, 0.85, 0.62, true), 0.28, -0.42, -1.1)

  // The slab: thick coloured acrylic with polished edges
  put(slab(CARD.w, CARD.h, CARD.r, 0.2, 0.045, paint(p.onLight ? p.light : p.mid, "gloss")), 0, 0, 0)
  const inset = 0.035
  put(new Mesh(pictureShape(CARD.w - inset * 2, CARD.h - inset * 2, CARD.r - inset), print(texture(art.base))), 0, 0, 0.002)
  put(new Mesh(pictureShape(CARD.w - inset * 2, CARD.h - inset * 2, CARD.r - inset), gloss(0.3)), 0, 0, 0.005)

  await breathe()
  // The pane with the words, floating above it
  put(shadow(GLASS.w * 0.97, GLASS.h * 0.97, GLASS.r, 0.16, p.onLight ? 0.4 : 0.6), 0.03, GLASS.y - 0.07, 0.012)
  put(slab(GLASS.w, GLASS.h, GLASS.r, 0.07, 0.02, paint("#ffffff", "gloss", { transparent: true, opacity: p.onLight ? 0.75 : 0.42 })), 0, GLASS.y, 0.2)
  const paneMap = texture(art.glass)
  const pane = put(new Mesh(pictureShape(GLASS.w, GLASS.h, GLASS.r), print(paneMap)), 0, GLASS.y, 0.203)
  put(new Mesh(pictureShape(GLASS.w, GLASS.h, GLASS.r), gloss(0.13)), 0, GLASS.y, 0.206)

  // QR code, a small tile on the pane
  put(shadow(QR.s, QR.s, QR.r, 0.08, 0.42), QR.x + 0.012, QR.y - 0.035, 0.21)
  put(slab(QR.s, QR.s, QR.r, 0.05, 0.014, paint("#ffffff", "satin")), QR.x, QR.y, 0.29)
  put(new Mesh(pictureShape(QR.s, QR.s, QR.r), print(texture(art.qr))), QR.x, QR.y, 0.293)

  await breathe()
  // The photo: a coin in a polished ring, in the colour of the person's tick
  put(shadow(FACE.r * 2, FACE.r * 2, FACE.r, 0.15, 0.55), FACE.x + 0.05, FACE.y - 0.06, 0.215)
  const metal = art.tick === 2 ? "#F2C14B" : art.tick === 3 ? "#B9A2FF" : art.tick === 1 ? "#9FD6FF" : "#E4E1F0"
  const ring = paint(metal, "metal")
  put(new Mesh(new CylinderGeometry(FACE.r + 0.03, FACE.r + 0.03, 0.1, 64, 1, true).rotateX(Math.PI / 2), ring), FACE.x, FACE.y, 0.39)
  put(new Mesh(new TorusGeometry(FACE.r + 0.012, 0.05, 14, 72), ring), FACE.x, FACE.y, 0.44)
  put(new Mesh(new CircleGeometry(FACE.r, 64), print(texture(art.face))), FACE.x, FACE.y, 0.445)
  put(new Mesh(new CircleGeometry(FACE.r - 0.03, 64), gloss(0.32)), FACE.x, FACE.y, 0.448)

  await breathe()
  // Trackr: the berry with its name
  put(shadow(CHIP.w, CHIP.h, CHIP.h / 2, 0.08, 0.35), CHIP.x + 0.02, CHIP.y - 0.05, 0.012)
  put(slab(CHIP.w, CHIP.h, CHIP.h / 2, 0.06, 0.018, paint("#ffffff", "satin")), CHIP.x, CHIP.y, 0.14)
  put(new Mesh(pictureShape(CHIP.w, CHIP.h, CHIP.h / 2), print(texture(art.chip))), CHIP.x, CHIP.y, 0.143)
  const mascot = berry(paint, "#8B63F5", "#1B1433")
  mascot.scale.setScalar(0.155)
  mascot.rotation.set(0.05, 0.3, 0.06)
  put(mascot, CHIP.x - CHIP.w / 2 + 0.235, CHIP.y - 0.01, 0.27)
  mascot.traverse(o => { o.renderOrder = order })

  /** Stand back far enough for the whole card */
  const frame = (width: number, height: number, room: number) => {
    camera.aspect = width / height
    const half = Math.tan((camera.fov * Math.PI) / 360)
    camera.position.set(0, 0, Math.max(CARD.h / 2 / half, (CARD.w * 1.03) / 2 / half / camera.aspect) * room)
    camera.updateProjectionMatrix()
  }

  let view = size
  let running = 0, last = 0, entered = 1, clock = 0, gone = false
  let pull: { x: number; y: number } | null = null
  const now = { x: 0, y: 0 }, speed = { x: 0, y: 0 }
  /** How sharp the moving card is: less on phones that can't keep up. At rest it is always sharp. */
  let moving = Infinity, sharp = true
  const slow: number[] = []
  const resting: (() => void)[] = []

  const draw = () => {
    sheen.offset.x = -0.02 + (stand.rotation.y - POSE.y) * 1.1 + (stand.rotation.x - POSE.x) * 0.5
    renderer.render(scene, camera)
  }
  const resize = (full: boolean) => {
    sharp = full
    renderer.setPixelRatio(full ? view.ratio : Math.min(view.ratio, moving))
    renderer.setSize(view.width, view.height, false)
    frame(view.width, view.height, 1.16)
  }
  const rest = () => {
    cancelAnimationFrame(running)
    running = 0
    if (!sharp) { resize(true); draw() }
    resting.splice(0).forEach(go => go())
  }
  const tick = (time: number) => {
    running = requestAnimationFrame(tick)
    const gap = last ? time - last : 0, dt = Math.min(0.04, gap / 1000)
    last = time
    if (gap && gap < 500 && moving > 1) {
      slow.push(gap)
      if (slow.length === 10) {
        // The usual time between two pictures; a single hiccup doesn't count
        if (slow.sort((a, b) => a - b)[5] > 22) { moving = moving > 1.4 ? 1.4 : 1; resize(false) }
        slow.length = 0
      }
    }
    clock += dt
    entered = Math.min(1, entered + dt / (phone ? 0.85 : 1.15))
    // Under a finger the card follows closely; let go, it swings back softly
    const force = pull && phone ? 260 : 90, drag = pull && phone ? 30 : 15
    for (const axis of ["x", "y"] as const) {
      const to = pull ? pull[axis] : 0
      // In small steps, so it also stays steady when pictures come slowly
      for (let i = 0; i < 3; i++) {
        speed[axis] += ((to - now[axis]) * force - speed[axis] * drag) * dt / 3
        now[axis] += speed[axis] * dt / 3
      }
    }
    // A laptop's card breathes a little; a phone's comes to rest, so nothing is drawn and the battery is left alone
    const e = 1 - Math.pow(1 - entered, 4), sway = calm || phone || pull ? 0 : e
    stand.rotation.set(POSE.x + now.y * 0.45 + Math.sin(clock * 0.8) * 0.018 * sway, POSE.y + now.x * 0.75 + (1 - e) * 2.5 + Math.sin(clock * 0.6) * 0.055 * sway, POSE.z)
    stand.position.y = (1 - e) * -1.6 + Math.sin(clock * 0.9) * 0.018 * sway
    ;(wall.material as MeshBasicMaterial).opacity = e
    draw()
    if (entered < 1 || !(calm || phone)) return
    const off = Math.abs((pull?.x ?? 0) - now.x) + Math.abs((pull?.y ?? 0) - now.y) + Math.abs(speed.x) + Math.abs(speed.y)
    if (off > 0.004) return
    if (pull) { cancelAnimationFrame(running); running = 0 } // a finger holding still
    else rest()
  }
  const start = (enter: boolean) => {
    if (enter) entered = calm ? 1 : 0
    if (running) return
    last = 0
    slow.length = 0
    running = requestAnimationFrame(tick)
  }
  const settled = () => new Promise<void>(go => {
    // A laptop's card never stops moving by itself; there a picture costs nothing noticeable
    if ((!running && !pull) || (!phone && !calm && entered === 1)) go(); else resting.push(go)
  })

  /**
   * The card alone at any size. It is drawn in tiles as large as the canvas on the screen, which therefore never has to
   * change; after each tile the screen gets its own picture back, before anyone can see it.
   */
  const still = async (width: number, height: number, pose: typeof POSE, room: number, timeless: boolean) => {
    const paneTimeless = timeless ? texture(art.glassTimeless()) : null
    const [copy, ctx] = makeCanvas(width, height)
    await settled()
    if (!sharp) { resize(true); draw() }
    const w = canvas.width, h = canvas.height
    for (let y = 0; y < height; y += h) for (let x = 0; x < width; x += w) {
      await idle()
      await settled()
      if (gone) throw new Error("closed")
      if (canvas.width !== w || canvas.height !== h) throw new Error("the screen changed size")
      const before = [stand.rotation.x, stand.rotation.y, stand.rotation.z, stand.position.y] as const
      if (paneTimeless) (pane.material as MeshBasicMaterial).map = paneTimeless
      stand.rotation.set(pose.x, pose.y, pose.z)
      stand.position.y = 0
      frame(width, height, room)
      camera.setViewOffset(width, height, x, y, w, h)
      draw()
      ctx.drawImage(canvas, x, y)
      camera.clearViewOffset()
      ;(pane.material as MeshBasicMaterial).map = paneMap
      stand.rotation.set(before[0], before[1], before[2])
      stand.position.y = before[3]
      frame(view.width, view.height, 1.16)
      draw()
    }
    paneTimeless?.dispose()
    return copy
  }

  // Everything goes to the graphics chip now, piece by piece, instead of all at once in the first picture
  frame(view.width, view.height, 1.16)
  await warm.ready
  await renderer.compileAsync(scene, camera)
  warm.done()
  for (const o of card.children) {
    const map = o instanceof Mesh && (o.material as MeshBasicMaterial).map
    if (!map) continue
    renderer.initTexture(map)
    if ((map.image as HTMLCanvasElement).width > 600) await breathe()
  }
  // The first drawing is the slowest one: it happens before anything is shown, and nothing waits for it
  await caughtUp(renderer)
  stand.rotation.set(POSE.x, POSE.y, POSE.z)
  draw()
  await caughtUp(renderer)

  return {
    canvas,
    size(width, height, ratio) {
      if (view.width === width && view.height === height && view.ratio === ratio) return
      view = { width, height, ratio }
      resize(!running)
      draw()
    },
    start,
    stop() { cancelAnimationFrame(running); running = 0 },
    turn(at) {
      if (!at && !pull) return
      pull = at
      if (running) return
      if (view.ratio > moving) resize(false)
      start(false)
    },
    picture: async () => finishPicture(art, await still(PICTURE.width, PICTURE.height, POSE, 1.2, false)),
    linkPicture: async profile => finishLink(art, profile, await still(620, 630, LINK_POSE, 1.14, true)),
    dispose() {
      gone = true
      cancelAnimationFrame(running)
      running = 0
      resting.splice(0).forEach(go => go())
      scene.traverse(o => {
        if (!(o instanceof Mesh)) return
        o.geometry.dispose()
        const m = o.material as MeshBasicMaterial | MeshMatcapMaterial
        m.map?.dispose()
        if (m instanceof MeshMatcapMaterial) m.matcap?.dispose()
        m.dispose()
      })
      sheen.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
    },
  }
}

function finishPicture(art: CardArt, card: HTMLCanvasElement) {
  const out = art.backdrop(PICTURE.width, PICTURE.height)
  out.getContext("2d")!.drawImage(card, (PICTURE.width - card.width) / 2, (PICTURE.height - card.height) / 2)
  return out
}

function finishLink(art: CardArt, profile: CardProfile, card: HTMLCanvasElement) {
  const { width, height } = LINK_CARD
  const out = art.backdrop(width, height), ctx = out.getContext("2d")!
  ctx.drawImage(card, width - card.width + 24, (height - card.height) / 2)
  drawLinkWords(ctx, profile, art.tick, 72, 590, height)
  return out
}

/** For the few devices without 3D graphics */
function makeFlatView(art: CardArt): CardView {
  const [canvas, ctx] = makeCanvas(300, 375)
  return {
    canvas,
    size(width, height, ratio) {
      canvas.width = width * ratio
      canvas.height = height * ratio
      const room = Math.min(canvas.height / 4.9, canvas.width / 3.7)
      const card = flatCard(art, room * CARD.h)
      ctx.drawImage(card, (canvas.width - card.width) / 2, (canvas.height - card.height) / 2)
    },
    start() {}, stop() {}, turn() {}, dispose() {},
    picture: async () => finishPicture(art, flatCard(art, 1560)),
    linkPicture: async profile => finishLink(art, profile, flatCard(art, 530, true)),
  }
}
