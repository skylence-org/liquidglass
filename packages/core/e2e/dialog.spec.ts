import { readFileSync } from 'node:fs'

import { expect, test, type Page } from '@playwright/test'

import { tabKey } from './tab-key.ts'

// createDialog against Liquid Glass UI's own GlassDialog (reference/README.md): its pictures, recorded from their harness
// with tools/reference/dialog.mjs, over four quadrants of 400 x 300; then what a native dialog does, which theirs (on the UI
// SDK's) does differently in places, and the bug cases of the review of their code.
const ORIGIN = 'https://liquidglass.test'

type Lg = typeof import('../src/index.ts')
type DialogWindow = Window & {
  lg: Lg
  dlg: ReturnType<Lg['createDialog']>
  log: unknown[]
  contexts: number
}

const TITLE = '<h2 data-glass-dialog-title>Rename Board</h2>'
const DESCRIPTION = '<p data-glass-dialog-description>Everyone on the team will see the new name.</p>'
const BUTTONS =
  '<button data-glass-dialog-close value="cancel">Cancel</button><button data-glass-dialog-close data-variant="solid" value="save">Save</button>'
const WORDS = `${TITLE}${DESCRIPTION}<div data-glass-dialog-footer>${BUTTONS}</div>`
const SPACER = '<div style="height:120px"></div>'

type Page_ = {
  /** The page's colour. */
  bg?: string
  /** What is in the dialog, and its attributes. */
  markup?: string
  attributes?: string
  options?: Record<string, unknown>
  /** Draw from the four quadrants (the webgl2 tier). */
  backdrop?: boolean
  head?: string
  /** Opens it on a click of the trigger, as a visitor does. Default: not at all. */
  open?: boolean
}

/** The scene, a trigger button, and the dialog made with `options` (and the quadrants as its backdrop). */
const html = ({
  bg = '#ffffff',
  markup = WORDS,
  attributes = '',
  options = {},
  backdrop = true,
  head = '',
  open = false,
}: Page_): string =>
  `<!doctype html><html><head><link rel="stylesheet" href="/glass.css">${head}</head>
<body style="margin:0;background:${bg};font-family:ui-sans-serif,system-ui,sans-serif,'Apple Color Emoji','Segoe UI Emoji','Segoe UI Symbol','Noto Color Emoji';line-height:1.5">
<canvas id="scene" style="position:absolute;left:0;top:0;width:800px;height:600px"></canvas>
<button id="trigger" style="position:absolute;left:0;top:0;width:10px;height:10px;padding:0;border:0;opacity:0"></button>
<dialog id="d" ${attributes}>${markup}</dialog>
<div style="height:3000px"></div>
<script type="module">
  import * as lg from '/core.mjs'
  const scene = document.querySelector('#scene')
  // One canvas pixel to a device pixel, as the page behind theirs is painted.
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
  window.dlg = lg.createDialog(document.querySelector('#d'), {
    ...${JSON.stringify(options)},
    onDismiss: (d) => { window.log.push(d) },
    ${backdrop ? 'backdrop: scene,' : ''}
  })
  ${open ? "document.querySelector('#trigger').addEventListener('click', () => window.dlg.show(), { once: true })" : ''}
  document.body.dataset.ready = ''
</script></body></html>`

async function serve(p: Page, page: Page_): Promise<void> {
  await p.route(`${ORIGIN}/glass.css`, (route) =>
    route.fulfill({ path: 'packages/core/glass.css', contentType: 'text/css' }),
  )
  await p.route(`${ORIGIN}/core.mjs`, (route) =>
    route.fulfill({ path: 'packages/core/dist/index.mjs', contentType: 'text/javascript' }),
  )
  await p.route(`${ORIGIN}/`, (route) => route.fulfill({ contentType: 'text/html', body: html(page) }))
  await p.goto(`${ORIGIN}/`)
  await p.waitForSelector('body[data-ready]')
}

