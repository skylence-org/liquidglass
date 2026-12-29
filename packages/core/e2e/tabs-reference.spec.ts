import { readFileSync } from 'node:fs'

import { expect, test, type Page } from '@playwright/test'

import { centre, open, run, type Setup, type TabsWindow, type Values } from './tabs-page.ts'

// The lens of createTabs against Liquid Glass UI's GlassLens, in the same page (tools/reference/tabs.mjs
// records theirs with BLANK=1: each label an empty box, so no font is in a picture). Their uniforms are
// compared on every draw, and their pictures at the end of the press and of the hold.

type Series = { draws: number; constants: Values; series: Record<string, (number | number[])[]> }

const traces = JSON.parse(readFileSync(new URL('reference/tabs-traces.json', import.meta.url), 'utf8')) as Record<
  string,
  Series
>

const EPSILON = 1e-4

// The picture of the page around the tabs: theirs is of the DOM and arrives a frame or more late, ours is the
// colour the tabs sit on, always there (see the pictures below).
const PAGE_PICTURE = new Set(['uAroundBox', 'uAroundScale', 'uReach'])

const flat = (v: number | number[] | undefined): number[] => (v === undefined ? [] : Array.isArray(v) ? v : [v])

/** The largest distance between two uniforms, NaN if the shapes differ. */
function apart(a: number | number[] | undefined, b: number | number[] | undefined): number {
  const x = flat(a)
  const y = flat(b)
  if (x.length !== y.length) return Number.NaN
  return x.reduce((m, v, i) => Math.max(m, Math.abs(v - (y[i] ?? Number.NaN)) / Math.max(1, Math.abs(v))), 0)
}

/** Every uniform of every draw of ours that is not what theirs gave from their draw `first` on, as 'draw key: theirs ours'. */
function mismatches(ours: Values[], theirs: Series, first: number): string[] {
  const out: string[] = []
  for (const [i, frame] of ours.entries()) {
    const expected: Values = { ...theirs.constants }
    for (const [key, list] of Object.entries(theirs.series)) {
      const v = list[first + i]
      if (v !== undefined) expected[key] = v
    }
    for (const [key, v] of Object.entries(expected)) {
      if (PAGE_PICTURE.has(key)) continue
      // Not (d <= EPSILON): a NaN distance (a missing uniform) is a mismatch too.
      if (!(apart(frame[key], v) <= EPSILON))
        out.push(`${i} ${key}: ${JSON.stringify(v)} ${JSON.stringify(frame[key])}`)
    }
  }
  return out
}

const drawn = (p: Page): Promise<Values[]> => p.evaluate(() => (window as unknown as TabsWindow).drawn.frames)

const frames = (p: Page, n: number): Promise<void> => run(p, 16 * n)

/** The sequences tools/reference/tabs.mjs records. */
const sequences: Record<string, (p: Page) => Promise<void>> = {
  press: async (p) => {
    await p.mouse.move(...(await centre(p, 'week')))
    await frames(p, 3)
    await p.mouse.down()
    await frames(p, 120)
  },
  hold: async (p) => {
    await p.mouse.move(...(await centre(p, 'month')))
    await frames(p, 3)
    await p.mouse.down()
    await frames(p, 25)
  },
  settle: async (p) => {
    await p.mouse.move(...(await centre(p, 'month')))
    await frames(p, 3)
    await p.mouse.down()
    await frames(p, 120)
  },
  glide: async (p) => {
    await p.mouse.move(...(await centre(p, 'month')))
    await frames(p, 3)
    await p.mouse.down()
    await frames(p, 2)
    await p.mouse.up()
    await frames(p, 6)
  },
  travel: async (p) => {
    await p.mouse.move(...(await centre(p, 'month')))
    await frames(p, 3)
    await p.mouse.down()
    await frames(p, 2)
    await p.mouse.up()
    await frames(p, 95)
  },
  key: async (p) => {
    await p.keyboard.press('Tab')
    await frames(p, 3)
    await p.keyboard.press('ArrowRight')
    await frames(p, 95)
  },
}

