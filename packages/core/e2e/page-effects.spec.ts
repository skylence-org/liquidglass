import { expect, test, type Page } from '@playwright/test'

import { frames, pixel } from './backdrop-page.ts'
import { stateOf } from './gl-state.ts'
import { mountEffects, type EffectsWindow } from './page-effects.ts'

// The page effects export (leanPage, gatherPage): the page leans in towards a point, end to end.
// The test page (page-effects.ts) is black left of x = 500 and white right of it; a lean of span
// 200 around (400, 300) reads the page further out near the point, so that the white of the edge
// comes in over the black beside it.

const POINT = { x: 400, y: 300 }
const OPTIONS = { span: 200 }

type Lean = NonNullable<EffectsWindow['lean']>

type GatherWindow = EffectsWindow & { gathers: number[] }

/** The uGather of every frame the lean pass draws, in order: what the page's lean is, as the shader is given it. */
const recordGathers = async (page: Page): Promise<void> => {
  await page.addInitScript(() => {
    const w = window as unknown as GatherWindow
    w.gathers = []
    const names = new WeakMap<object, string>()
    const proto = WebGL2RenderingContext.prototype
    // It is applied with the context as `this` below.
    // oxlint-disable-next-line typescript/unbound-method
    const find = proto.getUniformLocation
    proto.getUniformLocation = function (this: WebGL2RenderingContext, program, name) {
      const at = find.call(this, program, name)
      if (at !== null) names.set(at, name)
      return at
    }
    let last = 0
    // oxlint-disable-next-line typescript/unbound-method
    const set = proto.uniform1f
    proto.uniform1f = function (this: WebGL2RenderingContext, at, x) {
      if (at !== null && names.get(at) === 'uGather') last = x
      set.call(this, at, x)
    }
    // oxlint-disable-next-line typescript/unbound-method
    const draw = proto.drawArrays
    proto.drawArrays = function (this: WebGL2RenderingContext, ...args: Parameters<typeof draw>) {
      w.gathers.push(last)
      draw.apply(this, args)
    }
  })
}

const gathers = (page: Page): Promise<number[]> => page.evaluate(() => [...(window as unknown as GatherWindow).gathers])

/** How many channels of two PNGs differ by more than `limit`. */
const channelsOver = (page: Page, a: Buffer, b: Buffer, limit: number): Promise<number> =>
  page.evaluate(
    async ([x, y, over]) => {
      // Runs in the page: it cannot be taken out of it.
      // oxlint-disable-next-line unicorn/consistent-function-scoping
      const pixels = async (base64: string): Promise<Uint8ClampedArray> => {
        const bitmap = await createImageBitmap(new Blob([Uint8Array.from(atob(base64), (c) => c.codePointAt(0) ?? 0)]))
        const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d')
        if (context === null) throw new Error('no 2d context')
        context.drawImage(bitmap, 0, 0)
        return context.getImageData(0, 0, bitmap.width, bitmap.height).data
      }
      const [p, q] = [await pixels(x ?? ''), await pixels(y ?? '')]
      let n = 0
      for (let i = 0; i < p.length; i++) if (Math.abs((p[i] ?? 0) - (q[i] ?? 0)) > (over ?? 0)) n++
      return n
    },
    [a.toString('base64'), b.toString('base64'), limit] as const,
  )

/** Starts a lean, resolves once its picture is in and the page has drawn it. */
async function start(page: Page, lean?: number): Promise<boolean> {
  const ready = await page.evaluate(
    async ([point, options, to]) => {
      const w = window as unknown as EffectsWindow
      const made = w.fx.leanPage(point, options)
      if (made === null) return null
      w.lean = made
      const ok = await made.ready
      if (to !== null) made.lean(to)
      return ok
    },
    [POINT, OPTIONS, lean ?? null] as const,
  )
  await frames(page, 4)
  return ready === true
}

const fields = (page: Page): Promise<number> => page.locator('canvas[data-page-lean]').count()

const darkness = async (page: Page, x: number, y: number): Promise<number> =>
  Math.max(...(await pixel(page, x, y)).slice(0, 3))

