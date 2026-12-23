import { expect, test, type Page } from '@playwright/test'

import { tabKey } from './tab-key.ts'

// A popup and its trigger: the trigger's glass is held still while the popup is open, the popup lies against the trigger as
// laid out, focus goes between the two, and what a popup wrote comes off again. (What a popover, a menu and a select do on
// their own is in their own specs.)
const ORIGIN = 'https://liquidglass.test'

type Lg = typeof import('../src/index.ts')
type W = Window & { lg: Lg; pop: ReturnType<Lg['createPopover']>; reasons: string[]; focused: string[]; keep: boolean }

/** `frame`: the CSS of the box round the trigger. `own`: the trigger's own CSS. */
const html = ({ frame = '', own = '' }: { frame?: string; own?: string }): string => `<!doctype html><html><head>
<link rel="stylesheet" href="/glass.css"><style>#frame { ${frame} } #trigger { ${own} }</style></head>
<body style="margin:0;background:#fff;font-family:Arial,sans-serif">
<canvas id="scene" width="800" height="600" style="position:absolute;left:0;top:0"></canvas>
<button id="before" style="position:absolute;left:10px;top:10px">Before</button>
<div id="frame" style="position:absolute;left:200px;top:100px"><button id="trigger" type="button" data-glass data-glass-button style="width:100px">Open</button></div>
<div id="content"><h2 data-glass-popover-title>Words</h2><button id="skipped" tabindex="-1">Skipped</button><button id="first">First</button><button id="last">Last</button></div>
<button id="after" style="position:absolute;left:10px;top:550px">After</button>
<script type="module">
  import * as lg from '/core.mjs'
  const scene = document.getElementById('scene')
  const ctx = scene.getContext('2d')
  ctx.fillStyle = '#3366ff'
  ctx.fillRect(0, 0, 800, 600)
  const trigger = document.getElementById('trigger')
  window.lg = lg
  window.reasons = []
  window.focused = []
  window.keep = false
  document.addEventListener('focusin', (event) => window.focused.push(event.target.id))
  lg.createGlass(trigger, { backdrop: scene, interactive: true, pull: true })
  window.pop = lg.createPopover(document.getElementById('content'), {
    trigger,
    onDismiss: ({ reason }) => { window.reasons.push(reason); return !window.keep },
  })
  document.body.dataset.ready = ''
</script></body></html>`

async function serve(p: Page, setup: { frame?: string; own?: string } = {}): Promise<void> {
  await p.route(`${ORIGIN}/glass.css`, (route) =>
    route.fulfill({ path: 'packages/core/glass.css', contentType: 'text/css' }),
  )
  await p.route(`${ORIGIN}/core.mjs`, (route) =>
    route.fulfill({ path: 'packages/core/dist/index.mjs', contentType: 'text/javascript' }),
  )
  await p.route(`${ORIGIN}/`, (route) => route.fulfill({ contentType: 'text/html', body: html(setup) }))
  await p.goto(`${ORIGIN}/`)
  await p.waitForSelector('body[data-ready]', { state: 'attached' })
  await p.waitForFunction(() => document.querySelector<HTMLElement>('#trigger')?.dataset['glassTier'] === 'webgl2')
}

const open = (p: Page): Promise<boolean> =>
  p.evaluate(() => document.querySelector('#content')?.matches(':popover-open') ?? false)
const scale = (p: Page): Promise<string> =>
  p.evaluate(() => document.querySelector<HTMLElement>('#trigger')?.style.scale ?? '')
const active = (p: Page): Promise<string> => p.evaluate(() => document.activeElement?.id ?? '')
const box = (p: Page, id: string): Promise<{ x: number; y: number; width: number; height: number }> =>
  p.evaluate((of) => {
    const { x, y, width, height } = (document.querySelector(`#${of}`) as HTMLElement).getBoundingClientRect()
    return { x, y, width, height }
  }, id)

test.describe('the trigger of an open popup', () => {
  test('does not swell under the pointer while the popup is open, and does again once it has shut', async ({
    page: p,
  }) => {
    await serve(p)
    await p.hover('#trigger')
    await expect.poll(() => scale(p)).toBe('1.04')
    await p.click('#trigger')
    expect(await open(p)).toBe(true)
    await expect.poll(() => scale(p)).toBe('')
    // The pointer comes back onto it: still held.
    await p.mouse.move(5, 5)
    await p.hover('#trigger')
    await p.evaluate(
      () =>
        new Promise<void>((done) => {
          requestAnimationFrame(() => {
            requestAnimationFrame(() => {
              done()
            })
          })
        }),
    )
    expect(await scale(p)).toBe('')
    await p.evaluate(() => {
      ;(window as unknown as W).pop.close()
    })
    await expect.poll(() => scale(p)).toBe('1.04')
  })

  for (const [name, setup] of [
    ['under a scaled ancestor', { frame: 'transform: scale(1.5); transform-origin: 0 0' }],
    ['with a translate of its own', { own: 'translate: 20px 10px' }],
    ['with a translate in percent', { own: 'translate: 50% 0' }],
  ] as const) {
    test(`has its popup against it as laid out, ${name}`, async ({ page: p }) => {
      await serve(p, setup)
      await p.hover('#trigger')
      await expect.poll(() => scale(p)).toBe('1.04')
      await p.click('#trigger')
      await expect.poll(() => scale(p)).toBe('')
      await p.waitForFunction(() => document.getAnimations().length === 0)
      const [t, c] = [await box(p, 'trigger'), await box(p, 'content')]
      expect(Math.abs(c.x + c.width / 2 - (t.x + t.width / 2))).toBeLessThan(0.6)
      expect(Math.abs(c.y - (t.y + t.height + 8))).toBeLessThan(0.6)
    })
  }
})