/** Counts the WebGL2 contexts the page is given (an OffscreenCanvas's too), and can take WebGL2 away. */
async function watchContexts(p: Page, without = false): Promise<void> {
  await p.addInitScript((none) => {
    const w = window as unknown as DialogWindow
    w.contexts = 0
    for (const proto of [HTMLCanvasElement.prototype, OffscreenCanvas.prototype] as const) {
      // It is applied with the canvas as `this` below.
      // oxlint-disable-next-line typescript/unbound-method
      const original = proto.getContext as (this: unknown, ...args: unknown[]) => unknown
      proto.getContext = function (this: unknown, ...args: unknown[]) {
        if (args[0] === 'webgl2' && none) return null
        const context = original.apply(this, args)
        if (args[0] === 'webgl2' && context !== null) w.contexts++
        return context
      } as typeof proto.getContext
    }
  }, without)
}

/** Evaluates an expression of the dialog `d` in the page. */
const dialog = (p: Page, expression: string): Promise<unknown> =>
  // oxlint-disable-next-line typescript/no-implied-eval, typescript/no-unsafe-call, typescript/no-unsafe-return, typescript/no-unsafe-type-assertion
  p.evaluate((e) => new Function('d', `return ${e}`)(document.querySelector('#d')), expression)
const box = (p: Page, selector: string): Promise<{ x: number; y: number; width: number; height: number }> =>
  p.evaluate((s) => document.querySelector(s)?.getBoundingClientRect().toJSON() as DOMRect, selector)
const active = (p: Page): Promise<string> =>
  p.evaluate(() => {
    const el = document.activeElement
    if (el === null) return ''
    return el.id === '' ? (el.getAttribute('value') ?? el.tagName) : el.id
  })
const show = (p: Page): Promise<void> =>
  p.evaluate(() => {
    ;(window as unknown as DialogWindow).dlg.show()
  })
/** Takes focus off whatever has it: it is then on the page's body. */
const blur = (p: Page): Promise<void> =>
  p.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
  })
const logged = (p: Page): Promise<unknown[]> => p.evaluate(() => (window as unknown as DialogWindow).log)
/** Waits until the dialog's way in has ended (a spring of 0.6 s: longer on a slow software GPU). */
const settled = (p: Page): Promise<unknown> =>
  p.waitForFunction(() => document.getAnimations().length === 0, undefined, { timeout: 20000 })
/**
 * Waits until the glass is drawn at the screen's resolution. Where its copy is slow, as on CI's software GPU, it moves at
 * a lower one until it rests (slow-copy.ts).
 */
const inFull = (p: Page): Promise<unknown> =>
  p.waitForFunction(() => {
    const canvas = document.querySelector<HTMLCanvasElement>('#d canvas[data-glass-canvas]')
    return canvas !== null && Math.abs(canvas.width - canvas.offsetWidth * devicePixelRatio) <= devicePixelRatio
  })

/**
 * How far our picture is from the reference over the whole picture, per channel: the largest difference and the mean.
 * `words` leaves out the title, the description and the answers: the reference was set in the system font of a Mac, and
 * other systems set other glyphs there. What the glass shader draws is every other pixel.
 */
async function difference(p: Page, reference: string, words = false): Promise<{ max: number; mean: number }> {
  const rects = words
    ? await p.evaluate(() =>
        [
          ...document.querySelectorAll(
            '[data-glass-dialog-title], [data-glass-dialog-description], [data-glass-dialog-footer]',
          ),
        ].map((e) => {
          const r = e.getBoundingClientRect()
          return [r.x - 100 - 2, r.y - 140 - 2, r.width + 4, r.height + 4] as const
        }),
      )
    : []
  const shot = await p.screenshot({ clip: { x: 100, y: 140, width: 600, height: 380 } })
  const expected = readFileSync(new URL(`reference/${reference}`, import.meta.url))
  return p.evaluate(
    async ([a, b, masked]) => {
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
      if (ours.width !== theirs.width || ours.height !== theirs.height) return { max: 255, mean: 255 }
      const scale = ours.width / 600
      let max = 0
      let sum = 0
      for (let i = 0; i < ours.data.length; i += 4) {
        const x = (i / 4) % ours.width
        const y = Math.floor(i / 4 / ours.width)
        const hidden = masked.some(
          ([mx, my, mw, mh]) => x >= mx * scale && x < (mx + mw) * scale && y >= my * scale && y < (my + mh) * scale,
        )
        if (hidden) continue
        for (let channel = 0; channel < 3; channel++) {
          const d = Math.abs((ours.data[i + channel] ?? 0) - (theirs.data[i + channel] ?? 0))
          max = Math.max(max, d)
          sum += d
        }
      }
      return { max, mean: sum / ((ours.data.length / 4) * 3) }
    },
    [[...shot], [...expected], rects] as const,
  )
}

