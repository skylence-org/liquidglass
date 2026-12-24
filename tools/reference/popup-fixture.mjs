// Turns recordings of popup.mjs into a fixture for a unit test: the shape on the popup's canvas, frame by frame, in the page's
// px, with what of the glass changes on the way.
//
//   node popup-fixture.mjs <fixture.json> <name>=<recording.json> [<name>=<recording.json> ...]
import { readFileSync, writeFileSync } from 'node:fs'

const [out, ...recordings] = process.argv.slice(2)
const round = (v) => Math.round(v * 1e3) / 1e3
const px = (style, name) => Number(new RegExp(`(?:^|; )${name}: (-?[\\d.]+)px`).exec(style)?.[1] ?? 0)

const fixture = {
  source: 'Liquid Glass UI (bilalgursen/liquid-glass, 1517fee), recorded by tools/reference/popup.mjs',
  columns: ['ms', 'cx', 'cy', 'hx', 'hy', 'r', 'frost blur', 'rim'],
}
for (const recording of recordings) {
  const [name, file] = recording.split('=')
  const { steps, frames, dpr } = JSON.parse(readFileSync(file, 'utf8'))
  const rows = []
  for (const { t, popup, canvases, draws } of frames) {
    const values = draws.at(-1)
    if (popup === null || values === undefined) continue
    const unit = values.uUnit[0] / dpr
    const [x, y] = [popup[0] + px(canvases[1], 'left'), popup[1] + px(canvases[1], 'top')]
    const shape = [
      x + values.uCenter[0] * unit,
      y + values.uCenter[1] * unit,
      values.uHalf[0] * unit,
      values.uHalf[1] * unit,
      values.uCorners[0] * unit,
      values.uFrostBlur[0] * unit,
      values.uRim[0],
    ]
    rows.push([Math.round(t - frames[0].t), ...shape.map(round)])
  }
  const open = frames.find((f) => f.popup !== null)
  fixture[name] = {
    steps,
    button: open.trigger,
    popup: open.popup,
    radius: Number.parseFloat(open.radius),
    frames: rows,
  }
}
writeFileSync(out, JSON.stringify(fixture) + '\n')