test.describe('focus between a popover and its trigger', () => {
  test('Shift+Tab goes back to the trigger and Tab in again, the popover open; Shift+Tab off the trigger closes it', async ({
    page: p,
  }) => {
    await serve(p)
    await p.click('#trigger')
    await p.focus('#first')
    await p.keyboard.press(`Shift+${tabKey()}`)
    expect(await active(p)).toBe('trigger')
    expect(await open(p)).toBe(true)
    // (Past the button Tab does not stop at.)
    await p.keyboard.press(tabKey())
    expect(await active(p)).toBe('first')
    expect(await open(p)).toBe(true)
    await p.keyboard.press(`Shift+${tabKey()}`)
    await p.keyboard.press(`Shift+${tabKey()}`)
    await expect.poll(() => open(p)).toBe(false)
    expect(await active(p)).toBe('before')
  })

  test('a press outside that was refused is forgotten: closed from inside later, focus goes back to the trigger', async ({
    page: p,
  }) => {
    await serve(p)
    // (Safari on macOS gives a pressed button no focus: no opener to go back to.)
    await p.evaluate(() => {
      for (const id of ['trigger', 'first'])
        document.querySelector(`#${id}`)?.addEventListener('mousedown', (event) => {
          event.preventDefault()
        })
      ;(window as unknown as W).keep = true
    })
    await p.click('#trigger')
    await p.mouse.click(600, 400)
    expect(await p.evaluate(() => (window as unknown as W).reasons)).toEqual(['outside'])
    expect(await open(p)).toBe(true)
    await p.evaluate(() => {
      document.querySelector('#first')?.addEventListener('click', () => {
        ;(window as unknown as W).pop.close()
      })
    })
    await p.click('#first')
    expect(await open(p)).toBe(false)
    expect(await active(p)).toBe('trigger')
  })

  test('one made again while it is open moves focus nowhere, and one taken off while open sends it to the trigger', async ({
    page: p,
  }) => {
    await serve(p)
    await p.click('#trigger')
    await p.focus('#last')
    await p.evaluate(() => {
      const w = window as unknown as W
      w.focused = []
      w.pop.destroy()
      w.pop = w.lg.createPopover(document.querySelector('#content') as HTMLElement, {
        trigger: document.querySelector('#trigger') as HTMLElement,
        tint: 0.8,
      })
      w.pop.show()
    })
    expect(await open(p)).toBe(true)
    expect(await active(p)).toBe('last')
    expect(await p.evaluate(() => (window as unknown as W).focused)).toEqual([])
    await p.evaluate(() => {
      ;(window as unknown as W).pop.destroy()
    })
    expect(await active(p)).toBe('trigger')
  })
})

test.describe('what a popup writes on its element', () => {
  test('comes off as it shuts, and what the page wrote after that stays when it is destroyed', async ({ page: p }) => {
    await serve(p)
    const style = (): Promise<string[]> =>
      p.evaluate(() => {
        const { style: s } = document.querySelector('#content') as HTMLElement
        return [s.position, s.left, s.top, s.margin]
      })
    await p.click('#trigger')
    expect((await style())[0]).toBe('fixed')
    await p.keyboard.press('Escape')
    await expect.poll(style).toEqual(['', '', '', ''])
    await p.evaluate(() => {
      const w = window as unknown as W
      ;(document.querySelector('#content') as HTMLElement).style.left = '7px'
      w.pop.show()
      w.pop.close()
      w.pop.destroy()
    })
    expect(await style()).toEqual(['', '7px', '', ''])
  })

  test('its name is written once: the title keeps its id however often it opens', async ({ page: p }) => {
    await serve(p)
    const ids = await p.evaluate(() => {
      const { pop } = window as unknown as W
      const title = document.querySelector('[data-glass-popover-title]') as HTMLElement
      const seen: string[] = []
      const observer = new MutationObserver(() => {})
      observer.observe(document.querySelector('#content') as HTMLElement, {
        attributes: true,
        subtree: true,
        attributeFilter: ['id', 'aria-labelledby'],
      })
      for (let i = 0; i < 3; i++) {
        pop.show()
        seen.push(title.id)
        pop.close()
      }
      return { seen: new Set(seen).size, writes: observer.takeRecords().length }
    })
    // (One id, one `aria-labelledby`: the second and third opening write neither.)
    expect(ids).toEqual({ seen: 1, writes: 2 })
  })
})

test('a select made again while its list was open opens it again, and says nothing (`open`)', async ({ page: p }) => {
  await serve(p)
  const said = await p.evaluate(() => {
    const { lg } = window as unknown as W
    const select = document.createElement('select')
    select.innerHTML = '<option>One</option><option selected>Two</option>'
    document.body.append(select)
    const log: boolean[] = []
    const onOpenChange = (now: boolean): void => {
      log.push(now)
    }
    const one = lg.createSelect(select, { onOpenChange })
    one.show()
    one.destroy()
    const two = lg.createSelect(select, { onOpenChange, tint: 0.8, open: true })
    return {
      log,
      open: two.open,
      expanded: two.trigger.getAttribute('aria-expanded'),
      row: document.activeElement?.textContent,
    }
  })
  expect(said).toEqual({ log: [true], open: true, expanded: 'true', row: 'Two' })
})