for (const [snapshot, scale] of [
  [false, 1],
  [false, 2],
  [true, 1],
] as const) {
  test.describe(`with ${snapshot ? 'dom-snapshot' : 'the default picture'} at device scale ${scale}`, () => {
    test.use({ deviceScaleFactor: scale })

    test('the page leans in towards the point, only inside its field, and is itself again at the end', async ({
      page,
    }) => {
      await mountEffects(page, snapshot)
      expect(await darkness(page, 495, 300)).toBeLessThan(40)
      expect(await start(page, 2)).toBe(true)
      // The white past the edge is drawn in over the black beside it.
      expect(await darkness(page, 495, 300)).toBeGreaterThan(200)
      // Outside the field (230 px from the point), the page.
      expect(await darkness(page, 100, 100)).toBeLessThan(40)
      expect(await darkness(page, 700, 100)).toBeGreaterThan(215)
      await page.evaluate(() => {
        ;(window as unknown as EffectsWindow).lean?.end()
      })
      expect(await fields(page)).toBe(0)
      // The picture of the page is given back with it.
      expect(await page.locator('canvas[data-page-picture]').count()).toBe(0)
      expect(await darkness(page, 495, 300)).toBeLessThan(40)
    })
  })
}

test('the lean draws with the one renderer: no second context, and the glass is as it was', async ({ page }) => {
  await mountEffects(page)
  await page.evaluate(() => {
    const w = window as unknown as EffectsWindow
    const element = document.querySelector<HTMLElement>('#glass')
    const source = document.querySelector<HTMLCanvasElement>('#scene')
    if (element === null || source === null) throw new Error('missing element')
    w.glass = w.lg.createGlass(element, { backdrop: source })
  })
  await frames(page)
  await page.waitForSelector('#glass[data-glass-tier="webgl2"]')
  const clip = { x: 640, y: 440, width: 120, height: 120 }
  await frames(page, 6)
  const before = await page.screenshot({ clip })
  const stateBefore = await stateOf(page)
  const contexts = await page.evaluate(() => (window as unknown as EffectsWindow).contexts)
  expect(contexts).toBe(1)
  expect(await start(page, 2)).toBe(true)
  expect(await page.evaluate(() => (window as unknown as EffectsWindow).contexts)).toBe(contexts)
  // The glass, drawn on the renderer the lean borrows between its frames, is the same.
  const after = await page.screenshot({ clip })
  expect(after.equals(before)).toBe(true)
  // A lean's pass leaves every bit of the renderer's state as it found it. The glass at rest is not drawn
  // while the lean runs, so its pixels cannot say: the state is read back, between frames, before and during.
  await frames(page, 4)
  // The glass rests when it has not been drawn for a second (pictures.ts, Kept), and gives its pictures back: a unit
  // that held one is then unbound, which the glass's next draw binds again. So a unit holds what it did, or nothing.
  const during = await stateOf(page)
  const { units: unitsBefore, ...restBefore } = stateBefore
  const { units: unitsDuring, ...restDuring } = during
  expect(restDuring).toEqual(restBefore)
  const held = (unitsBefore as unknown[]).map((unit, at) => ((unitsDuring as unknown[])[at] === null ? null : unit))
  expect(unitsDuring).toEqual(held)
  await page.evaluate(() => {
    ;(window as unknown as EffectsWindow).lean?.end()
  })
  await frames(page)
  expect((await page.screenshot({ clip })).equals(before)).toBe(true)
})

test('what the lean made on the GPU is given back at its end', async ({ page }) => {
  await mountEffects(page)
  // Every texture made from here on, less every one deleted.
  await page.evaluate(() => {
    const w = window as unknown as EffectsWindow & { live: number }
    w.live = 0
    // A context exists once something asks for the renderer: the lean does.
    w.fx.canGather()
    const gl = w.gl
    if (gl === undefined) throw new Error('no context')
    const make = gl.createTexture.bind(gl)
    const drop = gl.deleteTexture.bind(gl)
    gl.createTexture = () => {
      w.live++
      return make()
    }
    gl.deleteTexture = (texture) => {
      if (texture !== null) w.live--
      drop(texture)
    }
  })
  expect(await start(page, 1)).toBe(true)
  expect(await page.evaluate(() => (window as unknown as { live: number }).live)).toBeGreaterThan(0)
  await page.evaluate(() => {
    ;(window as unknown as EffectsWindow).lean?.end()
  })
  expect(await page.evaluate(() => (window as unknown as { live: number }).live)).toBe(0)
})

