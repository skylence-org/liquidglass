import { expect, test, type Page } from '@playwright/test'

import { skipDraws } from './skip-draws.ts'

// What a component leaves on a page beside its picture: the line height its content inherits, the room its canvas takes,
// the theme it follows without glass, the elements and attributes it writes. (What each looks like is in its own spec.)
const ORIGIN = 'https://liquidglass.test'

type Lg = typeof import('../src/index.ts')
type W = Window & { lg: Lg; writes: number; canvases: HTMLCanvasElement[]; textures: number }

/** Serves `body` with glass.css and the core as `window.lg`. `html`: attributes of the `<html>`. */
async function serve(p: Page, body: string, html = ''): Promise<void> {
  await p.route(`${ORIGIN}/glass.css`, (route) =>
    route.fulfill({ path: 'packages/core/glass.css', contentType: 'text/css' }),
  )
  await p.route(`${ORIGIN}/core.mjs`, (route) =>
    route.fulfill({ path: 'packages/core/dist/index.mjs', contentType: 'text/javascript' }),
  )
  await p.route(`${ORIGIN}/dom-snapshot-*.mjs`, (route) =>
    route.fulfill({
      path: `packages/core/dist/${new URL(route.request().url()).pathname.slice(1)}`,
      contentType: 'text/javascript',
    }),
  )
  await p.route(`${ORIGIN}/`, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><html ${html}><head><link rel="stylesheet" href="/glass.css"></head><body style="margin:0;background:#fff;font-family:Arial,sans-serif">${body}
<script type="module">
  import * as lg from '/core.mjs'
  window.lg = lg
  document.body.dataset.ready = ''
</script></body></html>`,
    }),
  )
  await p.goto(`${ORIGIN}/`)
  await p.waitForSelector('body[data-ready]', { state: 'attached' })
}

/** The `property` of each of these elements, as computed. */
const styles = (p: Page, property: string, selectors: string[]): Promise<string[]> =>
  p.evaluate(
    ([name, all]) => all.map((s) => getComputedStyle(document.querySelector(s) as Element).getPropertyValue(name)),
    [property, selectors] as const,
  )

test('text of another size in a button or a group has a line height of its own size (#115)', async ({ page: p }) => {
  const sizes = ['sm', 'md', 'lg']
  await serve(
    p,
    sizes
      .map(
        (
          size,
        ) => `<button id="b-${size}" data-glass data-glass-button data-glass-size="${size}">A <span style="font-size:20px">B</span></button>
<div data-glass data-glass-button-group data-glass-size="${size}"><button id="i-${size}" data-glass-item>A <span style="font-size:20px">B</span></button></div>`,
      )
      .join(''),
  )
  // Their classes: text-sm (1.25 / 0.875), and text-[13px] and text-[15px] on the page's 1.5.
  const heights = async (suffix: string): Promise<string[]> => {
    const all = ['b', 'i'].flatMap((kind) => sizes.map((size) => `#${kind}-${size}${suffix}`))
    return (await styles(p, 'line-height', all)).map((v) => Number(v.replace('px', '')).toFixed(1))
  }
  expect(await heights('')).toEqual(['19.5', '20.0', '22.5', '19.5', '20.0', '22.5'])
  expect(await heights(' span')).toEqual(['30.0', '28.6', '30.0', '30.0', '28.6', '30.0'])
})

