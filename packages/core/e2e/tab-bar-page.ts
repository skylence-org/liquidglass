import type { Page } from '@playwright/test'

import { record, run, type TabsWindow, type Values } from './tabs-page.ts'

// The page the tab bar specs open: a bar at 40, 170 over a canvas of four coloured squares, on a stopped clock, with
// the recorder of the glass shader's uniforms that the tabs' page has.
const ORIGIN = 'https://liquidglass.test'

export const TABS = ['home', 'search', 'inbox', 'profile']

export type Setup = {
  scheme?: 'light' | 'dark'
  value?: string
  disabled?: string
  /** No backdrop: the bar is drawn by glass.css. */
  plain?: boolean
}

/** A bar whose labels have no text and whose icons are filled boxes: no font is in its picture. */
const markup = (disabled?: string): string =>
  TABS.map(
    (value) =>
      `<button type="button" role="tab" data-value="${value}" aria-label="${value}"${value === disabled ? ' disabled' : ''}><span data-glass-icon aria-hidden="true"><span style="display:block;border-radius:8px;background:currentColor"></span></span><span data-glass-label>&nbsp;</span></button>`,
  ).join('')

/** Serves the bar and opens the page, thirty frames in. */
export async function open(p: Page, { scheme = 'light', value = 'home', disabled, plain }: Setup = {}): Promise<void> {
  await p.clock.install({ time: 1_700_000_000_000 })
  await p.clock.pauseAt(1_700_000_000_096)
  await p.addInitScript(record)
  await p.route(`${ORIGIN}/glass.css`, (route) =>
    route.fulfill({ path: 'packages/core/glass.css', contentType: 'text/css' }),
  )
  await p.route(`${ORIGIN}/core.mjs`, (route) =>
    route.fulfill({ path: 'packages/core/dist/index.mjs', contentType: 'text/javascript' }),
  )
  await p.route(`${ORIGIN}/`, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><html${scheme === 'dark' ? ' class="dark"' : ''}><head><link rel="stylesheet" href="/glass.css"><style>html,body{margin:0;background:${scheme === 'dark' ? '#09090b' : '#fff'}}</style></head><body>
<canvas id="page" width="400" height="400" style="display:block"></canvas>
<div style="position:absolute;left:40px;top:170px;width:360px">
<div id="bar" data-glass data-glass-tab-bar aria-label="Sections" style="width:360px">${markup(disabled)}</div></div>
<script type="module">
  import { createTabBar } from '/core.mjs'
  const canvas = document.getElementById('page')
  const context = canvas.getContext('2d')
  for (const [i, colour] of ['#e11d48', '#2563eb', '#16a34a', '#f59e0b'].entries()) {
    context.fillStyle = colour
    context.fillRect((i % 2) * 200, (i >> 1) * 200, 200, 200)
  }
  window.changes = []
  window.bar = createTabBar(document.getElementById('bar'), {
    backdrop: ${plain === true ? 'undefined' : 'canvas'},
    value: '${value}',
    onValueChange: (v) => window.changes.push(v),
  })
</script></body></html>`,
    }),
  )
  await p.goto(`${ORIGIN}/`)
  await run(p, 480)
}

/** Whether a draw was the lens's (the bar's own glass has no `uTab`). */
export const lensDraws = (p: Page): Promise<Values[]> =>
  p.evaluate(() =>
    (window as unknown as TabsWindow).drawn.frames.filter((f) => Array.isArray(f['uTab']) && (f['uTab'][0] ?? 0) > 0),
  )

export const has = (p: Page, name: string): Promise<boolean> =>
  p.evaluate((n) => document.querySelector('#bar')?.hasAttribute(n) ?? false, name)

export const changes = (p: Page): Promise<string[]> =>
  p.evaluate(() => (window as unknown as { changes: string[] }).changes)

/** Moves the mouse in a line, one step a 16 ms frame. */
export async function drag(p: Page, from: [number, number], to: [number, number], frames: number): Promise<void> {
  for (let i = 1; i <= frames; i++) {
    // One frame after the other, in order.
    // oxlint-disable-next-line no-await-in-loop
    await p.mouse.move(from[0] + ((to[0] - from[0]) * i) / frames, from[1] + ((to[1] - from[1]) * i) / frames)
    // oxlint-disable-next-line no-await-in-loop
    await run(p, 16)
  }
}