test('lifecycle: a second lean takes over, an end is final, a scroll ends it, still keeps it', async ({ page }) => {
  await mountEffects(page)
  expect(await page.evaluate(() => (window as unknown as EffectsWindow).fx.canGather())).toBe(true)
  expect(await start(page, 1)).toBe(true)
  expect(await fields(page)).toBe(1)
  // A second lean takes the field from the first.
  const second = await page.evaluate(
    async ([point, options]) => {
      const w = window as unknown as EffectsWindow
      const first = w.lean as Lean
      const made = w.fx.leanPage(point, options)
      if (made === null) return null
      w.lean = made
      return [
        await made.ready,
        document.querySelectorAll('canvas[data-page-lean]').length,
        first.canvas.isConnected,
      ] as const
    },
    [POINT, OPTIONS] as const,
  )
  expect(second).toEqual([true, 1, false])
  // Ended before its picture is in: ready says so, nothing is put on the page.
  const early = await page.evaluate(
    async ([point, options]) => {
      const w = window as unknown as EffectsWindow
      w.lean?.end()
      const made = w.fx.leanPage(point, options)
      if (made === null) return null
      made.end()
      made.end()
      return [await made.ready, document.querySelectorAll('canvas[data-page-lean]').length] as const
    },
    [POINT, OPTIONS] as const,
  )
  expect(early).toEqual([false, 0])
  // A scroll ends it, as the picture is of the page where it was.
  expect(await start(page, 1)).toBe(true)
  await page.evaluate(() => window.dispatchEvent(new Event('scroll')))
  expect(await fields(page)).toBe(0)
  // After `still`, a scroll does not.
  expect(await start(page, 1)).toBe(true)
  await page.evaluate(() => {
    ;(window as unknown as EffectsWindow).lean?.still()
    window.dispatchEvent(new Event('scroll'))
  })
  expect(await fields(page)).toBe(1)
  await page.evaluate(() => {
    ;(window as unknown as EffectsWindow).lean?.end()
  })
  expect(await fields(page)).toBe(0)
})

test('a gather leans the page, lets it go and takes its field away by itself', async ({ page }) => {
  await mountEffects(page)
  const ended = await page.evaluate((point) => {
    const w = window as unknown as EffectsWindow
    return w.fx.gatherPage(point, { span: 200 }) !== null
  }, POINT)
  expect(ended).toBe(true)
  await page.waitForSelector('canvas[data-page-lean]', { state: 'attached' })
  // About 1.5 s of motion after its picture is in.
  await page.waitForSelector('canvas[data-page-lean]', { state: 'detached', timeout: 8000 })
  expect(await darkness(page, 495, 300)).toBeLessThan(40)
})

test('reduced motion: the page does not move', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await mountEffects(page)
  const clip = { x: 440, y: 240, width: 120, height: 120 }
  const before = await page.screenshot({ clip })
  expect(await start(page, 2)).toBe(true)
  // Only the ring of haze shows: the black beside the edge stays black, the edge is where it was...
  expect(await darkness(page, 495, 300)).toBeLessThan(60)
  expect(await darkness(page, 505, 300)).toBeGreaterThan(190)
  // ...and the haze is drawn: the page around the edge is not what it was.
  expect((await page.screenshot({ clip })).equals(before)).toBe(false)
})

test('without WebGL2 there is nothing to lean and nothing is started', async ({ page }) => {
  await page.addInitScript(() => {
    // It is applied with the canvas as `this` below.
    // oxlint-disable-next-line typescript/unbound-method
    const original = HTMLCanvasElement.prototype.getContext as (this: HTMLCanvasElement, ...args: unknown[]) => unknown
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...args: unknown[]) {
      return args[0] === 'webgl2' ? null : original.apply(this, args)
    } as typeof HTMLCanvasElement.prototype.getContext
    Reflect.deleteProperty(window, 'OffscreenCanvas')
  })
  await mountEffects(page)
  const result = await page.evaluate((point) => {
    const w = window as unknown as EffectsWindow
    return [w.fx.canGather(), w.fx.leanPage(point), w.fx.gatherPage(point)]
  }, POINT)
  expect(result).toEqual([false, null, null])
  expect(await fields(page)).toBe(0)
})