test.describe('the css tier takes the theme its glass takes: the nearest data-theme, else the class of the page (#59 R2)', () => {
  const CONTROLS = `<span id="switch"><input type="checkbox"></span><span id="slider"><input type="range"></span><span id="checkbox"><input type="checkbox"></span>`
  const LIGHT = ['#c6c5c9', '#c6c5c9', 'rgb(0 0 0 / 0.055)']
  const DARK = ['#34353b', '#34353b', 'rgb(255 255 255 / 0.06)']
  for (const [name, html, body, want] of [
    ['light in dark', 'data-theme="dark"', `<div data-theme="light">${CONTROLS}</div>`, LIGHT],
    ['dark in light', 'data-theme="light"', `<div data-theme="dark">${CONTROLS}</div>`, DARK],
    ['dark by the class of the page', 'class="dark"', CONTROLS, DARK],
    ['a data-theme over the class of the page', 'class="dark"', `<div data-theme="light">${CONTROLS}</div>`, LIGHT],
    ['a theme of another name is light', 'class="dark"', `<div data-theme="sepia">${CONTROLS}</div>`, LIGHT],
  ] as const) {
    test(name, async ({ page: p }) => {
      await serve(p, body, html)
      const seen = await p.evaluate(() => {
        const { lg } = window as unknown as W
        const [toggle, range, box] = ['#switch', '#slider', '#checkbox'].map(
          (s) => document.querySelector(s) as HTMLElement,
        )
        if (toggle === undefined || range === undefined || box === undefined) throw new Error('setup')
        lg.createSwitch(toggle, { tier: 'css' })
        lg.createSlider(range, { tier: 'css' })
        lg.createCheckbox(box, { tier: 'css' })
        return [
          getComputedStyle(toggle).getPropertyValue('--glass-switch-track'),
          getComputedStyle(range).getPropertyValue('--glass-slider-track'),
          getComputedStyle(box).getPropertyValue('--glass-checkbox-well'),
        ].map((v) => v.trim())
      })
      expect(seen).toEqual(want)
    })
  }
})

test('a select on the svg tier makes no filter for a button that draws none (#115)', async ({ page: p }) => {
  await serve(p, '<select id="s" aria-label="Role"><option>One</option><option>Two</option></select>')
  const filters = await p.evaluate(() => {
    const { lg } = window as unknown as W
    lg.createSelect(document.querySelector('#s') as HTMLSelectElement)
    return document.querySelectorAll('filter').length
  })
  expect(filters).toBe(0)
})

/** Makes the slide and waits until its glass has drawn. */
const makeSlide = async (p: Page, mirror = false): Promise<void> => {
  await p.evaluate((on) => {
    const w = window as unknown as W & { slide: unknown }
    w.slide = w.lg.createSlideToConfirm(document.querySelector('#s') as HTMLElement, {
      hint: false,
      shimmer: false,
      mirror: on,
      onConfirm: () => {},
    })
  }, mirror)
  // (The first slide of a run has its shader compiled, which takes CI's software GL over 5 s.)
  await expect(p.locator('#s')).toHaveAttribute('data-glass-tier', 'webgl2', { timeout: 15_000 })
}
/** Picks the thumb up and drags it by `dx` px. */
const drag = async (p: Page, dx: number): Promise<void> => {
  const thumb = await p.locator('[data-glass-slide="thumb"]').boundingBox()
  if (thumb === null) throw new Error('no thumb')
  const [x, y] = [thumb.x + thumb.width / 2, thumb.y + thumb.height / 2]
  await p.mouse.move(x, y)
  await p.mouse.down()
  await p.mouse.move(x + dx, y, { steps: 4 })
  await expect
    .poll(async () => (await p.locator('[data-glass-slide="thumb"]').boundingBox())?.x)
    .toBeCloseTo(thumb.x + dx, 0)
}
const widths = (p: Page, selector: string): Promise<number[]> =>
  p.evaluate((s) => {
    const box = document.querySelector(s) as HTMLElement
    return [box.scrollWidth, box.clientWidth]
  }, selector)

