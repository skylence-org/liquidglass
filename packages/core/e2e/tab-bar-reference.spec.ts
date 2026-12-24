import { expect, test, type Page } from '@playwright/test'

import { difference } from './difference.ts'
import { drag, open } from './tab-bar-page.ts'
import { run } from './tabs-page.ts'

// createTabBar against Liquid Glass UI's GlassTabBar on its liquid glass: the same page, pointer and frames
// (tools/reference/tab-bar.mjs, which says what one line of theirs was repaired for these pictures), 400 x 160 CSS px at
// 2 device px each. The edges of the bar and of the lens fall a fraction of a pixel apart, as theirs are drawn into a 2D
// canvas first: a few pixels there differ, and next to none elsewhere.

const CLIP = { x: 20, y: 120, width: 400, height: 160 }

/** What is done up to each picture, from the one before it. */
const MOMENTS: [string, (p: Page) => Promise<void>][] = [
  [
    'press',
    async (p) => {
      await p.mouse.move(90, 200)
      await p.mouse.down()
      await run(p, 6 * 16)
    },
  ],
  ['hold', (p) => run(p, 40 * 16)],
  ['drag', (p) => drag(p, [90, 200], [230, 200], 20)],
  [
    'past',
    async (p) => {
      await drag(p, [230, 200], [530, 240], 20)
      await run(p, 10 * 16)
    },
  ],
  [
    'land',
    async (p) => {
      await p.mouse.up()
      await run(p, 10 * 16)
    },
  ],
  ['rest', (p) => run(p, 120 * 16)],
]

test.describe('a tab bar against Liquid Glass UI’s', () => {
  test.use({ deviceScaleFactor: 2 })
  test.beforeEach(({ browserName }) => {
    test.skip(browserName !== 'chromium', 'Their pictures were recorded in Chromium.')
  })

  for (const scheme of ['light', 'dark'] as const) {
    test(`${scheme}: pressed, held, dragged, past the end, let go and at rest, it is theirs`, async ({ page: p }) => {
      await open(p, { scheme })
      const apart: Record<string, { max: number; mean: number; over: number }> = {}
      for (const [name, act] of MOMENTS) {
        // oxlint-disable-next-line no-await-in-loop
        await act(p)
        // oxlint-disable-next-line no-await-in-loop
        apart[name] = await difference(p, `tab-bar-${name}-${scheme}@2x.png`, CLIP)
      }
      console.log(scheme, JSON.stringify(apart))
      for (const [name, { max, mean, over }] of Object.entries(apart)) {
        expect.soft(max, `${name}: the largest step of a channel`).toBeLessThanOrEqual(60)
        expect.soft(mean, `${name}: the mean`).toBeLessThan(0.6)
        expect.soft(over, `${name}: the share more than 1 apart`).toBeLessThan(0.1)
      }
    })
  }
})