test('the entries show the API and nothing else', async ({ page }) => {
  await mountEffects(page)
  const [core, effects] = await page.evaluate(() => {
    const w = window as unknown as EffectsWindow
    return [Object.keys(w.lg).toSorted(), Object.keys(w.fx).toSorted()]
  })
  // What the page effects draw with is not an export of core: the names of the API (and what the bindings
  // need of a control's model) and no other.
  expect(core).toEqual([
    'MENU_SELECT',
    'RemoteAnswers',
    'SEARCH',
    'SEARCH_DROPLETS',
    'SEARCH_HEIGHT',
    'SEARCH_OPTICS',
    'SEARCH_QUICK',
    'badgeAttributes',
    'badgeHidden',
    'badgeText',
    'completionOf',
    'countText',
    'createAccordion',
    'createActionButton',
    'createBadge',
    'createButtonGroup',
    'createCheckbox',
    'createCounter',
    'createDateReel',
    'createDialog',
    'createDropdownMenu',
    'createGlass',
    'createInput',
    'createInputError',
    'createMenu',
    'createOverlay',
    'createPopover',
    'createSelect',
    'createSlideToConfirm',
    'createSlider',
    'createSwitch',
    'createTabs',
    'createToaster',
    'detectGlassTier',
    'displacementAt',
    'dropletsFit',
    'fold',
    'glassTempo',
    'insideDistance',
    'listenSelect',
    'markTempo',
    'neighbourOf',
    'onGlassTempo',
    'redrawBackdrop',
    'rowsOf',
    'setGlassTempo',
    'settle',
    'tempoOf',
    'variantOf',
  ])
  expect(effects).toEqual([
    'GATHER',
    'SWEEP',
    'SWEEP_CSS',
    'THEME_PALETTE',
    'THEME_TURN',
    'canGather',
    'canSweep',
    'endSweep',
    'gatherPage',
    'leanPage',
    'sweepFrom',
    'sweepPage',
    'turnTheme',
  ])
})

test('lit glass is drawn as it was while a lean runs', async ({ page }) => {
  await mountEffects(page)
  await page.evaluate(() => {
    const w = window as unknown as EffectsWindow
    const element = document.querySelector<HTMLElement>('#glass')
    const source = document.querySelector<HTMLCanvasElement>('#scene')
    if (element === null || source === null) throw new Error('missing element')
    w.glass = w.lg.createGlass(element, { backdrop: source, interactive: true })
  })
  await frames(page, 6)
  const clip = { x: 640, y: 440, width: 120, height: 120 }
  const unlit = await page.screenshot({ clip })
  // The mouse lights the glass: it is drawn on the frames of the lean, between its passes. The light
  // eases in and out, and Firefox now and then fires a pointerleave on the page by itself, which
  // takes the light out until the next move. So the glass is read once two screenshots 250 ms apart
  // are alike, and the mouse moves again when what it read is dark.
  const lit = async (): Promise<Buffer> => {
    let shot = unlit
    for (let attempt = 0; attempt < 4; attempt++) {
      // oxlint-disable-next-line no-await-in-loop
      await page.mouse.move(600, 420)
      // real-time: the light eases in on the browser's clock
      // oxlint-disable-next-line no-await-in-loop
      await page.waitForTimeout(300)
      // oxlint-disable-next-line no-await-in-loop
      await page.mouse.move(610, 430)
      // oxlint-disable-next-line no-await-in-loop
      let last = await page.screenshot({ clip })
      for (let i = 0; i < 20; i++) {
        // real-time: read once two shots 250 ms apart agree
        // oxlint-disable-next-line no-await-in-loop
        await page.waitForTimeout(250)
        // oxlint-disable-next-line no-await-in-loop
        shot = await page.screenshot({ clip })
        if (shot.equals(last)) break
        last = shot
      }
      // oxlint-disable-next-line no-await-in-loop
      if ((await channelsOver(page, unlit, shot, 0)) > 1000) break
    }
    return shot
  }
  const before = await lit()
  // The light is on the glass at all: without it the two readings below are alike by default.
  expect(await channelsOver(page, unlit, before, 0)).toBeGreaterThan(1000)
  await page.mouse.move(300, 100)
  // real-time: the light eases out on the browser's clock
  await page.waitForTimeout(300)
  expect(await start(page, 2)).toBe(true)
  const after = await lit()
  expect(await channelsOver(page, before, after, 4)).toBe(0)
})