/** How far the picture is from a reference over the whole of it: the largest step of a channel, the mean, and the share of channels more than 1 apart. */
async function difference(p: Page, reference: string): Promise<{ max: number; mean: number; over: number }> {
  const shot = await p.screenshot({ clip: { x: 0, y: 0, width: 420, height: 220 } })
  const expected = readFileSync(new URL(`reference/${reference}`, import.meta.url))
  return p.evaluate(
    async ([a, b]) => {
      // It runs in the page, so it is written inside what page.evaluate sends there.
      // oxlint-disable-next-line unicorn/consistent-function-scoping
      const load = async (bytes: readonly number[]): Promise<ImageData> => {
        const image = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: 'image/png' }))
        const canvas = new OffscreenCanvas(image.width, image.height)
        const ctx = canvas.getContext('2d')
        ctx?.drawImage(image, 0, 0)
        return ctx?.getImageData(0, 0, image.width, image.height) ?? new ImageData(1, 1)
      }
      const [ours, theirs] = await Promise.all([load(a), load(b)])
      if (ours.width !== theirs.width || ours.height !== theirs.height) return { max: 255, mean: 255, over: 1 }
      let max = 0
      let sum = 0
      let over = 0
      for (let i = 0; i < ours.data.length; i++) {
        if (i % 4 === 3) continue
        const d = Math.abs((ours.data[i] ?? 0) - (theirs.data[i] ?? 0))
        max = Math.max(max, d)
        sum += d
        if (d > 1) over++
      }
      const count = (ours.data.length / 4) * 3
      return { max, mean: sum / count, over: over / count }
    },
    [[...shot], [...expected]] as const,
  )
}

test.describe('the lens of tabs against Liquid Glass UI’s', () => {
  test.beforeEach(({ browserName }) => {
    test.skip(browserName !== 'chromium', 'Their traces and pictures were recorded in Chromium.')
  })

  const runs: [string, string, Setup][] = [
    ['press', 'press', {}],
    ['pressDark', 'press', { scheme: 'dark' }],
    ['hold', 'hold', {}],
    ['travel', 'travel', {}],
    ['key', 'key', {}],
  ]
  for (const [name, sequence, setup] of runs) {
    test(`${name}: the same draws, with the same uniforms in each`, async ({ page: p }) => {
      await open(p, setup)
      await sequences[sequence]?.(p)
      const ours = await drawn(p)
      const theirs = traces[name]
      if (theirs === undefined) throw new Error(`no trace ${name}`)
      // The same draws. On a start of the renderer's first program that is slow the first draw of a lens waits a
      // frame for it (the hold, 18 of 19 on one run in three), so one draw fewer is the same trace from its second
      // draw, or cut short by one at its end: either way every draw there is has their uniforms.
      expect(ours.length).toBeGreaterThanOrEqual(theirs.draws - 1)
      expect(ours.length).toBeLessThanOrEqual(theirs.draws)
      const late = theirs.draws - ours.length
      const best = [0, late].map((first) => mismatches(ours, theirs, first).slice(0, 8))
      expect(best.find((m) => m.length === 0) ?? best[0]).toEqual([])
    })
  }

  // Their pictures, 420 × 220 from the page's corner, the lens held on the selected tab (or, for the hold, the
  // glass under a press on another tab, or the lens on its way). The rim mirrors a picture of the page around the
  // tabs, which they take of the DOM and we do not (the colour the tabs sit on stands in): up to 18 of 255 apart at
  // the rim, and exact in the other 96% or more of the picture.
  const pictures: [string, string, string, number, Setup, { max: number; mean: number }?][] = [
    ['press', 'tabs-pressed-light.png', 'press', 1, {}],
    ['press, dark', 'tabs-pressed-dark.png', 'press', 1, { scheme: 'dark' }],
    ['hold', 'tabs-held-light.png', 'settle', 1, {}],
    ['press at dpr 2', 'tabs-pressed-light@2x.png', 'press', 2, {}],
    ['press, dark, at dpr 2', 'tabs-pressed-dark@2x.png', 'press', 2, { scheme: 'dark' }],
    // On its way between two tabs of a column, where its canvas goes along with it. (Glass or its canvas a device px or
    // two beside its place is 23 or more off, and a shadow cut short has a mean over 0.1.)
    [
      'travel, on its way',
      'tabs-travelling-light@3x.png',
      'glide',
      3,
      { size: 'lg', orientation: 'vertical' },
      { max: 14, mean: 0.07 },
    ],
  ]
  for (const [name, reference, sequence, dpr, setup, limit = { max: 25, mean: 0.25 }] of pictures) {
    test.describe(`the picture of the ${name}`, () => {
      test.use({ deviceScaleFactor: dpr })
      test('is theirs, but for the rim', async ({ page: p }) => {
        await open(p, setup)
        await sequences[sequence]?.(p)
        const { max, mean, over } = await difference(p, reference)
        expect(max).toBeLessThanOrEqual(limit.max)
        expect(mean).toBeLessThan(limit.mean)
        expect(over).toBeLessThan(0.04)
      })
    })
  }
})
