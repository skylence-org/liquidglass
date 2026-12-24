import { expect, test, type Page } from '@playwright/test'

// A keyboard focus ring on glass that has drawn (webgl2 tier). The webgl2 rule takes the host's own box-shadow away
// (glass.css: the canvas is the look), which once took a focus ring made of a box-shadow with it in the original
// (bilalgursen/liquid-glass#159). Each host here is focused with Tab and must show something that is not there
// when it is not focused, whether that is an outline or a shadow.
const ORIGIN = 'https://liquidglass.test'

const html = `<!doctype html><html style="background:#fff"><head><link rel="stylesheet" href="/glass.css"></head>
<body style="margin:0;background:#fff;font-family:Arial,sans-serif">
<canvas id="scene" width="600" height="200" style="position:absolute;left:0;top:0;width:600px;height:200px"></canvas>
<button id="plain" type="button" data-glass data-glass-button style="position:absolute;left:40px;top:70px">Plain</button>
<button id="action" type="button" style="position:absolute;left:200px;top:70px">Save</button>
<div id="group" data-glass data-glass-button-group role="toolbar" aria-label="Shapes" style="position:absolute;left:400px;top:70px">
<button id="item" type="button" data-glass-item aria-label="Circle"><svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="5" fill="currentColor"/></svg></button>
<span role="separator" data-glass-separator></span>
<button type="button" data-glass-item aria-label="Square"><svg viewBox="0 0 16 16"><rect x="3" y="3" width="10" height="10" fill="currentColor"/></svg></button>
</div>
<script type="module">
  import * as lg from '/core.mjs'
  const ctx = document.getElementById('scene').getContext('2d')
  for (const [x, c] of [[0, '#ff0000'], [200, '#00ff00'], [400, '#0000ff']]) {
    ctx.fillStyle = c
    ctx.fillRect(x, 0, 200, 200)
  }
  window.lg = lg
  const scene = document.getElementById('scene')
  lg.createGlass(document.getElementById('plain'), { backdrop: scene, interactive: true })
  lg.createActionButton(document.getElementById('action'), { backdrop: scene, onAction: () => {} })
  lg.createButtonGroup(document.getElementById('group'), { backdrop: scene })
  document.body.dataset.ready = ''
</script></body></html>`

async function drawn(p: Page, body = html, glass = ['#plain', '#action', '#group']): Promise<void> {
  await p.route(`${ORIGIN}/glass.css`, (route) =>
    route.fulfill({ path: 'packages/core/glass.css', contentType: 'text/css' }),
  )
  await p.route(`${ORIGIN}/core.mjs`, (route) =>
    route.fulfill({ path: 'packages/core/dist/index.mjs', contentType: 'text/javascript' }),
  )
  await p.route(`${ORIGIN}/`, (route) => route.fulfill({ contentType: 'text/html', body }))
  await p.setViewportSize({ width: 600, height: 200 })
  await p.goto(`${ORIGIN}/`)
  await p.waitForSelector('body[data-ready]', { state: 'attached' })
  await p.waitForFunction(
    (hosts) => hosts.every((s) => document.querySelector<HTMLElement>(s)?.dataset['glassTier'] === 'webgl2'),
    glass,
  )
}

/** How many pixels of the box round `selector` differ between the keyboard-focused page and the unfocused one. */
async function ringPixels(p: Page, selector: string): Promise<number> {
  const at = await p.locator(selector).boundingBox()
  if (at === null) throw new Error('no box')
  const clip = { x: Math.max(0, at.x - 8), y: at.y - 8, width: at.width + 16, height: at.height + 16 }
  await p.evaluate(() => {
    ;(document.activeElement as HTMLElement | null)?.blur()
  })
  const plain = await p.screenshot({ clip })
  // A key press first, so that focus counts as the keyboard's (:focus-visible), then focus on the host in question.
  await p.keyboard.press('Shift')
  await p.locator(selector).focus()
  const focused = await p.screenshot({ clip })
  return p.evaluate(
    async (pair) => {
      const [x, y] = await Promise.all(
        pair.map(async (data) => {
          const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob())
          const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
          const ctx = canvas.getContext('2d') as OffscreenCanvasRenderingContext2D
          ctx.drawImage(bitmap, 0, 0)
          return ctx.getImageData(0, 0, bitmap.width, bitmap.height).data
        }),
      )
      let n = 0
      for (let i = 0; i < (x?.length ?? 0); i += 4) {
        if (Math.abs((x?.[i] ?? 0) - (y?.[i] ?? 0)) + Math.abs((x?.[i + 1] ?? 0) - (y?.[i + 1] ?? 0)) > 60) n += 1
      }
      return n
    },
    [plain.toString('base64'), focused.toString('base64')],
  )
}