test('a lean taken over by another leaves no frame of the page between, and keeps how far in the page is', async ({
  page,
}) => {
  await mountEffects(page)
  expect(await start(page, 1)).toBe(true)
  // Two gathers one after the other, before the first has a picture: the first lean stays on the page
  // until a field takes its place, every frame, and the page stays leaned in.
  const [drawn, swaps] = await page.evaluate(
    ([point, options]) =>
      new Promise<[boolean[], boolean[]]>((resolve) => {
        const w = window as unknown as EffectsWindow
        const first = w.lean?.canvas
        // Drawn: something on it that is not clear. Runs in the page: it cannot be taken out of it.
        // oxlint-disable-next-line unicorn/consistent-function-scoping
        const isDrawn = (field: HTMLCanvasElement): boolean =>
          field
            .getContext('2d')
            ?.getImageData(0, 0, field.width, field.height)
            .data.some((value, index) => index % 4 === 3 && value > 0) === true
        // A field that goes on the page is drawn when it does, before any frame can show it.
        const appended: boolean[] = []
        const observer = new MutationObserver((records) => {
          for (const record of records)
            for (const node of record.addedNodes)
              if (node instanceof HTMLCanvasElement && Object.hasOwn(node.dataset, 'pageLean'))
                appended.push(isDrawn(node))
        })
        observer.observe(document.body, { childList: true })
        w.fx.gatherPage(point, options)
        w.fx.gatherPage(point, options)
        const seen: boolean[] = []
        const step = (): void => {
          seen.push(
            [...document.querySelectorAll<HTMLCanvasElement>('canvas[data-page-lean]')].some((field) => isDrawn(field)),
          )
          if (first?.isConnected === false || seen.length >= 24) {
            observer.disconnect()
            resolve([seen, appended])
          } else requestAnimationFrame(step)
        }
        requestAnimationFrame(step)
      }),
    [POINT, OPTIONS] as const,
  )
  expect(drawn.length).toBeGreaterThan(0)
  expect(drawn.every(Boolean)).toBe(true)
  expect(swaps).toEqual([true])
  // The new field is on the page: it begins where the first was (in), not flat.
  await page.waitForFunction(() => document.querySelectorAll('canvas[data-page-lean]').length === 1)
  expect(await darkness(page, 495, 300)).toBeGreaterThan(200)
  expect(await fields(page)).toBe(1)
})

test('the page leaves out what data-glass-skip names, and keeps what it is told to keep', async ({ page }) => {
  await mountEffects(page)
  await page.evaluate(() => {
    // Runs in the page: it cannot be taken out of it.
    // oxlint-disable-next-line unicorn/consistent-function-scoping
    const box = (id: string, left: number, top: number, extra: string): void => {
      const element = document.createElement('div')
      element.id = id
      element.style.cssText = `position:absolute;left:${left}px;top:${top}px;width:80px;height:60px;background:#f00${extra}`
      if (id === 'skipped') element.dataset['glassSkip'] = ''
      document.body.append(element)
    }
    box('skipped', 520, 180, '')
    box('pictured', 520, 360, '')
    box('kept', 470, 270, ';background:transparent')
  })
  const ok = await page.evaluate(
    async ([point]) => {
      const w = window as unknown as EffectsWindow
      const keep = document.querySelector('#kept')
      if (keep === null) throw new Error('missing element')
      const made = w.fx.leanPage(point, { span: 200, keep })
      if (made === null) return false
      w.lean = made
      const ready = await made.ready
      made.lean(2)
      return ready
    },
    [POINT] as const,
  )
  expect(ok).toBe(true)
  await frames(page, 4)
  // Red in the picture (a box that moves a little, still under the point of reading): red. Left out of it: the page's white.
  const red = async (x: number, y: number): Promise<number> => {
    const [r = 0, g = 0] = await pixel(page, x, y)
    return r - g
  }
  expect(await red(560, 390)).toBeGreaterThan(100)
  expect(await red(560, 210)).toBeLessThan(30)
  // What is kept is as it is, live, with the page leaning in around it: under the empty box over the edge, the
  // page itself shows, black beside the edge (the white past it would come in 10 px otherwise); above it the page leans.
  expect(await darkness(page, 495, 300)).toBeLessThan(40)
  expect(await darkness(page, 495, 250)).toBeGreaterThan(150)
})

test('a ripple is drawn', async ({ page }) => {
  await mountEffects(page)
  const clip = { x: 440, y: 240, width: 120, height: 120 }
  const before = await page.screenshot({ clip })
  expect(await start(page, 0)).toBe(true)
  // Nothing leans: the page is as it was.
  expect((await page.screenshot({ clip })).equals(before)).toBe(true)
  // The crest, 100 px out of the point, where the edge is.
  await page.evaluate(() => {
    ;(window as unknown as EffectsWindow).lean?.ripple(100 / 230, 1)
  })
  await frames(page, 4)
  expect((await page.screenshot({ clip })).equals(before)).toBe(false)
})

