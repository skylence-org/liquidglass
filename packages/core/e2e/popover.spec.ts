import { readFileSync } from 'node:fs'

import { expect, test, type Page } from '@playwright/test'

// createPopover (popover.ts, on popup.ts and position.ts): what it does with native elements on a plain page, over four
// quadrants of colour (the picture of the page behind it, for the webgl2 tier), and without WebGL2 at all.
const ORIGIN = 'https://liquidglass.test'

type Lg = typeof import('../src/index.ts')
type PopoverWindow = Window & {
  lg: Lg
  pop: ReturnType<Lg['createPopover']>
  log: unknown[]
  toggles: boolean[]
  contexts: number
}

type Setup = {
  /** createPopover options, besides the trigger (and a backdrop, when `backdrop`). */
  options?: Record<string, unknown>
  /** Where the trigger stands. */
  at?: { left: number; top: number }
  /** Draw from the four quadrants (the webgl2 tier). */
  backdrop?: boolean
  /** The popover refuses a dismissal (`onDismiss` returns false). */
  keep?: boolean
  /** The trigger answers by refusing (`onToggle` returns false). */
  refuse?: boolean
  /** What is in the popover. */
  markup?: string
}

const WORDS = `<h2 data-glass-popover-title>Remind me</h2>
<p data-glass-popover-description>Pick a time.</p>
<button id="hour" data-glass-popover-close>In an hour</button>
<button id="tomorrow" data-glass-popover-close data-variant="solid">Tomorrow morning</button>`

const html = ({
  options = {},
  at = { left: 300, top: 200 },
  backdrop = false,
  keep = false,
  refuse = false,
  markup = WORDS,
}: Setup): string =>
  `<!doctype html><html><head><link rel="stylesheet" href="/glass.css"></head>
<body style="margin:0;background:#fff;font-family:ui-sans-serif,system-ui,sans-serif;line-height:1.5">
<canvas id="scene" style="position:absolute;left:0;top:0;width:800px;height:600px"></canvas>
<button id="trigger" style="position:absolute;left:${at.left}px;top:${at.top}px;width:100px;height:40px">Open</button>
<button id="other" style="position:absolute;left:10px;top:550px">Other</button>
<div id="content">${markup}</div>
<div style="height:3000px"></div>
<script type="module">
  import * as lg from '/core.mjs'
  const scene = document.querySelector('#scene')
  const dpr = window.devicePixelRatio
  scene.width = 800 * dpr
  scene.height = 600 * dpr
  const ctx = scene.getContext('2d')
  ctx.scale(dpr, dpr)
  for (const [x, y, colour] of [[0, 0, '#ff0000'], [400, 0, '#00ff00'], [0, 300, '#0000ff'], [400, 300, '#ffff00']]) {
    ctx.fillStyle = colour
    ctx.fillRect(x, y, 400, 300)
  }
  window.lg = lg
  window.log = []
  window.toggles = []
  window.pop = lg.createPopover(document.querySelector('#content'), {
    trigger: document.querySelector('#trigger'),
    ...${JSON.stringify(options)},
    onDismiss: (d) => { window.log.push(d); return ${keep ? 'false' : 'undefined'} },
    onToggle: (open) => { window.toggles.push(open); return ${refuse ? 'false' : 'undefined'} },
    ${backdrop ? 'backdrop: scene,' : ''}
  })
  document.body.dataset.ready = ''
</script></body></html>`

async function serve(p: Page, setup: Setup = {}): Promise<void> {
  await p.route(`${ORIGIN}/glass.css`, (route) =>
    route.fulfill({ path: 'packages/core/glass.css', contentType: 'text/css' }),
  )
  await p.route(`${ORIGIN}/core.mjs`, (route) =>
    route.fulfill({ path: 'packages/core/dist/index.mjs', contentType: 'text/javascript' }),
  )
  await p.route(`${ORIGIN}/`, (route) => route.fulfill({ contentType: 'text/html', body: html(setup) }))
  await p.goto(`${ORIGIN}/`)
  await p.waitForSelector('body[data-ready]')
}