test.describe("GlassDialog looks as Liquid Glass UI's does (dpr 1)", () => {
  // Their pane is a GlassCard of the dialog's tint, frost and optics. The words and the buttons are laid out by the
  // CSS in glass.css from the measures of Apple's alert, and set in the same system font as theirs (the page's). Measured:
  // 4 of 255 at most, and only along one row, the seam between the quadrants (the frost samples it half a texel apart);
  // every other pixel is the same or 1 apart. The words and the answers are left out of the pictures that have them:
  // theirs were set in the system font of a Mac, and CI sets other glyphs there.
  for (const [name, page, scheme, most] of [
    ['dialog-empty-light.png', { markup: SPACER }, 'light', 4],
    ['dialog-empty-dark.png', { markup: SPACER, bg: '#1c1c1e' }, 'dark', 4],
    ['dialog-light.png', {}, 'light', 4],
    ['dialog-dark.png', { bg: '#1c1c1e' }, 'dark', 4],
    ['dialog-alert-light.png', { attributes: '', options: { alert: true } }, 'light', 4],
  ] as const) {
    test(name, async ({ page: p, browserName }) => {
      test.skip(browserName !== 'chromium', 'The reference pictures were taken in Chromium.')
      await p.emulateMedia({ colorScheme: scheme })
      await serve(p, { ...page, open: true })
      await p.click('#trigger')
      await p.waitForFunction(() => document.querySelector<HTMLElement>('#d')?.dataset['glassTier'] === 'webgl2')
      await settled(p)
      const { max, mean } = await difference(p, name, !name.includes('empty'))
      console.log(`${name}: mean ${mean.toFixed(4)}, max ${max}`)
      expect(mean).toBeLessThan(0.2)
      expect(max).toBeLessThanOrEqual(most)
    })
  }
})

test.describe("GlassDialog looks as Liquid Glass UI's does (dpr 2)", () => {
  test.use({ deviceScaleFactor: 2 })
  // At two device pixels per CSS px the frost has a pass of its own, and the backdrop canvas has a pixel to a device pixel.
  // Measured 1 of 255 everywhere.
  for (const [name, page, scheme, most] of [
    ['dialog-empty-light@2x.png', { markup: SPACER }, 'light', 2],
    ['dialog-light@2x.png', {}, 'light', 2],
    ['dialog-dark@2x.png', { bg: '#1c1c1e' }, 'dark', 2],
  ] as const) {
    test(name, async ({ page: p, browserName }) => {
      test.skip(browserName !== 'chromium', 'The reference pictures were taken in Chromium.')
      await p.emulateMedia({ colorScheme: scheme })
      await serve(p, { ...page, open: true })
      await p.click('#trigger')
      await p.waitForFunction(() => document.querySelector<HTMLElement>('#d')?.dataset['glassTier'] === 'webgl2')
      await settled(p)
      await inFull(p)
      const { max, mean } = await difference(p, name, !name.includes('empty'))
      console.log(`${name}: mean ${mean.toFixed(4)}, max ${max}`)
      expect(mean).toBeLessThan(0.3)
      expect(max).toBeLessThanOrEqual(most)
    })
  }
})

