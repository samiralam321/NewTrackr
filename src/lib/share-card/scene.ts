/**
 * The profile card as a real 3D object, lit like a product photo. Runs on the person's own graphics chip and is
 * only loaded when the share screen opens.
 */
import {
  AdditiveBlending, BoxGeometry, CanvasTexture, CapsuleGeometry, CircleGeometry, Color, CylinderGeometry, DirectionalLight, ExtrudeGeometry, Group,
  HemisphereLight, type Material, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, type Object3D, PerspectiveCamera, PlaneGeometry,
  PMREMGenerator, Scene, Shape, ShapeGeometry, SphereGeometry, SRGBColorSpace, TorusGeometry, WebGLRenderer,
} from "three"
import { CARD, CHIP, FACE, GLASS, QR, drawLinkWords, flatCard, makeCanvas, type CardArt } from "./art"
import { LINK_CARD, type CardProfile } from "./profile"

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
  picture: () => HTMLCanvasElement
  linkPicture: (profile: CardProfile) => HTMLCanvasElement
  dispose: () => void
}

const PICTURE = { width: 1600, height: 2000 }

function roundShape(w: number, h: number, r: number) {
  const s = new Shape(), x = -w / 2, y = -h / 2
  s.moveTo(x + r, y)
  s.lineTo(x + w - r, y).absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false)
  s.lineTo(x + w, y + h - r).absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false)
  s.lineTo(x + r, y + h).absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false)
  s.lineTo(x, y + r).absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false)
  return s
}

/** A flat rounded picture: the shape's own coordinates become 0…1 across the texture */
function pictureShape(w: number, h: number, r: number) {
  const g = new ShapeGeometry(roundShape(w, h, r), 24)
  const at = g.attributes.position, uv = g.attributes.uv
  for (let i = 0; i < at.count; i++) uv.setXY(i, at.getX(i) / w + 0.5, at.getY(i) / h + 0.5)
  return g
}