test.describe('a slide to confirm (#115)', () => {
  const SLIDE = '<div id="s">Slide to send $240</div>'
  for (const [name, html, body, scroller] of [
    ['a scroll box', '', `<div id="box" style="width:300px;overflow:auto">${SLIDE}</div>`, '#box'],
    [
      'a scroll box, right to left',
      '',
      `<div id="box" dir="rtl" style="margin-left:200px;width:300px;overflow:auto">${SLIDE}</div>`,
      '#box',
    ],
    ['a page, right to left', 'dir="rtl"', SLIDE, 'html'],
    ['a page', '', SLIDE, 'html'],
  ] as const) {
    test(`does not widen ${name}, at rest or dragged`, async ({ page: p }) => {
      await serve(p, body, html)
      await makeSlide(p)
      const [scroll, client] = await widths(p, scroller)
      expect(scroll).toBe(client)
      await drag(p, 200)
      const [wide, room] = await widths(p, scroller)
      expect(wide).toBe(room)
    })
  }

  test('writes its tier only when it changes', async ({ page: p }) => {
    await serve(p, SLIDE)
    await makeSlide(p)
    await p.evaluate(() => {
      const w = window as unknown as W
      w.writes = 0
      new MutationObserver((records) => {
        w.writes += records.length
      }).observe(document.querySelector('#s') as Element, { attributes: true, attributeFilter: ['data-glass-tier'] })
    })
    await drag(p, 60)
    expect(await p.evaluate(() => (window as unknown as W).writes)).toBe(0)
  })

  test('lets go of the picture its rim mirrored once `mirror` is off', async ({ page: p }) => {
    await p.addInitScript(() => {
      const w = window as unknown as W
      w.canvases = []
      w.textures = 0
      const native: unknown = Reflect.get(Document.prototype, 'createElement')
      if (typeof native !== 'function') return
      Object.defineProperty(Document.prototype, 'createElement', {
        configurable: true,
        writable: true,
        value: function (this: Document, ...args: unknown[]): unknown {
          const made: unknown = Reflect.apply(native, this, args)
          if (made instanceof HTMLCanvasElement) w.canvases.push(made)
          return made
        },
      })
      const P = WebGL2RenderingContext.prototype
      // Both kept to be called with the context as `this` below.
      // oxlint-disable-next-line typescript/unbound-method
      const { createTexture, deleteTexture } = P
      P.createTexture = function (this: WebGL2RenderingContext) {
        w.textures++
        return createTexture.call(this)
      }
      P.deleteTexture = function (this: WebGL2RenderingContext, texture) {
        if (texture !== null) w.textures--
        deleteTexture.call(this, texture)
      }
    })
    await serve(p, `<div style="padding:60px;width:320px">${SLIDE}</div>`)
    await makeSlide(p)
    const state = (): Promise<{ held: number; textures: number }> =>
      p.evaluate(() => {
        const w = window as unknown as W
        // The picture of the page around the track is the one canvas that is never in the page and reaches past the track's own.
        return {
          held: w.canvases.filter((c) => !c.isConnected && c.width > 0 && c.width !== 300).length,
          textures: w.textures,
        }
      })
    const mirror = (on: boolean): Promise<void> =>
      p.evaluate((to) => {
        ;(window as unknown as { slide: { set(next: { mirror: boolean }): void } }).slide.set({ mirror: to })
      }, on)
    const rest = await state()
    await mirror(true)
    await drag(p, 60)
    const mirrored = await state()
    expect(mirrored.held).toBeGreaterThan(rest.held)
    expect(mirrored.textures).toBeGreaterThan(rest.textures)
    await mirror(false)
    await expect.poll(state).toEqual(rest)
  })
})

test('a neighbour of a tile that opens at once has the corners it is given (reduced motion, #115)', async ({
  page: p,
}) => {
  await p.emulateMedia({ reducedMotion: 'reduce' })
  await serve(
    p,
    `<canvas id="scene" width="240" height="240" style="position:absolute;left:0;top:0"></canvas>
<div id="acc" style="width:160px;margin:40px">${['a', 'b']
      .map(
        (
          v,
        ) => `<div id="${v}" data-glass-accordion-item data-value="${v}"><h3 data-glass-accordion-heading><button type="button" data-glass-accordion-trigger>${v}</button></h3>
<div data-glass-accordion-panel><div data-glass-accordion-content><p>Answer</p></div></div></div>`,
      )
      .join('')}</div>`,
  )
  await p.evaluate(() => {
    const scene = document.querySelector('#scene') as HTMLCanvasElement
    const ctx = scene.getContext('2d')
    for (let i = 0; i < 12; i++) ctx?.fillRect(i * 20, 0, 10, 240)
    ;(window as unknown as W).lg.createAccordion(document.querySelector('#acc') as HTMLElement, {
      variant: 'tiles',
      backdrop: scene,
    })
  })
  await expect(p.locator('#a')).toHaveAttribute('data-glass-tier', 'webgl2', { timeout: 15_000 })
  /** How opaque the glass of the tile above is in its bottom left corner (2 px in, both ways). */
  const corner = (): Promise<number> =>
    p.evaluate(() => {
      const host = (document.querySelector('#a') as HTMLElement).getBoundingClientRect()
      const canvas = document.querySelector('#a canvas') as HTMLCanvasElement
      const box = canvas.getBoundingClientRect()
      const at = canvas.width / box.width
      const x = Math.floor((host.left + 2 - box.left) * at)
      const y = Math.floor((host.bottom - 2 - box.top) * at)
      return canvas.getContext('2d')?.getImageData(x, y, 1, 1).data[3] ?? -1
    })
  // (WebKit draws glass on the CPU in CI: a read of the page may wait seconds for it.)
  await expect.poll(corner, { timeout: 15_000 }).toBeGreaterThan(250)
  await p.click('#b [data-glass-accordion-trigger]')
  expect((await styles(p, 'border-bottom-left-radius', ['#a']))[0]).toBe('18px')
  await expect.poll(corner, { timeout: 15_000 }).toBeLessThan(200)
})