test.describe('GlassDialog as a native dialog', () => {
  test('is a modal dialog named and described by its title and description', async ({ page: p }) => {
    await serve(p, {})
    await show(p)
    expect(await dialog(p, "d.matches(':modal') && d.open")).toBe(true)
    expect(
      await dialog(p, "d.getAttribute('aria-labelledby') === d.querySelector('[data-glass-dialog-title]').id"),
    ).toBe(true)
    expect(
      await dialog(p, "d.getAttribute('aria-describedby') === d.querySelector('[data-glass-dialog-description]').id"),
    ).toBe(true)
    // Focus starts on what Tab reaches first, as the original's does (its inline demo starts on Not Now).
    expect(await active(p)).toBe('cancel')
  })

  test('closes on Escape and on Command-Period, as a request, and on a press on the dim', async ({ page: p }) => {
    await serve(p, {})
    await show(p)
    await p.keyboard.press('Escape')
    expect(await dialog(p, 'd.open')).toBe(false)
    await show(p)
    await p.keyboard.press('Meta+.')
    expect(await dialog(p, 'd.open')).toBe(false)
    await show(p)
    await p.mouse.click(5, 560)
    expect(await dialog(p, 'd.open')).toBe(false)
    expect((await logged(p)).map((d) => (d as { reason: string }).reason)).toEqual(['escape', 'escape', 'outside'])
  })

  test('does not take Command-Period when closeOnEscape is false', async ({ page: p }) => {
    await serve(p, { options: { closeOnEscape: false } })
    await show(p)
    await p.keyboard.press('Meta+.')
    await p.keyboard.press('Escape')
    expect(await dialog(p, 'd.open')).toBe(true)
    // The key is taken all the same, so that nothing else on the page answers it.
    const taken = p.evaluate(
      () =>
        new Promise<boolean>((resolve) => {
          window.addEventListener('keydown', (event) => {
            if (event.key === '.') resolve(event.defaultPrevented)
          })
        }),
    )
    await blur(p)
    await p.keyboard.press('Meta+.')
    expect(await taken).toBe(true)
    expect(await dialog(p, 'd.open')).toBe(true)
  })

  test('answers Command-Period wherever focus is, as it does Escape: on the page too', async ({ page: p }) => {
    await serve(p, {})
    for (const key of ['Escape', 'Meta+.']) {
      // oxlint-disable-next-line no-await-in-loop
      await show(p)
      // oxlint-disable-next-line no-await-in-loop
      await blur(p)
      // oxlint-disable-next-line no-await-in-loop
      expect(await active(p)).toBe('BODY')
      // oxlint-disable-next-line no-await-in-loop
      await p.keyboard.press(key)
      // oxlint-disable-next-line no-await-in-loop
      expect(await dialog(p, 'd.open'), key).toBe(false)
    }
    expect((await logged(p)).map((d) => (d as { reason: string }).reason)).toEqual(['escape', 'escape'])
  })

  test('of two open dialogs the one on top answers Command-Period, then the other', async ({ page: p }) => {
    await serve(p, {})
    await show(p)
    await p.evaluate(() => {
      const top = document.createElement('dialog')
      top.id = 'top'
      top.textContent = 'Discard the new name?'
      document.body.append(top)
      ;(window as unknown as DialogWindow).lg.createDialog(top).show()
    })
    await blur(p)
    const open = (): Promise<string[]> =>
      p.evaluate(() => [...document.querySelectorAll('dialog')].filter((d) => d.open).map((d) => d.id))
    expect(await open()).toEqual(['d', 'top'])
    await p.keyboard.press('Meta+.')
    expect(await open()).toEqual(['d'])
    await blur(p)
    await p.keyboard.press('Meta+.')
    expect(await open()).toEqual([])
  })

  test('a close part closes it and reports its value; one held for its owner does not', async ({ page: p }) => {
    await serve(p, {
      markup: `${TITLE}<div data-glass-dialog-footer><button data-glass-dialog-close data-glass-dialog-hold value="wait">Wait</button>${BUTTONS}</div>`,
    })
    await show(p)
    await p.click('[value=wait]')
    expect(await dialog(p, 'd.open')).toBe(true)
    await p.click('[value=save]')
    expect(await dialog(p, 'd.open')).toBe(false)
    expect(await dialog(p, 'd.returnValue')).toBe('save')
    expect(await logged(p)).toEqual([{ reason: 'close', returnValue: 'save' }])
  })

  test('is an alert dialog on request: focus on its first answer, and a press outside does not close it', async ({
    page: p,
  }) => {
    await serve(p, { options: { alert: true } })
    await show(p)
    expect(await dialog(p, "d.getAttribute('role')")).toBe('alertdialog')
    expect(await active(p)).toBe('cancel')
    await p.mouse.click(5, 560)
    expect(await dialog(p, 'd.open')).toBe(true)
    await settled(p)
    expect((await box(p, '#d')).width).toBe(320)
    await p.keyboard.press('Escape')
    expect(await dialog(p, 'd.open')).toBe(false)
  })

  test('is kept open by onDismiss, and a form with method="dialog" closes it with the answer', async ({ page: p }) => {
    await serve(p, {
      markup: `${TITLE}<form method="dialog"><button value="yes" id="yes">Yes</button></form>`,
    })
    await show(p)
    await p.click('#yes')
    await expect.poll(() => dialog(p, 'd.open')).toBe(false)
    expect(await dialog(p, 'd.returnValue')).toBe('yes')
    await expect.poll(() => logged(p)).toEqual([{ reason: 'form', returnValue: 'yes' }])
  })

  test('puts the page back as it was when it is destroyed', async ({ page: p }) => {
    await serve(p, {})
    const same = await p.evaluate(() => {
      const w = window as unknown as DialogWindow
      const d = document.querySelector('#d') as HTMLDialogElement
      w.dlg.destroy()
      const before = d.outerHTML
      const made = w.lg.createDialog(d, { inline: true })
      made.show()
      made.close()
      made.destroy()
      return {
        same: d.outerHTML === before,
        after: d.outerHTML,
        dims: document.querySelectorAll('[data-glass-dialog-dim]').length,
      }
    })
    expect(same.dims).toBe(0)
    expect(same.same).toBe(true)
  })
})