const isOpen = (p: Page): Promise<boolean> =>
  p.evaluate(() => document.querySelector('#content')?.matches(':popover-open') ?? false)

/** A box once its way in (a spring of scale and fade) has settled. */
type Rect = { x: number; y: number; width: number; height: number }
const box = async (p: Page, selector: string): Promise<Rect> => {
  await p.waitForFunction(() => document.getAnimations().length === 0)
  return p.evaluate<Rect, string>((s) => {
    const { x, y, width, height } = (document.querySelector(s) as HTMLElement).getBoundingClientRect()
    return { x, y, width, height }
  }, selector)
}

const log = (p: Page): Promise<{ reason: string }[]> =>
  p.evaluate(() => (window as unknown as PopoverWindow).log as { reason: string }[])

test.describe('popover: opening and placing', () => {
  test('stays open when focus comes to where it was once going, and was kept from', async ({ page: p }) => {
    await serve(p)
    await p.click('#trigger')
    await p.evaluate(() => {
      const hour = document.querySelector('#hour') as HTMLElement
      const other = document.querySelector('#other') as HTMLElement
      hour.focus()
      // The page keeps focus in the popover, as it leaves for the button outside.
      hour.addEventListener(
        'focusout',
        () => {
          document.querySelector<HTMLElement>('#tomorrow')?.focus()
        },
        { once: true },
      )
      other.focus()
    })
    expect(await p.evaluate(() => document.activeElement?.id)).toBe('tomorrow')
    expect(await isOpen(p)).toBe(true)
    // Opened again, with focus nowhere: a script that focuses the button is no way out of the popover.
    await p.keyboard.press('Escape')
    await expect.poll(() => isOpen(p)).toBe(false)
    await p.evaluate(() => {
      ;(window as unknown as PopoverWindow).pop.show()
      ;(document.activeElement as HTMLElement).blur()
      document.querySelector<HTMLElement>('#other')?.focus()
    })
    expect(await isOpen(p)).toBe(true)
  })

  test('opens on a press of the trigger, below it and centred, and shuts on a second press', async ({ page: p }) => {
    await serve(p)
    expect(await isOpen(p)).toBe(false)
    await p.click('#trigger')
    expect(await isOpen(p)).toBe(true)
    const [t, c] = [await box(p, '#trigger'), await box(p, '#content')]
    expect(c.y).toBeCloseTo(t.y + t.height + 8, 0)
    expect(c.x + c.width / 2).toBeCloseTo(t.x + t.width / 2, 0)
    expect(c.width).toBeCloseTo(288, 0)
    await p.click('#trigger')
    await expect.poll(() => isOpen(p)).toBe(false)
    // The press on the trigger is a toggle, not a press outside that closes it and a click that opens it again.
    expect(await log(p)).toEqual([{ reason: 'close', returnValue: '' }])
  })

  test('Escape closes it and focus goes back to the trigger when the press on the trigger gave it no focus', async ({
    page: p,
  }) => {
    await serve(p)
    // Safari on macOS, with its default settings, gives a button no focus when it is pressed: the same by hand.
    await p.evaluate(() => {
      document.querySelector('#trigger')?.addEventListener('mousedown', (event) => {
        event.preventDefault()
      })
    })
    await p.click('#trigger')
    expect(await isOpen(p)).toBe(true)
    expect(await p.evaluate(() => document.activeElement?.id)).not.toBe('trigger')
    await p.keyboard.press('Escape')
    await expect.poll(() => isOpen(p)).toBe(false)
    expect(await p.evaluate(() => document.activeElement?.id)).toBe('trigger')
  })

  test('says what it is to assistive technology, and what it is for from its title and description', async ({
    page: p,
  }) => {
    await serve(p)
    const before = await p.evaluate(() => document.querySelector('#trigger')?.getAttribute('aria-expanded'))
    expect(before).toBe('false')
    await p.click('#trigger')
    const aria = await p.evaluate(() => {
      const trigger = document.querySelector('#trigger') as HTMLElement
      const content = document.querySelector('#content') as HTMLElement
      const named = (attribute: string): string | undefined =>
        document.querySelector(`[id="${content.getAttribute(attribute) ?? ''}"]`)?.textContent ?? undefined
      return {
        expanded: trigger.getAttribute('aria-expanded'),
        haspopup: trigger.getAttribute('aria-haspopup'),
        controls: trigger.getAttribute('aria-controls') === content.id && content.id !== '',
        role: content.getAttribute('role'),
        name: named('aria-labelledby'),
        description: named('aria-describedby'),
        state: content.dataset['state'],
      }
    })
    expect(aria).toEqual({
      expanded: 'true',
      haspopup: 'dialog',
      controls: true,
      role: 'dialog',
      name: 'Remind me',
      description: 'Pick a time.',
      state: 'open',
    })
    await p.keyboard.press('Escape')
    await expect
      .poll(() => p.evaluate(() => document.querySelector('#trigger')?.getAttribute('aria-expanded')))
      .toBe('false')
  })

  test('lies above the trigger when there is no room below, and says which side it landed on', async ({ page: p }) => {
    await serve(p, { at: { left: 300, top: 520 } })
    await p.click('#trigger')
    const [t, c] = [await box(p, '#trigger'), await box(p, '#content')]
    expect(c.y + c.height).toBeCloseTo(t.y - 8, 0)
    expect(await p.evaluate(() => (document.querySelector('#content') as HTMLElement).dataset['side'])).toBe('top')
  })

  test('lies over its trigger when asked: from its edge, or round its middle', async ({ page: p }) => {
    await serve(p, { options: { over: 'edge', align: 'start' } })
    await p.click('#trigger')
    let [t, c] = [await box(p, '#trigger'), await box(p, '#content')]
    expect([c.x, c.y]).toEqual([t.x, t.y])
    await p.evaluate(() => {
      ;(window as unknown as PopoverWindow).pop.destroy()
    })
    await p.reload()
    await serve(p, { options: { over: 'center' } })
    await p.click('#trigger')
    ;[t, c] = [await box(p, '#trigger'), await box(p, '#content')]
    expect(c.x + c.width / 2).toBeCloseTo(t.x + t.width / 2, 0)
    expect(c.y + c.height / 2).toBeCloseTo(t.y + t.height / 2, 0)
  })

  test('follows its trigger when the page scrolls, and tells the CSS how much room it has', async ({ page: p }) => {
    await serve(p, { at: { left: 300, top: 300 } })
    await p.click('#trigger')
    const before = (await box(p, '#content')).y
    await p.evaluate(() => {
      window.scrollTo(0, 40)
    })
    await expect.poll(async () => (await box(p, '#content')).y).toBeCloseTo(before - 40, 0)
    const room = await p.evaluate(() =>
      getComputedStyle(document.querySelector('#content') as HTMLElement).getPropertyValue('--glass-available-height'),
    )
    expect(Number(room.replace('px', ''))).toBeGreaterThan(100)
  })
})

