'use client'

/**
 * Looks for nudity in a photo before it is uploaded. Free and private: a small open-source model (nsfwjs, MIT) runs on
 * the person's own device and is only downloaded the first time someone picks a photo.
 *
 * If it can't run (old phone, slow connection) the photo goes through; reports are the second line of defence.
 */

type Model = { classify: (img: HTMLCanvasElement, top?: number) => Promise<{ className: string; probability: number }[]> }
let model: Promise<Model> | null = null
const results = new WeakMap<Blob, Promise<boolean>>()
const WAIT = 12_000

function loadModel() {
  model ??= (async () => {
    const [nsfw, { MobileNetV2Model }, tf, wasm] = await Promise.all([
      import("nsfwjs/core"), import("nsfwjs/models/mobilenet_v2"), import("@tensorflow/tfjs"), import("@tensorflow/tfjs-backend-wasm"),
    ])
    // The processor, not the graphics chip: starting up on a phone's graphics chip takes many seconds.
    // The files in public/photo-check are copied from @tensorflow/tfjs-backend-wasm and must match its version.
    // One thread, because more need headers that would block pictures from other sites.
    const file = "/photo-check/tfjs-backend-wasm"
    wasm.setWasmPaths({ "tfjs-backend-wasm.wasm": `${file}.wasm`, "tfjs-backend-wasm-simd.wasm": `${file}-simd.wasm`, "tfjs-backend-wasm-threaded-simd.wasm": `${file}-simd.wasm` })
    await tf.setBackend("wasm").catch(() => false)
    return nsfw.load("MobileNetV2", { modelDefinitions: [MobileNetV2Model] }) as Promise<Model>
  })()
  model.catch(() => { model = null }) // try again with the next photo
  return model
}

async function isExplicit(file: Blob): Promise<boolean> {
  const [m, bitmap] = await Promise.all([loadModel(), createImageBitmap(file)])
  const canvas = document.createElement("canvas")
  canvas.width = canvas.height = 224
  const ctx = canvas.getContext("2d")!
  ctx.fillStyle = "#fff" // see-through pictures would turn black
  ctx.fillRect(0, 0, 224, 224)
  ctx.drawImage(bitmap, 0, 0, 224, 224)
  bitmap.close()
  const score: Record<string, number> = {}
  for (const p of await m.classify(canvas, 5)) score[p.className] = p.probability
  return (score.Porn || 0) > 0.75 || (score.Hentai || 0) > 0.8 || (score.Porn || 0) + (score.Hentai || 0) > 0.88
}

/** Call when a photo is picked, so the answer is ready by the time it is posted */
export function startPhotoCheck(file: Blob): Promise<boolean> {
  let result = results.get(file)
  if (!result) {
    result = isExplicit(file).catch(err => { console.warn("Photo check skipped:", err); return false })
    results.set(file, result)
  }
  return result
}

/** Throws "photo_refused" (see lib/moderation.ts) when the photo should not be uploaded */
export async function checkPhoto(file: Blob) {
  const refused = await Promise.race([startPhotoCheck(file), new Promise<boolean>(r => setTimeout(() => r(false), WAIT))])
  if (refused) throw new Error("photo_refused")
}