test('the picture is taken again while something in the field moves, and not otherwise', async ({ page }) => {
  await mountEffects(page)
  await page.evaluate(() => {
    const w = window as unknown as EffectsWindow & { pictures: number }
    w.pictures = 0
    w.fx.canGather()
    const gl = w.gl
    if (gl === undefined) throw new Error('no context')
    const upload = gl.texImage2D.bind(gl) as (...args: unknown[]) => void
    ;(gl as unknown as { texImage2D: (...args: unknown[]) => void }).texImage2D = (...args) => {
      const last = args.at(-1)
      // The picture comes as the canvas, or as its bytes where the engine reads a canvas back slowly (WebKit).
      if (last instanceof HTMLCanvasElement || last instanceof ImageData) w.pictures++
      upload(...args)
    }
    const mover = document.createElement('div')
    mover.id = 'mover'
    mover.style.cssText = 'position:absolute;left:300px;top:100px;width:40px;height:40px;background:#0a0;display:none'
    mover.animate([{ translate: '0 0' }, { translate: '40px 0' }], { duration: 1000, iterations: Infinity })
    document.body.append(mover)
  })
  const pictures = (): Promise<number> => page.evaluate(() => (window as unknown as { pictures: number }).pictures)
  // Still page: the one picture of the start, and no more.
  expect(await start(page, 1)).toBe(true)
  // Nothing moves, so no second picture: thirty-six frames (about 600 ms on a fast machine), not a window in ms.
  await frames(page, 36)
  expect(await pictures()).toBe(1)
  // Something running in the field: a picture every 120 ms or so.
  await page.evaluate(() => {
    const mover = document.querySelector<HTMLElement>('#mover')
    if (mover !== null) mover.style.display = 'block'
  })
  // Counted in frames, so a slow machine is allowed to take longer over each, and a slow pace is still caught.
  await frames(page, 60)
  expect(await pictures()).toBeGreaterThan(3)
})

test('a lean taken over in its release goes on from where the page is when its field goes on', async ({ page }) => {
  await recordGathers(page)
  await mountEffects(page, true)
  // A page whose picture takes a few frames, so that the lean before keeps moving while it is taken: each
  // line of text in the top half costs 0.1 ms once `slow` is set (the bottom half then waits for the next frame).
  await page.evaluate(() => {
    const w = window as unknown as EffectsWindow & { slow: boolean }
    w.slow = false
    // It is applied with the context as `this` below.
    // oxlint-disable-next-line typescript/unbound-method
    const text = CanvasRenderingContext2D.prototype.fillText
    CanvasRenderingContext2D.prototype.fillText = function (this: CanvasRenderingContext2D, ...args) {
      if (w.slow) for (const began = performance.now(); performance.now() - began < 0.1;);
      text.apply(this, args)
    }
    const heavy = document.createElement('div')
    heavy.style.cssText =
      'position:absolute;left:0;top:10px;width:800px;height:40px;overflow:hidden;font:8px sans-serif'
    for (let i = 0; i < 600; i++) heavy.append(Object.assign(document.createElement('div'), { textContent: 'x' + i }))
    document.body.append(heavy)
    w.fx.gatherPage({ x: 400, y: 300 }, { span: 200 })
  })
  // The lean has let go for a while: the page is going back. The next is asked for in the frame that sees it,
  // so that no round trip to the test lets the page go back further first.
  const found = await page.waitForFunction(() => {
    const w = window as unknown as GatherWindow & { slow: boolean }
    const series = w.gathers
    if (series.length <= 5 || (series.at(-1) ?? 1) >= 0.7 || (series.at(-1) ?? 1) >= (series.at(-2) ?? 0)) return null
    w.slow = true
    w.fx.gatherPage({ x: 400, y: 300 }, { span: 200 })
    return series.length
  })
  const at = Number(await found.jsonValue())
  // The new lean has begun (a frame no lower than the one before, from the call on) and has drawn a few frames.
  await expect
    .poll(
      async () => {
        const drawn = await gathers(page)
        return drawn.length > at + 3 && drawn.some((value, index) => index >= at && value >= (drawn[index - 1] ?? 0))
      },
      { timeout: 15_000 },
    )
    .toBe(true)
  const series = await gathers(page)
  // The old lean kept drawing while the picture was taken, and the new one begins where the page was at the
  // swap. The swap is the first frame from the call on that is no lower than the one before (the release
  // goes down, the new lean goes up). The step there is looked at, not the largest step of the series (a
  // frame of the release is as big): it is under 0.03. And the page has not dropped on the way there: a lean
  // that began flat would rise in small steps too, from nothing.
  expect(series.length).toBeGreaterThan(at + 3)
  const swap = series.findIndex((value, index) => index >= at && value >= (series[index - 1] ?? 0))
  expect((series[swap] ?? 1) - (series[swap - 1] ?? 0)).toBeLessThan(0.03)
  // (Measured, 10 runs under load: 0.83 of where the page was when it was asked for; flat would be 0.)
  expect(series[swap] ?? 0).toBeGreaterThan((series[at - 1] ?? 1) / 2)
})