const all = `<!doctype html><html><head><link rel="stylesheet" href="/glass.css"></head>
<body style="margin:20px;background:#fff;font-family:Arial,sans-serif">
<canvas id="scene" width="8" height="8"></canvas>
<button id="button" type="button" data-glass data-glass-button>Button</button>
<button id="action" type="button">Action</button>
<div id="group" data-glass data-glass-button-group role="toolbar" aria-label="Shapes"><button id="item" type="button" data-glass-item>Item</button></div>
<div id="slide" aria-label="Slide" style="width:300px"></div>
<span id="switch" data-glass-switch><input type="checkbox"></span>
<span id="checkbox" data-glass-checkbox><input type="checkbox"></span>
<span id="slider" data-glass-slider style="width:200px"><input type="range"></span>
<div id="input" data-glass-input><input id="field" aria-label="Email" value="a"><button id="clear" type="button" data-glass-clear aria-label="Clear">x</button></div>
<select id="select" aria-label="Role"><option>One</option></select>
<div id="tabs" data-glass-tabs aria-label="Range"><button id="tab" type="button" role="tab" data-value="day">Day</button><button type="button" role="tab" data-value="week">Week</button></div>
${['pills', 'tiles']
  .map(
    (
      variant,
    ) => `<div id="${variant}" data-glass-accordion data-glass-variant="${variant}"><div data-glass-accordion-item data-value="a"><div data-glass-accordion-clip>
<h3 data-glass-accordion-heading><button id="${variant}-trigger" type="button" data-glass-accordion-trigger>Label</button></h3><div data-glass-accordion-panel><div>Content</div></div></div></div></div>`,
  )
  .join('')}
<div id="reel" aria-label="When"></div>
<div data-glass-search><button id="pick" type="button" data-glass-pick>Layer</button><button id="chosen" type="button" data-glass-chosen>Layer</button><button id="drop" type="button" data-glass-drop>Layer</button></div>
<dialog id="dialog"><h2 data-glass-dialog-title>Rename</h2><button id="dialog-close" data-glass-dialog-close>Cancel</button><button id="dialog-button" type="button" data-glass data-glass-button>Save</button></dialog>
<div id="popover"><button id="popover-close" data-glass-popover-close>Later</button><button id="popover-button" type="button" data-glass data-glass-button>Save</button></div>
<script type="module">
  import * as lg from '/core.mjs'
  const at = (id) => document.getElementById(id)
  const backdrop = at('scene')
  window.lg = lg
  lg.createGlass(at('button'), { backdrop, interactive: true })
  lg.createActionButton(at('action'), { backdrop, onAction: () => {} })
  lg.createButtonGroup(at('group'), { backdrop })
  lg.createSlideToConfirm(at('slide'), { label: 'Slide', onConfirm: () => {}, hint: false, shimmer: false })
  lg.createSwitch(at('switch'))
  lg.createCheckbox(at('checkbox'))
  lg.createSlider(at('slider'))
  lg.createInput(at('input'), { backdrop })
  lg.createSelect(at('select'), { backdrop })
  lg.createTabs(at('tabs'), {})
  lg.createAccordion(at('pills'), { backdrop })
  lg.createAccordion(at('tiles'), { backdrop })
  lg.createDateReel(at('reel'), { mode: 'time' })
  window.dialog = lg.createDialog(at('dialog'), { backdrop })
  window.popover = lg.createPopover(at('popover'), { trigger: at('button'), backdrop })
  window.toaster = lg.createToaster({ backdrop })
  document.body.dataset.ready = ''
</script></body></html>`