test.describe('popover: closing', () => {
  for (const [name, key] of [
    ['Escape', 'Escape'],
    ['Command-Period', 'Meta+.'],
  ] as const) {
    test(`${name} asks to close it, and focus goes back to the trigger`, async ({ page: p }) => {
      await serve(p)
      await p.focus('#trigger')
      await p.keyboard.press('Enter')
      expect(await isOpen(p)).toBe(true)
      expect(await p.evaluate(() => document.activeElement?.id)).toBe('content')
      await p.keyboard.press(key)
      await expect.poll(() => isOpen(p)).toBe(false)
      expect(await log(p)).toEqual([{ reason: 'escape', returnValue: '' }])
      expect(await p.evaluate(() => document.activeElement?.id)).toBe('trigger')
    })
  }

  test('a press outside asks to close it, a press inside does not, and Tab out of it closes it', async ({
    page: p,
  }) => {
    await serve(p)
    await p.click('#trigger')
    await p.click('#content h2')
    expect(await isOpen(p)).toBe(true)
    await p.mouse.click(700, 100)
    await expect.poll(() => isOpen(p)).toBe(false)
    expect((await log(p)).at(-1)?.reason).toBe('outside')
    await p.click('#trigger')
    await p.focus('#tomorrow')
    await p.keyboard.press('Tab')
    await expect.poll(() => isOpen(p)).toBe(false)
  })

  test('a close part closes it, and runs its own click first', async ({ page: p }) => {
    await serve(p)
    await p.click('#trigger')
    await p.evaluate(() => {
      document.querySelector('#hour')?.addEventListener('click', () => {
        ;(window as unknown as PopoverWindow).log.push('hour')
      })
    })
    await p.click('#hour')
    await expect.poll(() => isOpen(p)).toBe(false)
    expect(await log(p)).toEqual(['hour', { reason: 'close', returnValue: '' }])
  })

  test('stays open while its owner says so (a controlled popover), and opens only when its owner says so', async ({
    page: p,
  }) => {
    await serve(p, { keep: true })
    await p.click('#trigger')
    await p.keyboard.press('Escape')
    await expect.poll(async () => (await log(p)).length).toBe(1)
    expect(await isOpen(p)).toBe(true)
    await p.evaluate(() => {
      ;(window as unknown as PopoverWindow).pop.close()
    })
    expect(await isOpen(p)).toBe(false)
    await p.reload()
    await serve(p, { refuse: true })
    await p.click('#trigger')
    expect(await isOpen(p)).toBe(false)
    expect(await p.evaluate(() => (window as unknown as PopoverWindow).toggles)).toEqual([true])
  })
})

