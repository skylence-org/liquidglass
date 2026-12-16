// Compares two traces from trace.mjs frame by frame: the largest difference in each uniform over
// the trace (uniforms that differ in at least one frame), the frames where the canvas's box
// differs, and the largest difference in the host's CSS translate and scale and in the scale its
// canvas undoes a pull's stretch by (as numbers: the two pages write them in their own way).
//
//   node compare.mjs <theirs.json> <ours.json>
import { readFileSync } from 'node:fs'

const [a, b] = process.argv.slice(2).map((file) => JSON.parse(readFileSync(file, 'utf8')))
const frames = Math.min(a.frames.length, b.frames.length)
const worst = {}
const at = {}
let boxes = 0
const box = (f) =>
  ['width', 'height', 'left', 'top']
    .map((p) => (f.canvas ?? '').match(new RegExp(`(?:^|;) ?${p}: ?([-\\d.]+)px`))?.[1])
    .join(' ')
/** The numbers in a CSS value, two of them (a missing one is `rest`: 0 for a translate, 1 for a scale). */
const numbers = (value, rest) => {
  const found = (value ?? '').match(/-?[\d.]+/g)?.map(Number) ?? []
  return [found[0] ?? rest, found[1] ?? found[0] ?? rest]
}
const canvasScale = (f) => (f.canvas ?? '').match(/scale: ?([-\d. ]+)/)?.[1]
const host = { translate: 0, scale: 0, 'canvas scale': 0 }
for (let i = 0; i < frames; i++) {
  const [x, y] = [a.frames[i], b.frames[i]]
  if (box(x) !== box(y)) boxes++
  for (const [name, p, q, rest] of [
    ['translate', x.translate, y.translate, 0],
    ['scale', x.scale, y.scale, 1],
    ['canvas scale', canvasScale(x), canvasScale(y), 1],
  ]) {
    const [u, v] = [numbers(p, rest), numbers(q, rest)]
    host[name] = Math.max(host[name], Math.abs(u[0] - v[0]), Math.abs(u[1] - v[1]))
  }
  for (const name of Object.keys(x.values ?? {})) {
    const u = x.values[name]
    const v = y.values?.[name]
    if (v === undefined) {
      worst[name] = Infinity
      continue
    }
    const d = Math.max(...u.map((value, k) => Math.abs(value - (v[k] ?? NaN))))
    if (!(d <= (worst[name] ?? 0))) {
      worst[name] = d
      at[name] = i
    }
  }
}
const differing = Object.entries(worst).filter(([, d]) => d !== 0)
console.log(`${frames} frames; canvas box differs on ${boxes}`)
console.log(
  Object.entries(host)
    .map(([name, d]) => `host ${name}: max ${d}`)
    .join('; '),
)
for (const [name, d] of differing.sort((p, q) => q[1] - p[1])) console.log(`${name}: max ${d} (frame ${at[name]})`)
if (differing.length === 0) console.log('every uniform equal on every frame')
