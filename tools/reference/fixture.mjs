// Turns a trace from trace.mjs into a fixture for packages/core/src/motion.test.ts: the pointer's
// events by frame, and every uniform that changes during the trace, frame by frame. It is put in
// <fixtures.json> (packages/core/src/traces.json) under <name>.
//
//   node fixture.mjs <trace.json> <fixtures.json> <name>
import { existsSync, readFileSync, writeFileSync } from 'node:fs'

const [file, out, key] = process.argv.slice(2)
const trace = JSON.parse(readFileSync(file, 'utf8'))
const { frames } = trace
const EVENT = { hover: 'move', press: 'down', 'press 2': 'down', between: 'up', release: 'up', pulse: 'pulse' }
const events = []
for (let i = 1; i < frames.length; i++) {
  if (frames[i].label !== frames[i - 1].label) events.push([i, EVENT[frames[i].label]])
}
const first = frames[0].values
const names = Object.keys(first).filter((name) =>
  frames.some((f) => JSON.stringify(f.values[name]) !== JSON.stringify(first[name])),
)
const round = (v) => Math.round(v * 1e6) / 1e6
const fixtures = existsSync(out) ? JSON.parse(readFileSync(out, 'utf8')) : {}
const pulse = trace.sequence.startsWith('pulse')
fixtures[key] = {
  source: `Liquid Glass UI (bilalgursen/liquid-glass, ce60ac1), its button glass, recorded by tools/reference/trace.mjs: ${trace.sequence}`,
  glass: { x: trace.x, y: trace.y, width: trace.w, height: trace.h, radius: trace.radius ?? 9999 },
  surface: [0, 2, 4].map((i) => parseInt((trace.bg ?? 'ffffff').slice(i, i + 2), 16) / 255),
  pointer: { x: trace.px, y: trace.py },
  reduced: trace.sequence === 'reduced',
  // A pulse (GlassLayer's `pulse`): the seconds it holds the glass swollen, and the host's --glass-bend
  // (two numbers, or none) on each frame. Theirs swells in the shader, so its host has no CSS scale.
  ...(pulse ? { hold: trace.hold, host: frames.map((f) => f.bend.trim().split(' ').filter(Boolean).map(Number)) } : {}),
  events,
  names,
  frames: frames.map((f) => names.map((name) => f.values[name].map(round))),
}
writeFileSync(out, JSON.stringify(fixtures) + '\n')
console.log(file, frames.length, 'frames;', names.join(' '))
