import { checkImageFile } from "@/lib/image-size"

const SIDE = 1600

/**
 * The picture that is uploaded: at most 1600px, as WebP, so posting is quick and feeds load light images.
 * Drawing it again also drops what phones hide inside photos, such as the place where it was taken.
 */
export async function shrinkImage(file: Blob, side = SIDE): Promise<Blob> {
  const { type, width, height } = await checkImageFile(file)
  // GIFs would stop moving. Small PNGs (screenshots) are already light and stay sharp.
  if (type === "image/gif" || (type === "image/png" && file.size < 400 * 1024 && Math.max(width, height) <= 2 * side)) return file.type === type ? file : new Blob([file], { type })
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement("canvas")
  canvas.width = Math.max(1, Math.round(bitmap.width * scale))
  canvas.height = Math.max(1, Math.round(bitmap.height * scale))
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  const save = (as: string) => new Promise<Blob | null>(done => canvas.toBlob(done, as, 0.85))
  let blob = await save("image/webp")
  // iPhones can't write WebP and answer with a large PNG instead
  if (blob?.type !== "image/webp" && type === "image/jpeg") blob = await save("image/jpeg")
  if (!blob) throw new Error("photo_invalid")
  return blob
}

/** What was drawn, as a photo to upload. iPhones can't write WebP, so there it becomes a JPEG. */
export async function canvasPhoto(canvas: HTMLCanvasElement): Promise<Blob> {
  const save = (as: string) => new Promise<Blob | null>(done => canvas.toBlob(done, as, 0.88))
  let blob = await save("image/webp")
  if (blob?.type !== "image/webp") blob = await save("image/jpeg")
  if (!blob) throw new Error("photo_invalid")
  return blob
}
