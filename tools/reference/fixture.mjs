// Turns a trace from trace.mjs into a fixture for packages/core/src/motion.test.ts: the pointer's
// events by frame, and every uniform that changes during the trace, frame by frame.
//
//   node fixture.mjs <trace.json> <out.json>
import { readFileSync, writeFileSync } from 'node:fs'

const [file, out] = process.argv.slice(2)
const trace = JSON.parse(readFileSync(file, 'utf8'))
const { frames } = trace
const EVENT = { hover: 'move', press: 'down', 'press 2': 'down', between: 'up', release: 'up' }
const events = []
for (let i = 1; i < frames.length; i++) {
  if (frames[i].label !== frames[i - 1].label) events.push([i, EVENT[frames[i].label]])
}
const first = frames[0].values
const names = Object.keys(first).filter((name) =>
  frames.some((f) => JSON.stringify(f.values[name]) !== JSON.stringify(first[name])),
)
const round = (v) => Math.round(v * 1e6) / 1e6
writeFileSync(
  out,
  JSON.stringify(
    {
      source: `Liquid Glass UI (bilalgursen/liquid-glass, ce60ac1), its button glass, recorded by tools/reference/trace.mjs: ${trace.sequence}`,
      glass: { x: trace.x, y: trace.y, width: trace.w, height: trace.h },
      pointer: { x: trace.px, y: trace.py },
      reduced: trace.sequence === 'reduced',
      events,
      names,
      frames: frames.map((f) => names.map((name) => f.values[name].map(round))),
    },
    null,
    0,
  ) + '\n',
)
console.log(file, frames.length, 'frames;', names.join(' '))
