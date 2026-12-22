// Writes the files the photo check needs (src/lib/photo-check.ts) to public/photo-check, from the installed packages.
// Browsers keep them for a year: when a package version changes, change FOLDER here and in photo-check.ts.
import fs from "node:fs"
import path from "node:path"
import { createRequire } from "node:module"

const FOLDER = "v1"
const require = createRequire(import.meta.url)
const out = path.resolve(import.meta.dirname, "../public/photo-check", FOLDER)
fs.mkdirSync(out, { recursive: true })

const wasm = path.dirname(require.resolve("@tensorflow/tfjs-backend-wasm/package.json"))
for (const file of ["tfjs-backend-wasm.wasm", "tfjs-backend-wasm-simd.wasm"]) fs.copyFileSync(path.join(wasm, "dist", file), path.join(out, file))

// The packages carry the models as text inside scripts; plain files load many times faster
for (const [name, model] of [["small", require("nsfwjs/models/mobilenet_v2").MobileNetV2Model], ["large", require("nsfwjs/models/inception_v3").InceptionV3Model]]) {
  const dir = path.join(out, name)
  fs.mkdirSync(dir, { recursive: true })
  const json = (await model.modelJson()).default
  const parts = await Promise.all(model.weightBundles.map(load => load()))
  const paths = parts.map((part, i) => {
    fs.writeFileSync(path.join(dir, `weights-${i + 1}.bin`), Buffer.from(part.default, "base64"))
    return `weights-${i + 1}.bin`
  })
  fs.writeFileSync(path.join(dir, "model.json"), JSON.stringify({ ...json, weightsManifest: [{ paths, weights: json.weightsManifest.flatMap(g => g.weights) }] }))
}