test('a lean taken over after the lean before has ended begins flat', async ({ page }) => {
  await recordGathers(page)
  await mountEffects(page)
  const at = await page.evaluate(async () => {
    const w = window as unknown as GatherWindow
    const stop = w.fx.gatherPage({ x: 400, y: 300 }, { span: 200 })
    // The first has come up (the lean it draws is well off flat), whatever the pace of the machine.
    await new Promise<void>((resolve) => {
      const look = (): void => {
        if (w.gathers.some((gather) => gather > 0.3)) resolve()
        else requestAnimationFrame(look)
      }
      look()
    })
    // The second asks for its picture, the first ends before it is in.
    w.fx.gatherPage({ x: 400, y: 300 }, { span: 200 })
    stop?.()
    return w.gathers.length
  })
  await expect.poll(async () => (await gathers(page)).length, { timeout: 15_000 }).toBeGreaterThan(at)
  const series = await gathers(page)
  expect(series[at] ?? 1).toBeLessThan(0.1)
})

test('three leans in a row: the middle one is ended at once, one field is on the page throughout, nothing is left', async ({
  page,
}) => {
  await mountEffects(page)
  expect(await start(page, 1)).toBe(true)
  const result = await page.evaluate(
    ([point, options]) =>
      new Promise<[boolean[], number[], boolean]>((resolve) => {
        const w = window as unknown as EffectsWindow
        const first = w.lean
        const second = w.fx.leanPage(point, options)
        const third = w.fx.leanPage(point, options)
        if (first === null || first === undefined || second === null || third === null) throw new Error('no lean')
        w.lean = third
        const counts: number[] = []
        const step = (): void => {
          counts.push(document.querySelectorAll('canvas[data-page-lean]').length)
          if (!first.canvas.isConnected || counts.length > 60) {
            void Promise.all([second.ready, third.ready]).then((ready) => {
              resolve([ready, counts, second.canvas.isConnected])
            })
          } else requestAnimationFrame(step)
        }
        requestAnimationFrame(step)
      }),
    [POINT, OPTIONS] as const,
  )
  const [ready, counts, secondOnPage] = result
  expect(ready).toEqual([false, true])
  expect(secondOnPage).toBe(false)
  expect(counts.length).toBeGreaterThan(0)
  expect(counts.every((count) => count === 1)).toBe(true)
  await page.evaluate(() => {
    ;(window as unknown as EffectsWindow).lean?.end()
  })
  expect(await fields(page)).toBe(0)
  expect(await page.locator('canvas[data-page-picture]').count()).toBe(0)
})

for (const snapshot of [false, true]) {
  test(`a lean whose picture fails leaves the lean before running and endable (${snapshot ? 'dom-snapshot' : 'default'})`, async ({
    page,
  }) => {
    await mountEffects(page, snapshot)
    const result = await page.evaluate(
      async ([point, options]) => {
        const w = window as unknown as EffectsWindow
        const old = w.fx.leanPage(point, options)
        if (old === null) throw new Error('no lean')
        w.lean = old
        await old.ready
        old.lean(2)
        // The old one runs on for six frames (about 100 ms on a fast machine) before the new one asks for its picture.
        await new Promise<void>((resolve) => {
          let left = 6
          const step = (): void => {
            if (--left <= 0) resolve()
            else requestAnimationFrame(step)
          }
          requestAnimationFrame(step)
        })
        // The picture of the new one throws: its skip test is asked of every element it takes.
        const next = w.fx.leanPage(point, {
          ...options,
          skip: () => {
            throw new Error('boom')
          },
        })
        if (next === null) throw new Error('no lean')
        const ready = await next.ready.catch(() => 'rejected')
        return [ready, old.canvas.isConnected, next.canvas.isConnected] as const
      },
      [POINT, OPTIONS] as const,
    )
    // It is not on the page, and the one before is: still drawn, still its own to end.
    expect(result[0]).not.toBe(true)
    expect(result.slice(1)).toEqual([true, false])
    await frames(page, 3)
    expect(await darkness(page, 495, 300)).toBeGreaterThan(200)
    await page.evaluate(() => {
      ;(window as unknown as EffectsWindow).lean?.end()
    })
    expect(await fields(page)).toBe(0)
    expect(await page.locator('canvas[data-page-picture]').count()).toBe(0)
  })
}

