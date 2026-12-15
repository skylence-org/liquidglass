// Compares two traces from trace.mjs frame by frame: the largest difference in each uniform over
// the trace (uniforms that differ in at least one frame), and the frames where the host's scale or
// the canvas's box differ.
//
//   node compare.mjs <theirs.json> <ours.json>
import { readFileSync } from 'node:fs'

const [a, b] = process.argv.slice(2).map((file) => JSON.parse(readFileSync(file, 'utf8')))
const frames = Math.min(a.frames.length, b.frames.length)
const worst = {}
const at = {}
let boxes = 0
for (let i = 0; i < frames; i++) {
  const [x, y] = [a.frames[i], b.frames[i]]
  const box = (f) =>
    ['width', 'height', 'left', 'top']
      .map((p) => (f.canvas ?? '').match(new RegExp(`${p}: ?([-\\d.]+)px`))?.[1])
      .join(' ')
  if (box(x) !== box(y) || x.scale !== y.scale) boxes++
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
console.log(`${frames} frames; host scale or canvas box differ on ${boxes}`)
for (const [name, d] of differing.sort((p, q) => q[1] - p[1])) console.log(`${name}: max ${d} (frame ${at[name]})`)
if (differing.length === 0) console.log('every uniform equal on every frame')