/** What shows the keyboard's focus on `selector`: the outline of it, or of the control it is the input of. */
const ring = (p: Page, selector: string): Promise<{ style: string; width: number; visible: boolean }> =>
  p.evaluate((s) => {
    const element = document.querySelector<HTMLElement>(s)
    if (element === null) throw new Error(`no ${s}`)
    element.focus({ focusVisible: true })
    const own = getComputedStyle(element).outlineStyle === 'solid'
    const of = own ? element : (element.parentElement ?? element)
    const { outlineStyle, outlineWidth } = getComputedStyle(of)
    return {
      style: outlineStyle,
      width: Number(outlineWidth.replace('px', '')),
      visible: document.activeElement === element && element.matches(':focus-visible'),
    }
  }, selector)

// Their 3.4.27 and 3.4.31: focus is an outline wherever glass is worn. (Forced colours draw no box-shadow.)
test.describe('focus is an outline on every control', () => {
  for (const forced of [false, true]) {
    test(forced ? 'in forced colours' : 'as drawn', async ({ page: p }) => {
      if (forced) await p.emulateMedia({ forcedColors: 'active' })
      await drawn(p, all, [])
      test.skip(
        forced && !(await p.evaluate(() => matchMedia('(forced-colors: active)').matches)),
        'No forced colours here.',
      )
      const page = [
        '#button',
        '#action',
        // (These two have a box-shadow ring where there is one: a group's item wears no glass of its own, as theirs, and
        // the picture the slide's glass thumb reads has no outlines.)
        ...(forced ? ['#item', '#slide input'] : []),
        '#switch input',
        '#checkbox input',
        '#slider input',
        '#field',
        '#clear',
        '[data-glass-select-trigger]',
        '#tab',
        '#pills-trigger',
        '#tiles-trigger',
        '#reel input',
        '#pick',
        '#chosen',
        '#drop',
      ]
      const want = { style: 'solid', width: 2, visible: true }
      const seen: Record<string, unknown> = {}
      // One element has the focus at a time.
      // oxlint-disable-next-line no-await-in-loop
      for (const selector of page) seen[selector] = await ring(p, selector)
      await p.evaluate(() => {
        ;(window as unknown as { popover: { show(): void } }).popover.show()
      })
      const inside = ['#popover-close', '#popover-button', '[data-glass-toast-action]', '[data-glass-toast-close]']
      const modal = ['#dialog-close', '#dialog-button']
      await p.evaluate(() => {
        const { toaster } = window as unknown as { toaster: { toast(options: object): unknown } }
        toaster.toast({ title: 'Sent', duration: 0, action: { label: 'Undo', onAction: () => {} } })
      })
      // oxlint-disable-next-line no-await-in-loop
      for (const selector of inside) seen[selector] = await ring(p, selector)
      await p.evaluate(() => {
        const w = window as unknown as {
          dialog: { show(): void }
          popover: { close(): void }
        }
        w.popover.close()
        w.dialog.show()
      })
      // oxlint-disable-next-line no-await-in-loop
      for (const selector of modal) seen[selector] = await ring(p, selector)
      expect(seen).toEqual(Object.fromEntries([...page, ...inside, ...modal].map((selector) => [selector, want])))
    })
  }
})

test.describe('focus ring on drawn glass', () => {
  test('a plain glass button shows one', async ({ page: p }) => {
    await drawn(p)
    expect(await ringPixels(p, '#plain')).toBeGreaterThan(40)
  })

  test('an action button shows one', async ({ page: p }) => {
    await drawn(p)
    expect(await ringPixels(p, '#action')).toBeGreaterThan(40)
  })

  test('an item of a button group shows one', async ({ page: p }) => {
    await drawn(p)
    expect(await ringPixels(p, '#item')).toBeGreaterThan(40)
  })
})