test.describe('popover: the glass', () => {
  test('is the css material over arbitrary content, and draws on the webgl2 tier from a backdrop', async ({
    page: p,
  }) => {
    await serve(p)
    await p.click('#trigger')
    expect(await p.evaluate(() => (window as unknown as PopoverWindow).pop.tier)).not.toBe('webgl2')
    const css = await p.evaluate(() => {
      const style = getComputedStyle(document.querySelector('#content') as HTMLElement)
      return {
        filter: style.backdropFilter || style.getPropertyValue('-webkit-backdrop-filter'),
        radius: style.borderTopLeftRadius,
      }
    })
    expect(css.filter).toContain('blur')
    expect(css.radius).toBe('26px')
    await p.reload()
    await serve(p, { backdrop: true })
    await p.click('#trigger')
    await expect.poll(() => p.evaluate(() => (window as unknown as PopoverWindow).pop.tier)).toBe('webgl2')
    expect(await p.locator('#content canvas').count()).toBe(1)
  })

  test('works with WebGL2 turned off, and holds no canvas shut', async ({ page: p }) => {
    await p.addInitScript(() => {
      // (An OffscreenCanvas as well: the glass may draw on either.)
      for (const proto of [HTMLCanvasElement.prototype, OffscreenCanvas.prototype] as const) {
        // It is applied with the canvas as `this` below.
        // oxlint-disable-next-line typescript/unbound-method
        const original = proto.getContext as (this: unknown, ...args: unknown[]) => unknown
        proto.getContext = function (this: unknown, ...args: unknown[]) {
          if (args[0] === 'webgl2') return null
          return original.apply(this, args)
        } as typeof proto.getContext
      }
    })
    await serve(p, { backdrop: true })
    await p.click('#trigger')
    expect(await isOpen(p)).toBe(true)
    // The glass learns there is no context when it first draws: the tier steps down then.
    await expect.poll(() => p.evaluate(() => (window as unknown as PopoverWindow).pop.tier)).not.toBe('webgl2')
    await p.keyboard.press('Escape')
    await expect.poll(() => p.locator('#content canvas').count()).toBe(0)
  })

  test('takes the glass off when it has shut, and everything it set off when it is destroyed', async ({ page: p }) => {
    await serve(p, { backdrop: true })
    await p.click('#trigger')
    await expect.poll(() => p.locator('#content canvas').count()).toBe(1)
    await p.keyboard.press('Escape')
    await expect.poll(() => p.locator('#content canvas').count()).toBe(0)
    await p.evaluate(() => {
      ;(window as unknown as PopoverWindow).pop.destroy()
    })
    // (Each is as the page wrote it: the content has its id, the trigger its id and style.)
    expect(await p.evaluate(() => document.querySelector('#content')?.getAttributeNames())).toEqual(['id'])
    expect(await p.evaluate(() => document.querySelector('#trigger')?.getAttributeNames())).toEqual(['id', 'style'])
  })
})