test.describe("GlassDialog layout, measured on Apple's alert", () => {
  test('keeps the words 22 px in, the buttons 14, capsules of 48 px 10 apart, and corners of 38', async ({
    page: p,
  }) => {
    await serve(p, {})
    await show(p)
    await settled(p)
    const d = await box(p, '#d')
    const title = await box(p, '[data-glass-dialog-title]')
    const [cancel, save] = [await box(p, '[value=cancel]'), await box(p, '[value=save]')]
    // (A border of 1 px, transparent, is part of the pane.)
    expect(title.x - d.x).toBe(23)
    expect(d.x + d.width - (save.x + save.width)).toBe(15)
    expect(cancel.height).toBe(48)
    expect(save.x - (cancel.x + cancel.width)).toBe(10)
    expect(Math.abs(cancel.width - save.width)).toBeLessThanOrEqual(0.5)
    expect(d.width).toBe(448)
    expect(await dialog(p, 'getComputedStyle(d).borderTopLeftRadius')).toBe('38px')
    expect(await dialog(p, "getComputedStyle(d.querySelector('[data-glass-dialog-close]')).borderTopLeftRadius")).toBe(
      '9999px',
    )
  })

  test('stacks three answers, the main one on top and Cancel at the bottom, and two on request', async ({
    page: p,
  }) => {
    const three = `${TITLE}<div data-glass-dialog-footer><button data-glass-dialog-close value="cancel">Cancel</button><button data-glass-dialog-close value="skip">Skip</button><button data-glass-dialog-close data-variant="solid" value="save">Save</button></div>`
    await serve(p, { markup: three })
    await show(p)
    await settled(p)
    const [cancel, skip, save] = [
      await box(p, '[value=cancel]'),
      await box(p, '[value=skip]'),
      await box(p, '[value=save]'),
    ]
    expect(save.y).toBeLessThan(skip.y)
    expect(skip.y).toBeLessThan(cancel.y)
    expect(cancel.x).toBe(save.x)
    expect(skip.y - (save.y + save.height)).toBe(10)
  })

  test('keeps two answers in a row, and stacks them when asked', async ({ page: p }) => {
    await serve(p, {})
    await show(p)
    await settled(p)
    const row = [await box(p, '[value=cancel]'), await box(p, '[value=save]')]
    expect(row[0]?.y).toBe(row[1]?.y)
    expect(row[0]?.x).toBeLessThan(row[1]?.x ?? 0)
    await p.evaluate(() => {
      const w = window as unknown as DialogWindow
      w.dlg.close()
      const footer = document.querySelector<HTMLElement>('[data-glass-dialog-footer]')
      if (footer !== null) footer.dataset['stack'] = 'true'
      w.dlg.show()
    })
    await settled(p)
    const column = [await box(p, '[value=cancel]'), await box(p, '[value=save]')]
    expect(column[1]?.y).toBeLessThan(column[0]?.y ?? 0)
  })

  test('takes the first answer as the least destructive, and styles the others', async ({ page: p }) => {
    await serve(p, {
      markup: `${TITLE}<div data-glass-dialog-footer><button data-glass-dialog-close value="a">A</button><button data-glass-dialog-close data-variant="destructive" value="b">B</button><button data-glass-dialog-close data-variant="solid" value="c">C</button></div>`,
    })
    await show(p)
    expect(await dialog(p, "getComputedStyle(d.querySelector('[value=c]')).backgroundColor")).toBe('rgb(0, 136, 255)')
    expect(await dialog(p, "getComputedStyle(d.querySelector('[value=b]')).color")).toBe('rgb(255, 56, 60)')
    expect(await dialog(p, "getComputedStyle(d.querySelector('[value=a]')).height")).toBe('48px')
  })
})

