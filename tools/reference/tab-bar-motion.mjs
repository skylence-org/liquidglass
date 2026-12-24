// Records the motion of Liquid Glass UI's GlassTabBar, without a browser: their glass-tab-bar-motion.ts
// (plain numbers, no DOM), stepped at 60 frames a second through the sequences below.
//
//   node tab-bar-motion.mjs <their repository> <out.json>
//
// Writes { size, sequences: { name: { acts, frames } } }: `acts` are what is done to the bar before a frame
// (`at`, then the call and its arguments), `frames` every third frame, as [frame, ...the numbers of NAMES].
// packages/core/src/tab-bar-motion.json is this file's output, and tab-bar-motion.test.ts plays it on ours.
import { writeFileSync } from 'node:fs'
import { build } from 'esbuild'

const [repo, out] = process.argv.slice(2)
const DIR = `${repo}/src/components/liquid-glass`
const bundled = await build({
  stdin: {
    contents: "export { createTabBarMotion } from './glass-tab-bar-motion'",
    resolveDir: DIR,
    loader: 'ts',
  },
  bundle: true,
  format: 'esm',
  write: false,
})
const { createTabBarMotion } = await import(
  `data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].text).toString('base64')}`
)

// Four tabs of 86 px in a bar of 360 x 62, 4 px from its edge and 4 px apart in their pills; the third is disabled in `off`.
const slots = [47, 135.67, 224.33, 313].map((x) => ({ x, w: 94 }))
const size = { w: 360, h: 62, slots }
const drag = (from, to, y, start, frames) =>
  Array.from({ length: frames }, (_, i) => ({
    at: start + i,
    move: [{ x: from + ((to - from) * (i + 1)) / frames, y }],
  }))
const SEQUENCES = {
  // Held on the chosen tab, then let go.
  press: {
    frames: 150,
    acts: [
      { at: 0, press: [{ x: 47, y: 31 }] },
      { at: 60, release: [true] },
    ],
  },
  // A tap on the last tab.
  tap: {
    frames: 150,
    acts: [
      { at: 0, press: [{ x: 313, y: 31 }] },
      { at: 5, release: [true] },
    ],
  },
  slow: {
    frames: 240,
    acts: [{ at: 0, press: [{ x: 47, y: 31 }] }, ...drag(47, 224, 31, 10, 100), { at: 130, release: [true] }],
  },
  fast: {
    frames: 180,
    acts: [{ at: 0, press: [{ x: 47, y: 31 }] }, ...drag(47, 313, 31, 10, 8), { at: 24, release: [true] }],
  },
  // Past the right end and below, held there, then let go.
  right: {
    frames: 240,
    acts: [{ at: 0, press: [{ x: 313, y: 31 }] }, ...drag(313, 520, 90, 8, 20), { at: 70, release: [true] }],
  },
  left: {
    frames: 240,
    acts: [{ at: 0, press: [{ x: 47, y: 31 }] }, ...drag(47, -160, -20, 8, 20), { at: 70, release: [true] }],
  },
  // The browser takes the pointer: back to where it came from.
  cancel: {
    frames: 200,
    acts: [{ at: 0, press: [{ x: 47, y: 31 }] }, ...drag(47, 200, 31, 5, 12), { at: 30, release: [false] }],
  },
  // From the keyboard: a pill that slides, no lens.
  select: {
    frames: 90,
    acts: [
      { at: 0, select: [3] },
      { at: 12, select: [1] },
    ],
  },
  // Let go over a disabled tab.
  off: {
    off: 2,
    frames: 200,
    acts: [{ at: 0, press: [{ x: 47, y: 31 }] }, ...drag(47, 224, 31, 5, 20), { at: 40, release: [true] }],
  },
}

const round = (v) => Math.round(v * 1e6) / 1e6
const sequences = {}
for (const [name, { off, frames, acts }] of Object.entries(SEQUENCES)) {
  const motion = createTabBarMotion({ ...size, slots: slots.map((s, i) => (i === off ? { ...s, off: true } : s)) }, 0)
  const seen = []
  for (let n = 0; n < frames; n++) {
    for (const { at, ...act } of acts)
      if (at === n) for (const [call, args] of Object.entries(act)) motion[call](...args)
    const { bar, lens, up, size: big, moving } = motion.step(1 / 60)
    if (n % 3 === 0)
      seen.push(
        [n, bar.x, bar.y, bar.sx, bar.sy, lens.x, lens.w, lens.grow, lens.sy, up, big]
          .map(round)
          .concat(moving ? 1 : 0),
      )
  }
  sequences[name] = { ...(off === undefined ? {} : { off }), acts, chosen: motion.selected, frames: seen }
}
writeFileSync(out, JSON.stringify({ size, sequences }) + '\n')