const tabList = (style: string, attributes = ''): string =>
  `<div id="tabs" ${attributes} style="display:flex;${style}">${['Day', 'Week'].map((l) => `<button role="tab" data-value="${l}">${l}</button>`).join('')}</div>`
const makeTabs = (p: Page): Promise<void> =>
  p.evaluate(() => {
    ;(window as unknown as W).lg.createTabs(document.querySelector('#tabs') as HTMLElement, { tier: 'css' })
  })
const orientation = (p: Page): Promise<string | null> => p.locator('#tabs').getAttribute('aria-orientation')

test.describe('tabs with no word of their orientation take it from how they lie, as the original does (#116)', () => {
  test('a column is vertical: the keys, the attribute and the touch', async ({ page: p }) => {
    await serve(p, tabList('flex-direction:column'))
    await makeTabs(p)
    expect(await orientation(p)).toBe('vertical')
    expect(await styles(p, 'touch-action', ['#tabs'])).toEqual(['pan-x'])
    await p.focus('[data-value="Day"]')
    await p.keyboard.press('ArrowDown')
    await expect(p.locator('[data-value="Week"]')).toHaveAttribute('aria-selected', 'true')
  })

  test('it turns with its layout', async ({ page: p }) => {
    await serve(p, tabList('flex-direction:row'))
    await makeTabs(p)
    expect(await orientation(p)).toBe('horizontal')
    for (const [direction, want] of [
      ['column', 'vertical'],
      ['row', 'horizontal'],
    ] as const) {
      // One after the other.
      // oxlint-disable-next-line no-await-in-loop
      await p.evaluate((d) => {
        ;(document.querySelector('#tabs') as HTMLElement).style.flexDirection = d
      }, direction)
      // oxlint-disable-next-line no-await-in-loop
      await expect(p.locator('#tabs')).toHaveAttribute('aria-orientation', want)
    }
  })

  test('one that says it is horizontal stays so in a column', async ({ page: p }) => {
    await serve(p, tabList('flex-direction:column', 'aria-orientation="horizontal"'))
    await makeTabs(p)
    expect(await orientation(p)).toBe('horizontal')
  })
})

test('the droplet is looked for once, not on every frame it moves (#115)', async ({ page: p }) => {
  await skipDraws(p)
  await serve(
    p,
    `<canvas id="scene" width="400" height="200" style="position:absolute;left:0;top:0"></canvas><button id="b" style="position:absolute;left:80px;top:80px">Save</button>`,
  )
  const asked = await p.evaluate(async () => {
    const { lg } = window as unknown as W
    const b = document.querySelector('#b') as HTMLButtonElement
    const scene = document.querySelector('#scene') as HTMLCanvasElement
    scene.getContext('2d')?.fillRect(0, 0, 400, 200)
    let times = 0
    let frames = 0
    const query: unknown = Reflect.get(b, 'querySelector')
    if (typeof query !== 'function') throw new TypeError('no querySelector')
    Object.defineProperty(b, 'querySelector', {
      configurable: true,
      value: (selector: string): unknown => {
        if (selector.includes('data-glass-drop]')) times++
        return Reflect.apply(query, b, [selector])
      },
    })
    lg.createActionButton(b, { backdrop: scene, onAction: () => {} })
    await new Promise<void>((done) => {
      const frame = (): void => {
        if (b.dataset['glassTier'] === 'webgl2') frames++
        if (frames === 20) done()
        else requestAnimationFrame(frame)
      }
      frame()
    })
    return times
  })
  expect(asked).toBeLessThan(8)
})