test.describe("GlassDialog, the review of Liquid Glass UI's code", () => {
  test('a width of yours wins over the default (their className="w-96" stayed 28rem)', async ({ page: p }) => {
    await serve(p, { head: '<style>.wide { width: 24rem }</style>', attributes: 'class="wide"' })
    await show(p)
    await settled(p)
    expect((await box(p, '#d')).width).toBe(384)
    await p.evaluate(() => {
      const w = window as unknown as DialogWindow
      w.dlg.close()
      document.querySelector<HTMLElement>('#d')?.classList.remove('wide')
      document.querySelector<HTMLElement>('#d')?.style.setProperty('--glass-dialog-width', '300px')
      w.dlg.show()
    })
    await settled(p)
    expect((await box(p, '#d')).width).toBe(300)
  })

  test('the dim is a number: 0 to 1, clamped, and none beside the page', async ({ page: p }) => {
    await serve(p, { options: { dim: 0.5 } })
    await show(p)
    expect(await dialog(p, "getComputedStyle(d, '::backdrop').backgroundColor")).toBe('rgba(0, 0, 0, 0.5)')
    await dialog(p, 'window.dlg.destroy()')
    await p.evaluate(() => {
      const w = window as unknown as DialogWindow
      w.dlg = w.lg.createDialog(document.querySelector<HTMLElement>('#d') as HTMLDialogElement, { dim: 7 })
      w.dlg.show()
    })
    expect(await dialog(p, "getComputedStyle(d, '::backdrop').backgroundColor")).toBe('rgb(0, 0, 0)')
    await dialog(p, 'window.dlg.destroy()')
    await p.evaluate(() => {
      const w = window as unknown as DialogWindow
      w.dlg = w.lg.createDialog(document.querySelector<HTMLElement>('#d') as HTMLDialogElement, { modal: false })
      w.dlg.show()
    })
    expect(await dialog(p, "d.matches(':modal')")).toBe(false)
    expect(await p.evaluate(() => document.querySelectorAll('[data-glass-dialog-dim]').length)).toBe(0)
  })
})