test('a lean ended before its picture is in leaves the lean before as it was', async ({ page }) => {
  await mountEffects(page)
  const result = await page.evaluate(
    async ([point, options]) => {
      const w = window as unknown as EffectsWindow
      const old = w.fx.leanPage(point, options)
      if (old === null) throw new Error('no lean')
      w.lean = old
      await old.ready
      old.lean(2)
      const next = w.fx.leanPage(point, options)
      if (next === null) throw new Error('no lean')
      next.end()
      return [await next.ready, old.canvas.isConnected] as const
    },
    [POINT, OPTIONS] as const,
  )
  expect(result).toEqual([false, true])
  await frames(page, 3)
  expect(await darkness(page, 495, 300)).toBeGreaterThan(200)
})

test('a toast gathers the page as it arrives, waits for it, and the GPU is given back when the lean ends or the toast goes', async ({
  page,
}) => {
  await mountEffects(page)
  await page.evaluate(() => {
    const w = window as unknown as EffectsWindow & { live: number }
    w.live = 0
    // A context exists once something asks for the renderer: the lean does.
    w.fx.canGather()
    const gl = w.gl
    if (gl === undefined) throw new Error('no context')
    const make = gl.createTexture.bind(gl)
    const drop = gl.deleteTexture.bind(gl)
    gl.createTexture = () => {
      w.live++
      return make()
    }
    gl.deleteTexture = (texture) => {
      if (texture !== null) w.live--
      drop(texture)
    }
  })
  // The toaster loads the page effects by itself (a module of their own).
  await page.evaluate(() => {
    const w = window as unknown as EffectsWindow & { toaster: ReturnType<EffectsWindow['lg']['createToaster']> }
    w.toaster = w.lg.createToaster({ side: 'top', align: 'end' })
  })
  // (The module is the page's own already, the same URL: what the toaster does when it arrives is a few microtasks, and
  // the frames wait for those.)
  await frames(page, 3)
  const toastShown = (): Promise<boolean> =>
    page.evaluate(() => {
      const w = window as unknown as { toaster: { show: (title: string) => string } }
      w.toaster.show('Arrives')
      // (The one before is on its way out for a moment: the newest is the last.)
      return [...document.querySelectorAll<HTMLElement>('[data-glass-toast]')].at(-1)?.dataset['entering'] !== undefined
    })
  const live = (): Promise<number> => page.evaluate(() => (window as unknown as { live: number }).live)
  // It waits for the page: not up yet as it is shown.
  expect(await toastShown()).toBe(true)
  await page.waitForSelector('canvas[data-page-lean]', { state: 'attached' })
  await page.waitForSelector('[data-glass-toast]:not([data-entering])')
  expect(await live()).toBeGreaterThan(0)
  // The lean lets go by itself, and gives back what it made.
  await page.waitForSelector('canvas[data-page-lean]', { state: 'detached', timeout: 8000 })
  expect(await live()).toBe(0)
  // A toast that goes while the page leans for it ends the lean at once.
  await page.evaluate(() => {
    ;(window as unknown as { toaster: { dismiss: () => void } }).toaster.dismiss()
  })
  expect(await toastShown()).toBe(true)
  await page.waitForSelector('canvas[data-page-lean]', { state: 'attached' })
  await page.evaluate(() => {
    ;(window as unknown as { toaster: { dismiss: () => void } }).toaster.dismiss()
  })
  expect(await fields(page)).toBe(0)
  expect(await live()).toBe(0)
  // Still one WebGL2 context: the lean draws with the glass's renderer.
  expect(await page.evaluate(() => (window as unknown as EffectsWindow).contexts)).toBe(1)
})