/** Their picture's scene: four quadrants, a hidden trigger where theirs stood, the words they carry. */
const picture = (tier: string): string =>
  `<!doctype html><html><head><link rel="stylesheet" href="/glass.css"></head>
<body style="margin:0;background:#fff;font-family:ui-sans-serif,system-ui,sans-serif;line-height:1.5">
<canvas id="scene" style="position:absolute;left:0;top:0;width:800px;height:600px"></canvas>
<button id="trigger" style="position:absolute;left:300px;top:200px;width:120px;height:48px;padding:0;border:0;opacity:0"></button>
<div id="content"><div style="height:120px"></div></div>
<script type="module">
import * as lg from '/core.mjs'
const scene = document.querySelector('#scene')
const dpr = window.devicePixelRatio
scene.width = 800 * dpr
scene.height = 600 * dpr
const ctx = scene.getContext('2d')
ctx.scale(dpr, dpr)
for (const [x, y, colour] of [[0, 0, '#ff0000'], [400, 0, '#00ff00'], [0, 300, '#0000ff'], [400, 300, '#ffff00']]) {
  ctx.fillStyle = colour
  ctx.fillRect(x, y, 400, 300)
}
const options = { trigger: document.querySelector('#trigger'), over: 'edge', side: 'bottom', sideOffset: 0 }
if ('${tier}' === 'webgl2') options.backdrop = scene
else options.tier = '${tier}'
lg.createPopover(document.querySelector('#content'), options)
document.body.dataset.ready = ''
</script></body></html>`

/** Per channel over the picture, leaving out the words (the reference was set in a Mac's font): the largest and the mean. */
async function against(p: Page, tier: string): Promise<{ pane: Rect; max: number; mean: number }> {
  await p.route(`${ORIGIN}/glass.css`, (route) =>
    route.fulfill({ path: 'packages/core/glass.css', contentType: 'text/css' }),
  )
  await p.route(`${ORIGIN}/core.mjs`, (route) =>
    route.fulfill({ path: 'packages/core/dist/index.mjs', contentType: 'text/javascript' }),
  )
  await p.route(`${ORIGIN}/`, (route) => route.fulfill({ contentType: 'text/html', body: picture(tier) }))
  await p.goto(`${ORIGIN}/`)
  await p.waitForSelector('body[data-ready]', { state: 'attached' })
  await p.click('#trigger', { force: true })
  const pane = await box(p, '#content')
  // The pane's opening is over (a transition, on the real clock), and two frames have drawn what it left.
  await p.evaluate(async () => {
    await Promise.allSettled(document.getAnimations().map((animation) => animation.finished))
    await new Promise<void>((done) => {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          done()
        })
      })
    })
  })
  const words = await p.evaluate(() =>
    [...document.querySelectorAll('#content > *')].map((e) => {
      const r = e.getBoundingClientRect()
      return [r.x - 180 - 2, r.y - 150 - 2, r.width + 4, r.height + 4]
    }),
  )
  const shot = await p.screenshot({ clip: { x: 180, y: 150, width: 440, height: 300 } })
  const expected = readFileSync(new URL('reference/popover-light.png', import.meta.url))
  const result = await p.evaluate(
    async ([a, b, masked]) => {
      // Runs in the page: it can take nothing from this module.
      // oxlint-disable-next-line unicorn/consistent-function-scoping
      const decode = async (base64: string): Promise<Uint8ClampedArray> => {
        const bytes = Uint8Array.from(atob(base64), (c) => c.codePointAt(0) ?? 0)
        const bitmap = await createImageBitmap(new Blob([bytes]))
        const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
        const context = canvas.getContext('2d')
        if (context === null) throw new Error('no 2d context')
        context.drawImage(bitmap, 0, 0)
        return context.getImageData(0, 0, bitmap.width, bitmap.height).data
      }
      const [x, y] = await Promise.all([decode(a as string), decode(b as string)])
      const rects = masked as number[][]
      let max = 0
      let sum = 0
      let count = 0
      for (let i = 0; i < x.length; i += 4) {
        const px = (i / 4) % 440
        const py = Math.floor(i / 4 / 440)
        if (rects.some(([rx = 0, ry = 0, rw = 0, rh = 0]) => px >= rx && px < rx + rw && py >= ry && py < ry + rh))
          continue
        for (let c = 0; c < 3; c += 1) {
          const d = Math.abs((x[i + c] ?? 0) - (y[i + c] ?? 0))
          max = Math.max(max, d)
          sum += d
          count += 1
        }
      }
      return { max, mean: sum / count }
    },
    [shot.toString('base64'), expected.toString('base64'), words],
  )
  return { pane, ...result }
}

