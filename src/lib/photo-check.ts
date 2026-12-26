'use client'

/**
 * Looks for nudity in a photo before it is uploaded. Free and private: open-source models (nsfwjs, MIT) run on the
 * person's own device, and are only downloaded the first time someone picks a photo.
 *
 * A small model (3 MB) looks at every photo. Only when it suspects something, a large one (22 MB) decides.
 * A photo that could not be checked is not uploaded: the person is asked to try again.
 */

import { checkImageFile, isMoving } from "@/lib/image-size"
import { isExplicit, isSuspicious, photoViews, secondLook, type Scores, type View } from "@/lib/photo-views"

type Model = { classify: (img: HTMLCanvasElement, top?: number) => Promise<{ className: string; probability: number }[]> }
type Size = "small" | "large"
const FILES = "/photo-check/v1" // written by scripts/photo-check-files.mjs
const INPUT = { small: 224, large: 299 }
const MOMENTS = 8 // of an animated picture
const WAIT = 90_000 // on a slow connection the large model can take longer: the check carries on, and posting again picks it up
const models: Partial<Record<Size, Promise<Model>>> = {}
const results = new WeakMap<Blob, Promise<boolean>>()

let engine: Promise<typeof import("nsfwjs/core")> | null = null
function loadEngine() {
  engine ??= (async () => {
    const [nsfw, tf, wasm] = await Promise.all([import("nsfwjs/core"), import("@tensorflow/tfjs"), import("@tensorflow/tfjs-backend-wasm")])
    // The processor, not the graphics chip: starting up on a phone's graphics chip takes many seconds.
    // One thread, because more need headers that would block pictures from other sites.
    const file = `${FILES}/tfjs-backend-wasm`
    wasm.setWasmPaths({ "tfjs-backend-wasm.wasm": `${file}.wasm`, "tfjs-backend-wasm-simd.wasm": `${file}-simd.wasm`, "tfjs-backend-wasm-threaded-simd.wasm": `${file}-simd.wasm` })
    await tf.setBackend("wasm").catch(() => false)
    return nsfw
  })()
  engine.catch(() => { engine = null })
  return engine
}

function loadModel(size: Size): Promise<Model> {
  const model = (models[size] ??= loadEngine().then(nsfw => nsfw.load(`${FILES}/${size}/model.json`, { size: INPUT[size] }) as Promise<Model>))
  model.catch(() => { delete models[size] }) // try again with the next photo
  return model
}

type Picture = { source: CanvasImageSource; width: number; height: number; close: () => void }

/** The picture, or a few moments of an animated one */
async function* pictures(file: Blob, type: string): AsyncGenerator<Picture> {
  if (await isMoving(file)) {
    // Without this only the first moment could be seen, and the rest could show anything
    if (!("ImageDecoder" in window)) throw new Error("photo_moving")
    const decoder = new ImageDecoder({ data: await file.arrayBuffer(), type })
    try {
      await decoder.tracks.ready
      await decoder.completed
      const last = (decoder.tracks.selectedTrack?.frameCount || 1) - 1
      for (const at of new Set(Array.from({ length: MOMENTS }, (_, i) => Math.round((i * last) / (MOMENTS - 1))))) {
        const { image } = await decoder.decode({ frameIndex: at })
        yield { source: image, width: image.displayWidth, height: image.displayHeight, close: () => image.close() }
      }
    } finally { decoder.close() }
    return
  }
  const bitmap = await createImageBitmap(file)
  yield { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() }
}

async function look(file: Blob): Promise<boolean> {
  const { type } = await checkImageFile(file)
  const canvas = document.createElement("canvas")
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!
  const score = async (size: Size, picture: Picture, v: View): Promise<Scores> => {
    const model = await loadModel(size)
    canvas.width = canvas.height = INPUT[size]
    ctx.imageSmoothingQuality = "high"
    ctx.fillStyle = "#fff" // see-through pictures would turn black
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(picture.source, v.x, v.y, v.w, v.h, 0, 0, canvas.width, canvas.height)
    const answer = await model.classify(canvas, 5)
    await new Promise(r => setTimeout(r)) // keep typing smooth in between
    return Object.fromEntries(answer.map(p => [p.className, p.probability]))
  }
  for await (const picture of pictures(file, type)) {
    try {
      const views = photoViews(picture.width, picture.height)
      const first: Scores[] = []
      for (const v of views) first.push(await score("small", picture, v))
      if (!isSuspicious(first)) continue
      const second: Scores[] = []
      for (const i of secondLook(first)) {
        second.push(await score("large", picture, views[i]))
        if (isExplicit(second)) return true
      }
    } finally { picture.close() }
  }
  return false
}

/** Call when a photo is picked, so the answer is ready by the time it is posted */
export function startPhotoCheck(file: Blob): Promise<boolean> {
  let result = results.get(file)
  if (!result) {
    result = look(file)
    results.set(file, result)
    result.catch(err => { console.warn("Photo check failed:", err); results.delete(file) }) // posting again checks again
  }
  return result
}

/** Throws one of the "photo_" reasons (see lib/moderation.ts) when the photo should not be uploaded */
export async function checkPhoto(file: Blob) {
  let refused: boolean
  try {
    refused = await Promise.race([startPhotoCheck(file), new Promise<never>((_, no) => setTimeout(() => no(new Error("photo_slow")), WAIT))])
  } catch (err) {
    throw new Error(err instanceof Error && /^photo_(slow|invalid|too_large|moving)$/.test(err.message) ? err.message : "photo_unchecked")
  }
  if (refused) throw new Error("photo_refused")
}
