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
  test('Escape asks to close it, and focus goes back to the trigger', async ({ page: p }) => {
    await serve(p)
    await p.focus('#trigger')
    await p.keyboard.press('Enter')
    expect(await isOpen(p)).toBe(true)
    expect(await p.evaluate(() => document.activeElement?.id)).toBe('content')
    await p.keyboard.press('Escape')
    await expect.poll(() => isOpen(p)).toBe(false)
    expect(await log(p)).toEqual([{ reason: 'escape', returnValue: '' }])
    expect(await p.evaluate(() => document.activeElement?.id)).toBe('trigger')
  })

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
      // It is applied with the canvas as `this` below.
      // oxlint-disable-next-line typescript/unbound-method
      const original = HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...args: unknown[]) {
        if (args[0] === 'webgl2') return null
        return (original as (...a: unknown[]) => unknown).apply(this, args)
      } as typeof original
    })
    await serve(p, { backdrop: true })
    await p.click('#trigger')
    expect(await isOpen(p)).toBe(true)
    expect(await p.evaluate(() => (window as unknown as PopoverWindow).pop.tier)).not.toBe('webgl2')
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