// Against Liquid Glass UI's own GlassPopover (reference/README.md): the picture recorded from their harness with
// tools/reference/popover.mjs over four quadrants of 400 x 300 in an 800 x 600 window, a 288 x 152 pane. Theirs is not the card
// pass (its own canvas, a glow of 0.22, the pane drawn 8 px low): the difference is measured and kept as a ceiling.
test.describe('popover: against theirs', () => {
  test.use({ viewport: { width: 800, height: 600 } })

  for (const tier of ['css', 'svg', 'webgl2'] as const) {
    test(`the ${tier} tier: the same pane, and the pictures differ by no more than they were measured to`, async ({
      page: p,
      browserName,
    }) => {
      test.skip(browserName !== 'chromium', 'The reference pictures were taken in Chromium.')
      const { pane, max, mean } = await against(p, tier)
      console.log(`popover against theirs, ${tier}: mean ${mean.toFixed(2)}, max ${max}`)
      expect([Math.round(pane.width), Math.round(pane.height)]).toEqual([288, 152])
      expect(mean).toBeLessThan(CEILING[tier].mean)
      expect(max).toBeLessThan(CEILING[tier].max)
    })
  }
})

/** How far ours may be from theirs, measured (reference/README.md): css and svg 5.81 mean and 203 largest, webgl2 1.78 and 29. */
const CEILING = {
  css: { mean: 6.5, max: 210 },
  svg: { mean: 6.5, max: 210 },
  webgl2: { mean: 2.5, max: 35 },
}

/** How many transitions the panel has started since the page asked. */
const runs = (p: Page): Promise<number> => p.evaluate(() => (window as unknown as { runs: number }).runs)

test.describe('popover: what a key opens is there at once', () => {
  test('a key opens and shuts it with no motion; a press keeps the motion', async ({ page: p }) => {
    await serve(p)
    await p.evaluate(() => {
      const w = window as unknown as { runs: number }
      w.runs = 0
      document.querySelector('#content')?.addEventListener('transitionrun', (event) => {
        if (event.target === event.currentTarget) w.runs++
      })
      document.querySelector<HTMLElement>('#trigger')?.focus()
    })
    await p.keyboard.press('Enter')
    expect(await isOpen(p)).toBe(true)
    expect(await p.evaluate(() => getComputedStyle(document.querySelector('#content')!).opacity)).toBe('1')
    await p.keyboard.press('Escape')
    expect(await p.evaluate(() => getComputedStyle(document.querySelector('#content')!).display)).toBe('none')
    expect(await runs(p)).toBe(0)
    await p.click('#trigger')
    await expect.poll(() => runs(p)).toBeGreaterThan(0)
  })
})

test('its shadow is that of the original: lighter than a dialog casts', async ({ page: p }) => {
  await serve(p)
  await p.click('#trigger')
  const shadow = (): Promise<string> =>
    p.evaluate(() => getComputedStyle(document.querySelector('#content')!, '::before').boxShadow)
  expect(await shadow()).toMatch(/0px 20px 48px 0px, .* 0px 3px 10px 0px$/u)
  await p.evaluate(() => {
    document.documentElement.dataset['theme'] = 'dark'
  })
  expect(await shadow()).toMatch(/^rgba\(0, 0, 0, 0\.34\) 0px 22px 55px 0px$/u)
})