test.describe('GlassDialog, the tiers', () => {
  test('is the css material, with no WebGL context at all, over arbitrary page content (no backdrop)', async ({
    page: p,
  }) => {
    await watchContexts(p)
    await serve(p, { backdrop: false })
    await show(p)
    await settled(p)
    expect(await dialog(p, 'd.dataset.glassTier')).toBe('css')
    expect(await p.evaluate(() => (window as unknown as DialogWindow).contexts)).toBe(0)
    expect(await dialog(p, 'getComputedStyle(d).backgroundColor')).toBe('rgba(255, 255, 255, 0.6)')
    expect(await dialog(p, 'getComputedStyle(d).backdropFilter')).toContain('blur(10.25px)')
    expect(await p.evaluate(() => (window as unknown as DialogWindow).dlg.tier)).toBe('css')
  })

  test('works with WebGL2 off, backdrop or not: the same css material, and every behaviour', async ({ page: p }) => {
    await watchContexts(p, true)
    await serve(p, {})
    await show(p)
    await settled(p)
    expect(await dialog(p, 'd.dataset.glassTier')).toBe('css')
    expect(await dialog(p, 'getComputedStyle(d).backgroundColor')).toBe('rgba(255, 255, 255, 0.6)')
    await p.keyboard.press('Escape')
    expect(await dialog(p, 'd.open')).toBe(false)
  })

  test('is dark glass on a dark scheme: black at 60% and a faint white line, on the css tier', async ({ page: p }) => {
    await p.emulateMedia({ colorScheme: 'dark' })
    await serve(p, { backdrop: false, bg: '#1c1c1e' })
    await show(p)
    expect(await dialog(p, 'getComputedStyle(d).backgroundColor')).toBe('rgba(0, 0, 0, 0.6)')
    expect(await dialog(p, 'getComputedStyle(d).borderTopColor')).toBe('rgba(255, 255, 255, 0.24)')
  })

  test('draws on the one renderer with a backdrop, and takes its canvas off when it has gone', async ({
    page: p,
    browserName,
  }) => {
    test.skip(browserName !== 'chromium', 'The renderer is counted in Chromium.')
    await watchContexts(p)
    await serve(p, {})
    await show(p)
    await p.waitForFunction(() => document.querySelector<HTMLElement>('#d')?.dataset['glassTier'] === 'webgl2')
    expect(await p.evaluate(() => (window as unknown as DialogWindow).contexts)).toBe(1)
    expect(await dialog(p, "d.querySelectorAll('[data-glass-canvas]').length")).toBe(1)
    await p.keyboard.press('Escape')
    // A closed dialog costs nothing: its glass goes with its way out.
    await expect.poll(() => dialog(p, "d.querySelectorAll('[data-glass-canvas]').length")).toBe(0)
    await expect.poll(() => dialog(p, 'getComputedStyle(d).display')).toBe('none')
    expect(await dialog(p, "'glass' in d.dataset")).toBe(false)
  })

  test('comes in and goes out: it is shown through its exit, then not drawn at all', async ({ page: p }) => {
    await serve(p, { backdrop: false })
    await show(p)
    await settled(p)
    expect(await dialog(p, 'getComputedStyle(d).opacity')).toBe('1')
    await p.keyboard.press('Escape')
    expect(await dialog(p, 'd.dataset.state')).toBe('closed')
    await expect.poll(() => dialog(p, 'getComputedStyle(d).display')).toBe('none')
  })
})