/** A soft shadow, drawn once. Because the parts float, it slides under them when the card turns. */
function shadow(w: number, h: number, r: number, blur: number, strength: number) {
  const k = 110, m = blur * 1.6, [canvas, ctx] = makeCanvas((w + m * 2) * k, (h + m * 2) * k)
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

/** Lamps around the card. Only their reflections are ever seen. */
function studio(renderer: WebGLRenderer, tint: string) {
  const room = new Scene()
  const lamp = (w: number, h: number, x: number, y: number, z: number, power: number, color = "#ffffff") => {
    const m = new Mesh(new BoxGeometry(w, h, 0.1), new MeshBasicMaterial({ color: new Color(color).multiplyScalar(power) }))
    m.position.set(x, y, z)
    m.lookAt(0, 0, 0)
    room.add(m)
  }
  room.background = new Color("#08070b")
  lamp(3, 2, -5, 7, 4.5, 11)
  lamp(1.2, 9, 7, 1, 3, 7)
  lamp(9, 1.4, 0, -7, 3, 2.4, tint)
  lamp(6, 6, 0, 2, -8, 2, tint)
  lamp(0.7, 7, -7, -1, 1, 6)
  const maker = new PMREMGenerator(renderer)
  const target = maker.fromScene(room, 0.02)
  maker.dispose()
  room.traverse(o => { if (o instanceof Mesh) { o.geometry.dispose(); (o.material as Material).dispose() } })
  return target
}

/** The Trackr berry */
function berry(color: string, ink: string) {
  const g = new Group()
  const skin = new MeshPhysicalMaterial({ color, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.12, envMapIntensity: 0.55 })
  const leaf = new MeshPhysicalMaterial({ color: "#4FB83D", roughness: 0.4, clearcoat: 0.7, clearcoatRoughness: 0.2, envMapIntensity: 0.5 })
  const dark = new MeshPhysicalMaterial({ color: ink, roughness: 0.15, clearcoat: 1, envMapIntensity: 0.6 })
  const add = (mesh: Mesh, x: number, y: number, z: number) => { mesh.position.set(x, y, z); g.add(mesh); return mesh }
  add(new Mesh(new SphereGeometry(1, 48, 40), skin), 0, 0, 0).scale.set(1.1, 0.98, 1)
  for (const side of [-1, 1]) {
    add(new Mesh(new SphereGeometry(0.15, 24, 20), dark), side * 0.4, 0.02, 0.9).scale.set(0.95, 1.25, 0.6)
    add(new Mesh(new SphereGeometry(0.05, 12, 10), new MeshBasicMaterial({ color: "#fff" })), side * 0.4 + 0.05, 0.1, 0.99)
    const l = add(new Mesh(new SphereGeometry(0.5, 28, 20), leaf), side * 0.44, 1.52, 0)
    l.scale.set(1, 0.52, 0.2)
    l.rotation.set(-0.25, 0, side * 0.42)
  }
  const smile = add(new Mesh(new TorusGeometry(0.17, 0.034, 10, 24, Math.PI), dark), 0, -0.13, 0.97)
  smile.rotation.z = Math.PI
  add(new Mesh(new CapsuleGeometry(0.075, 0.36, 6, 14), leaf), 0, 1.13, 0)
  return g
}

export function makeView(art: CardArt): CardView {
  const canvas = document.createElement("canvas")
  let renderer: WebGLRenderer
  try {
    renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "high-performance" })
  } catch {
    return makeFlatView(art)
  }
  const p = art.palette
  renderer.outputColorSpace = SRGBColorSpace
  renderer.setClearColor(0, 0)
  const scene = new Scene(), camera = new PerspectiveCamera(24, 0.8, 0.1, 60)
  const light = studio(renderer, p.mid)
  scene.environment = light.texture
  scene.add(new HemisphereLight("#ffffff", p.mid, 1.5))
  const key = new DirectionalLight("#ffffff", 2.4)
  key.position.set(-3, 5, 6)
  scene.add(key)

  const texture = (c: HTMLCanvasElement) => {
    const t = new CanvasTexture(c)
    t.colorSpace = SRGBColorSpace
    t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())
    return t
  }
  // Printed parts keep their exact colours; a clear layer on top carries only a streak of light, which slides over
  // the card when it turns
  const print = (map: CanvasTexture) => new MeshBasicMaterial({ map, transparent: true })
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
  const slab = (w: number, h: number, r: number, depth: number, bevel: number, material: Material) =>
    new Mesh(new ExtrudeGeometry(roundShape(w - bevel * 2, h - bevel * 2, r - bevel), { depth: depth - bevel * 2, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 5, curveSegments: 20 }).translate(0, 0, -depth + bevel), material)

  // Shadow on the wall behind
  const wall = put(shadow(CARD.w * 0.94, CARD.h * 0.94, CARD.r, 0.85, 0.62), 0.28, -0.42, -1.1)

  // The slab: thick coloured acrylic with polished edges
  put(slab(CARD.w, CARD.h, CARD.r, 0.2, 0.045, new MeshPhysicalMaterial({ color: p.onLight ? p.light : p.mid, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 0.9 })), 0, 0, 0)
  const inset = 0.035
  put(new Mesh(pictureShape(CARD.w - inset * 2, CARD.h - inset * 2, CARD.r - inset), print(texture(art.base))), 0, 0, 0.002)
  put(new Mesh(pictureShape(CARD.w - inset * 2, CARD.h - inset * 2, CARD.r - inset), gloss(0.3)), 0, 0, 0.005)

  // The pane with the words, floating above it
  put(shadow(GLASS.w * 0.97, GLASS.h * 0.97, GLASS.r, 0.16, p.onLight ? 0.4 : 0.6), 0.03, GLASS.y - 0.07, 0.012)
  put(slab(GLASS.w, GLASS.h, GLASS.r, 0.07, 0.02, new MeshPhysicalMaterial({ color: "#ffffff", roughness: 0.08, clearcoat: 1, envMapIntensity: 1, transparent: true, opacity: p.onLight ? 0.75 : 0.42 })), 0, GLASS.y, 0.2)
  const paneMap = texture(art.glass), paneTimeless = texture(art.glassTimeless)
  const pane = put(new Mesh(pictureShape(GLASS.w, GLASS.h, GLASS.r), print(paneMap)), 0, GLASS.y, 0.203)
  put(new Mesh(pictureShape(GLASS.w, GLASS.h, GLASS.r), gloss(0.13)), 0, GLASS.y, 0.206)

  // QR code, a small tile on the pane
  put(shadow(QR.s, QR.s, QR.r, 0.08, 0.42), QR.x + 0.012, QR.y - 0.035, 0.21)
  put(slab(QR.s, QR.s, QR.r, 0.05, 0.014, new MeshPhysicalMaterial({ color: "#ffffff", roughness: 0.35, clearcoat: 0.6, envMapIntensity: 0.7 })), QR.x, QR.y, 0.29)
  put(new Mesh(pictureShape(QR.s, QR.s, QR.r), print(texture(art.qr))), QR.x, QR.y, 0.293)

  // The photo: a coin in a polished ring, in the colour of the person's tick
  put(shadow(FACE.r * 2, FACE.r * 2, FACE.r, 0.15, 0.55), FACE.x + 0.05, FACE.y - 0.06, 0.215)
  const metal = art.tick === 2 ? "#F2C14B" : art.tick === 3 ? "#B9A2FF" : art.tick === 1 ? "#9FD6FF" : "#E4E1F0"
  const ring = new MeshPhysicalMaterial({ color: metal, metalness: 0.88, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 1.1 })
  put(new Mesh(new CylinderGeometry(FACE.r + 0.03, FACE.r + 0.03, 0.1, 96).rotateX(Math.PI / 2), ring), FACE.x, FACE.y, 0.39)
  put(new Mesh(new TorusGeometry(FACE.r + 0.012, 0.05, 28, 128), ring), FACE.x, FACE.y, 0.44)
  put(new Mesh(new CircleGeometry(FACE.r, 96), print(texture(art.face))), FACE.x, FACE.y, 0.445)
  put(new Mesh(new CircleGeometry(FACE.r - 0.03, 96), gloss(0.32)), FACE.x, FACE.y, 0.448)

  // Trackr: the berry with its name
  put(shadow(CHIP.w, CHIP.h, CHIP.h / 2, 0.08, 0.35), CHIP.x + 0.02, CHIP.y - 0.05, 0.012)
  put(slab(CHIP.w, CHIP.h, CHIP.h / 2, 0.06, 0.018, new MeshPhysicalMaterial({ color: "#ffffff", roughness: 0.3, clearcoat: 0.8, envMapIntensity: 0.7 })), CHIP.x, CHIP.y, 0.14)
  put(new Mesh(pictureShape(CHIP.w, CHIP.h, CHIP.h / 2), print(texture(art.chip))), CHIP.x, CHIP.y, 0.143)
  const mascot = berry("#8B63F5", "#1B1433")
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

  let view = { width: 300, height: 375, ratio: 1 }
  let running = 0, last = 0, entered = 1, clock = 0
  let pull: { x: number; y: number } | null = null
  const now = { x: 0, y: 0 }, speed = { x: 0, y: 0 }
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches

  const draw = () => {
    sheen.offset.x = -0.02 + (stand.rotation.y - POSE.y) * 1.1 + (stand.rotation.x - POSE.x) * 0.5
    renderer.render(scene, camera)
  }
  const tick = (time: number) => {
    running = requestAnimationFrame(tick)
    const dt = Math.min(0.04, (time - (last || time)) / 1000)
    last = time
    clock += dt
    entered = Math.min(1, entered + dt / 1.15)
    for (const axis of ["x", "y"] as const) {
      const to = pull ? pull[axis] : 0
      speed[axis] += ((to - now[axis]) * 90 - speed[axis] * 15) * dt
      now[axis] += speed[axis] * dt
    }
    const e = 1 - Math.pow(1 - entered, 4), sway = calm || pull ? 0 : e
    stand.rotation.set(POSE.x + now.y * 0.45 + Math.sin(clock * 0.8) * 0.018 * sway, POSE.y + now.x * 0.75 + (1 - e) * 2.5 + Math.sin(clock * 0.6) * 0.055 * sway, POSE.z)
    stand.position.y = (1 - e) * -1.6 + Math.sin(clock * 0.9) * 0.018 * sway
    ;(wall.material as MeshBasicMaterial).opacity = e
    draw()
    if (calm && entered === 1 && !pull && Math.abs(now.x) + Math.abs(now.y) + Math.abs(speed.x) + Math.abs(speed.y) < 0.002) { cancelAnimationFrame(running); running = 0 }
  }

  /** The card alone, at any size, without disturbing what is on the screen (it is put back before the next frame) */
  const still = (width: number, height: number, pose: typeof POSE, room: number, timeless: boolean) => {
    const before = [stand.rotation.x, stand.rotation.y, stand.rotation.z, stand.position.y] as const
    const faded = (wall.material as MeshBasicMaterial).opacity
    ;(pane.material as MeshBasicMaterial).map = timeless ? paneTimeless : paneMap
    ;(wall.material as MeshBasicMaterial).opacity = 1
    stand.rotation.set(pose.x, pose.y, pose.z)
    stand.position.y = 0
    renderer.setPixelRatio(1)
    renderer.setSize(width, height, false)
    frame(width, height, room)
    draw()
    const [copy, ctx] = makeCanvas(width, height)
    ctx.drawImage(canvas, 0, 0)
    ;(pane.material as MeshBasicMaterial).map = paneMap
    ;(wall.material as MeshBasicMaterial).opacity = faded
    stand.rotation.set(before[0], before[1], before[2])
    stand.position.y = before[3]
    resize()
    draw()
    return copy
  }
  const resize = () => {
    renderer.setPixelRatio(view.ratio)
    renderer.setSize(view.width, view.height, false)
    frame(view.width, view.height, 1.16)
  }

  return {
    canvas,
    size(width, height, ratio) { view = { width, height, ratio }; resize(); draw() },
    start(enter) {
      if (enter) entered = calm ? 1 : 0
      if (running) return
      last = 0
      running = requestAnimationFrame(tick)
    },
    stop() { cancelAnimationFrame(running); running = 0 },
    turn(at) { pull = at; if (!running) this.start(false) },
    picture: () => finishPicture(art, still(PICTURE.width, PICTURE.height, POSE, 1.2, false)),
    linkPicture: profile => finishLink(art, profile, still(620, 630, LINK_POSE, 1.14, true)),
    dispose() {
      cancelAnimationFrame(running)
      running = 0
      scene.traverse(o => {
        if (!(o instanceof Mesh)) return
        o.geometry.dispose()
        const m = o.material as MeshBasicMaterial
        m.map?.dispose()
        m.dispose()
      })
      paneTimeless.dispose()
      sheen.dispose()
      light.dispose()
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
    picture: () => finishPicture(art, flatCard(art, 1560)),
    linkPicture: profile => finishLink(art, profile, flatCard(art, 530, true)),
  }
}