test.describe('GlassDialog inline and beside the page', () => {
  const FRAME =
    '<div id="frame" style="position:absolute;left:100px;top:100px;width:600px;height:400px;background:#eee"></div>'
  test('stays inside its frame with a dim of its own, traps focus, and takes the dim off when destroyed', async ({
    page: p,
  }) => {
    await serve(p, { backdrop: false, options: { inline: true } })
    await p.evaluate((frame) => {
      const w = window as unknown as DialogWindow
      document.body.insertAdjacentHTML('afterbegin', frame)
      const d = document.querySelector<HTMLElement>('#d') as HTMLDialogElement
      w.dlg.destroy()
      document.querySelector<HTMLElement>('#frame')?.append(d)
      w.dlg = w.lg.createDialog(d, { inline: true })
      w.dlg.show()
    }, FRAME)
    expect(await dialog(p, "d.matches(':modal')")).toBe(false)
    expect(await dialog(p, "d.getAttribute('aria-modal')")).toBe('true')
    const frame = await box(p, '#frame')
    const d = await box(p, '#d')
    expect(d.x).toBeGreaterThanOrEqual(frame.x)
    expect(d.x + d.width).toBeLessThanOrEqual(frame.x + frame.width)
    const dim = await box(p, '[data-glass-dialog-dim]')
    expect([dim.x, dim.y, dim.width, dim.height]).toEqual([frame.x, frame.y, frame.width, frame.height])
    await p.keyboard.press(tabKey())
    expect(await dialog(p, 'd.contains(document.activeElement)')).toBe(true)
    await p.evaluate(() => {
      ;(window as unknown as DialogWindow).dlg.destroy()
    })
    expect(await p.evaluate(() => document.querySelectorAll('[data-glass-dialog-dim]').length)).toBe(0)
  })

  // Theirs' backdrop takes the pointer: the button that opened the dialog is under it, so it is no longer hovered
  // while the dialog is open (#114: ours stayed swollen and lit under the dim).
  test('the dim of an inline dialog lies over its trigger: the trigger lets go of the pointer', async ({ page: p }) => {
    await serve(p, { backdrop: false })
    await p.evaluate((frame) => {
      const w = window as unknown as DialogWindow
      // (After the scene canvas, so that the frame lies over it.)
      document.body.insertAdjacentHTML('beforeend', frame)
      const host = document.querySelector<HTMLElement>('#frame') as HTMLElement
      const d = document.querySelector<HTMLElement>('#d') as HTMLDialogElement
      w.dlg.destroy()
      host.insertAdjacentHTML(
        'beforeend',
        '<button id="open" style="position:absolute;left:220px;bottom:20px;width:160px;height:48px">Share album</button>',
      )
      host.append(d)
      const open = document.querySelector<HTMLElement>('#open') as HTMLElement
      w.lg.createGlass(open, {
        backdrop: document.querySelector<HTMLCanvasElement>('#scene') as HTMLCanvasElement,
        interactive: true,
      })
      w.dlg = w.lg.createDialog(d, { inline: true, ignore: () => [open] })
      open.addEventListener('click', () => {
        w.dlg.show()
      })
    }, FRAME)
    const swollen = (): Promise<string> =>
      p.evaluate(() => document.querySelector<HTMLElement>('#open')?.style.scale ?? '')
    const open = await box(p, '#open')
    const at = { x: open.x + open.width / 2, y: open.y + open.height / 2 }
    await p.mouse.move(at.x, at.y)
    await expect.poll(swollen).not.toBe('')
    await p.mouse.down()
    await p.mouse.up()
    expect(await dialog(p, 'd.open')).toBe(true)
    expect(await p.evaluate((o) => document.elementFromPoint(o.x, o.y)?.matches('[data-glass-dialog-dim]'), at)).toBe(
      true,
    )
    await p.mouse.move(at.x + 1, at.y)
    await expect.poll(swollen, { timeout: 20000 }).toBe('')
  })

  test('beside the page, a press outside closes it, and it has no dim', async ({ page: p }) => {
    await serve(p, { backdrop: false, options: { modal: false } })
    await show(p)
    expect(await dialog(p, "d.matches(':modal')")).toBe(false)
    await p.mouse.click(5, 580)
    expect(await dialog(p, 'd.open')).toBe(false)
    expect((await logged(p)).length).toBe(1)
  })
})

test('on the css tier the glass shows the page without the dim, as drawn glass does', async ({
  page: p,
  browserName,
}) => {
  await serve(p, { backdrop: false, markup: SPACER, options: { dim: 0.2 } })
  await show(p)
  const filter = await p.evaluate(() => {
    const style = getComputedStyle(document.querySelector('#d')!)
    return style.backdropFilter || style.getPropertyValue('-webkit-backdrop-filter')
  })
  // A fifth of the light is gone: 1 / 0.8 of what is left is all of it.
  expect(filter).toContain('brightness(1.25)')
  // (Headless screenshots in the other engines leave backdrop-filter out: material.spec.ts.)
  if (browserName !== 'chromium') return
  // The middle of the pane, where nothing is written: 60% white over the page.
  const middle = async (dim: number): Promise<number[]> => {
    await serve(p, {
      backdrop: false,
      bg: '#808080',
      markup: SPACER,
      options: { dim },
      head: '<style>#scene{display:none}</style>',
    })
    await show(p)
    await settled(p)
    const { x, y, width, height } = await box(p, '#d')
    const shot = await p.screenshot({ clip: { x: x + width / 2, y: y + height / 2, width: 1, height: 1 } })
    return p.evaluate(
      async (bytes) => {
        const image = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: 'image/png' }))
        const ctx = new OffscreenCanvas(1, 1).getContext('2d')!
        ctx.drawImage(image, 0, 0)
        return Array.from(ctx.getImageData(0, 0, 1, 1).data.slice(0, 3))
      },
      [...shot],
    )
  }
  const [bare, dimmed] = [await middle(0), await middle(0.3)]
  for (const [i, channel] of dimmed.entries()) expect(Math.abs(channel - bare[i]!)).toBeLessThanOrEqual(3)
})
