import { expect, test, type Page, type TestInfo } from '@playwright/test'

import { glass, hold, mount, run, type TestWindow } from './interactive-page.ts'
import { skipDraws } from './skip-draws.ts'

// The work the webgl2 tier does per frame, counted rather than timed: twelve interactive glasses
// over one backdrop, at rest and while one of them is hovered and pressed. Every call that costs
// (a draw, a uniform set, an upload, a mipmap, a framebuffer bind, a hand-off to a glass's canvas)
// is counted on the frame it happens on, and the table is printed for the record.

type Tally = Record<string, number>
type WorkWindow = Window & {
  work: {
    frames: Tally[]
    now: Tally | null
    /** What was counted outside a frame of the page: the sweep that lets a resting glass go (pictures.ts). */
    outside: Tally
    /** How many times each glass's canvas was emptied (width set to 0), by the glass's id. */
    emptied: Record<string, number>
    /** The last size set on the renderer's surface. */
    surface: [number, number]
    /** The mouse as the page heard it (`heard`). */
    mouse: string[]
  }
}

/** Wraps the methods that cost and counts their calls per frame of the page. */
function count(): void {
  const w = window as unknown as WorkWindow
  w.work = { frames: [], now: null, outside: {}, emptied: {}, surface: [0, 0], mouse: [] }
  // Before the glass package hears it, in the same dispatch: what is in this list, the package has heard too.
  for (const type of ['pointermove', 'pointerdown', 'pointerup'] as const)
    window.addEventListener(
      type,
      () => {
        w.work.mouse.push(type)
      },
      { capture: true },
    )
  // The test's mouse never leaves the page. On CI headed Firefox has a real pointer too, over the middle of its window,
  // and now and then says that one has left: the cursor light goes out and the glass it lit is not drawn (#160).
  window.addEventListener(
    'pointerleave',
    (event) => {
      if (event.relatedTarget !== null) return
      w.work.mouse.push('a pointer left the page')
      event.stopImmediatePropagation()
    },
    { capture: true },
  )
  const add = (what: string): void => {
    const tally = w.work.now ?? w.work.outside
    tally[what] = (tally[what] ?? 0) + 1
  }
  // Wrapped once the page has loaded: Playwright's clock puts its own in place before that.
  let moved: string[] = []
  // The canvases drawn into on this frame.
  const drawn = new Set<unknown>()
  window.addEventListener('DOMContentLoaded', () => {
    // Kept to be called with `window` as `this` below.
    // oxlint-disable-next-line typescript/unbound-method
    const frame = window.requestAnimationFrame
    window.requestAnimationFrame = (callback) =>
      frame.call(window, (now) => {
        w.work.now = {}
        w.work.frames.push(w.work.now)
        drawn.clear()
        callback(now)
        // Whether some glass moved on this frame (its CSS scale changed), and whether a glass that
        // moved was not drawn on it: its canvas would show it where it was a frame late.
        const glasses = [...document.querySelectorAll<HTMLElement>('[data-glass]')]
        const scales = glasses.map((e) => e.style.scale)
        if (scales.join() !== moved.join()) add('moving')
        for (const [i, element] of glasses.entries()) {
          const late = scales[i] !== moved[i] && !drawn.has(element.querySelector('canvas[data-glass-canvas]'))
          if (late) add('late hand-offs')
        }
        moved = scales
        w.work.now = null
      })
  })
  // Inside `count`: the page is given this function's source alone.
  // oxlint-disable-next-line unicorn/consistent-function-scoping
  const wrap = (
    proto: object | undefined,
    name: string,
    after: (self: unknown, args: unknown[], result: unknown) => void,
  ): void => {
    const original: unknown = proto === undefined ? undefined : Reflect.get(proto, name)
    if (proto === undefined || typeof original !== 'function') return
    Object.defineProperty(proto, name, {
      configurable: true,
      writable: true,
      value: function (this: unknown, ...args: unknown[]): unknown {
        const result: unknown = Reflect.apply(original, this, args)
        after(this, args, result)
        return result
      },
    })
  }
  const P = WebGL2RenderingContext.prototype
  // Each program is told apart: the pictures of the backdrop (shaders.ts BLIT) by their shader, the
  // controls' lens (switch-shader.ts) by its uniform block, else the glass.
  const kinds = new WeakMap<WebGLProgram, string>()
  const names = new WeakMap<WebGLUniformLocation, string>()
  let current: WebGLProgram | null = null
  let scale = 0
  wrap(P, 'getUniformLocation', (_, args, result) => {
    if (result instanceof WebGLUniformLocation) names.set(result, String(args[1]))
  })
  wrap(P, 'useProgram', (_, args) => {
    current = args[0] instanceof WebGLProgram ? args[0] : null
  })
  const uniform = (_: unknown, args: unknown[]): void => {
    add('uniform calls')
    const at = args[0]
    if (at instanceof WebGLUniformLocation && names.get(at) === 'scale') scale = Number(args[1])
  }
  for (const name of Object.getOwnPropertyNames(P).filter((n) => /^uniform(Matrix)?[1-4]/u.test(n)))
    wrap(P, name, uniform)
  wrap(P, 'drawArrays', (self) => {
    add('drawArrays')
    const gl = self as WebGL2RenderingContext
    if (current === null) return
    let kind = kinds.get(current)
    if (kind === undefined) {
      const sources = (gl.getAttachedShaders(current) ?? []).map((s) => gl.getShaderSource(s) ?? '')
      // (The controls' program lets go of its shaders once linked: it is told by its uniform block.)
      kind = sources.some((s) => s.includes('regionSize'))
        ? 'picture'
        : gl.getUniformBlockIndex(current, 'Lens') === gl.INVALID_INDEX
          ? 'glass'
          : 'control'
      kinds.set(current, kind)
    }
    // The picture of the surroundings is drawn at half a pixel per CSS px (look.ts AROUND_SCALE).
    if (kind === 'control') add('control passes')
    else add(kind === 'glass' ? 'glass passes' : scale === 0.5 ? 'around pictures' : 'back pictures')
  })
  const counted = (what: string) => (): void => {
    add(what)
  }
  for (const name of ['texImage2D', 'generateMipmap', 'bindFramebuffer', 'deleteTexture']) wrap(P, name, counted(name))
  wrap(CanvasRenderingContext2D.prototype, 'drawImage', (self) => {
    add('drawImage')
    drawn.add((self as CanvasRenderingContext2D).canvas)
  })
  wrap(globalThis.OffscreenCanvas?.prototype, 'transferToImageBitmap', counted('transferToImageBitmap'))
  wrap(globalThis.ImageBitmapRenderingContext?.prototype, 'transferFromImageBitmap', counted('transferFromImageBitmap'))
  // A canvas given a new size is given a new drawing buffer: counted once, whether its width, its
  // height or both change (the width first, as the renderer and the browser set them). The
  // renderer's surface (an OffscreenCanvas, or a canvas not in the page) is counted apart.
  let widened: unknown = null
  const sized = (canvas: unknown, side: string, changed: boolean, value: unknown): void => {
    const surface = !(canvas instanceof HTMLCanvasElement) || !canvas.isConnected
    if (surface) w.work.surface[side === 'width' ? 0 : 1] = Number(value)
    else if (side === 'width' && value === 0) {
      const id = canvas.parentElement?.id ?? ''
      w.work.emptied[id] = (w.work.emptied[id] ?? 0) + 1
    }
    if (changed && !(side === 'height' && widened === canvas)) add(surface ? 'surface resizes' : 'canvas resizes')
    widened = side === 'width' && changed ? canvas : null
  }
  for (const proto of [HTMLCanvasElement.prototype, globalThis.OffscreenCanvas?.prototype]) {
    for (const side of ['width', 'height']) {
      const property = proto === undefined ? undefined : Object.getOwnPropertyDescriptor(proto, side)
      // Kept to be called with the canvas as `this` below.
      // oxlint-disable-next-line typescript/unbound-method
      const { get, set } = property ?? {}
      if (proto === undefined || get === undefined || set === undefined) continue
      Object.defineProperty(proto, side, {
        configurable: true,
        get,
        set(this: unknown, value: unknown) {
          sized(this, side, Reflect.apply(get, this, []) !== value, value)
          Reflect.apply(set, this, [value])
        },
      })
    }
  }
}

/** The most glass passes a frame of a press on one field may take: each of the fourteen glasses once at most. */
const MAX_FIELD_PASSES = 14

const COUNTED = [
  'drawArrays',
  'glass passes',
  'back pictures',
  'around pictures',
  'control passes',
  'uniform calls',
  'texImage2D',
  'generateMipmap',
  'bindFramebuffer',
  'drawImage',
  'transferToImageBitmap',
  'transferFromImageBitmap',
  'late hand-offs',
  'canvas resizes',
  'surface resizes',
]

/** The frames counted since the last call, and nothing kept. */
const take = (page: Page): Promise<Tally[]> =>
  page.evaluate(() => {
    const w = window as unknown as WorkWindow
    const frames = w.work.frames
    w.work.frames = []
    return frames
  })

const sum = (frames: Tally[], what: string): number => frames.reduce((n, f) => n + (f[what] ?? 0), 0)

/**
 * Waits, in real time, until the page has delivered what its observers were waiting to say. A control draws its first
 * frame when its IntersectionObserver says it is on screen, and that is told on the browser's own rendering, not on the
 * page's clock: on a slow machine it comes after the clock has run on past the settling time, and the one draw lands in
 * the frames counted as rest. A probe made now is told after every observer made before it, in the same step.
 */
const observed = (page: Page): Promise<void> =>
  page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const probe = new IntersectionObserver(() => {
          probe.disconnect()
          resolve()
        })
        probe.observe(document.body)
      }),
  )

/**
 * Steps frames until half a second of them is asked for by no glass: at rest, however long this machine took over the
 * observers' notices and the first draws. (Times out if the glass never rests.)
 */
const atRest = async (page: Page): Promise<void> => {
  await expect
    .poll(
      async () => {
        await observed(page)
        await take(page)
        await run(page, 500)
        return (await take(page)).length
      },
      { timeout: 30_000 },
    )
    .toBe(0)
}

/**
 * Does something with the mouse, and waits until the page has heard of it: the page's clock runs on and the frames are
 * counted only then.
 */
async function heard(page: Page, what: string, act: () => Promise<void>): Promise<void> {
  const list = (): Promise<string[]> => page.evaluate(() => (window as unknown as WorkWindow).work.mouse)
  await page.evaluate(() => {
    ;(window as unknown as WorkWindow).work.mouse = []
  })
  await act()
  await expect.poll(list, `the page hears ${what}`).toContain(what)
}
const move = (page: Page, x: number, y: number): Promise<void> =>
  heard(page, 'pointermove', () => page.mouse.move(x, y))
const press = (page: Page): Promise<void> => heard(page, 'pointerdown', () => page.mouse.down())
const release = (page: Page): Promise<void> => heard(page, 'pointerup', () => page.mouse.up())

/** What was counted outside the frames so far (a copy). */
const outside = (page: Page): Promise<Pick<WorkWindow['work'], 'outside' | 'emptied' | 'surface'>> =>
  page.evaluate(() => {
    const w = (window as unknown as WorkWindow).work
    return { outside: { ...w.outside }, emptied: { ...w.emptied }, surface: [...w.surface] as [number, number] }
  })

/** Per counted call: its count per frame, on average and at most. */
function table(title: string, frames: Tally[]): string {
  const rows = COUNTED.map((what) => {
    const most = Math.max(0, ...frames.map((f) => f[what] ?? 0))
    const mean = frames.length === 0 ? 0 : sum(frames, what) / frames.length
    return `| ${what} | ${mean.toFixed(2)} | ${most} |`
  })
  return [`${title}: ${frames.length} frames`, '| per frame | mean | max |', '| --- | --- | --- |', ...rows].join('\n')
}

type Layout = Record<string, [number, number, number, number]>

/** Twelve pills of one size, three across and four down, over the scene. */
const SAME: Layout = Object.fromEntries(
  Array.from({ length: 12 }, (_, i) => [`g${i}`, [20 + (i % 3) * 130, 40 + Math.floor(i / 3) * 90, 110, 40]]),
)

/**
 * Twelve pills in GlassButton's four heights (sm 32, md 40, lg 48, xl 64 px), three of each, and
 * each one beside one of another size: glass drawn one after another is a new size every time.
 */
const SIZES = [
  [90, 32],
  [110, 40],
  [120, 48],
  [130, 64],
] as const
const MIXED: Layout = Object.fromEntries(
  Array.from({ length: 12 }, (_, i) => {
    const [w, h] = SIZES[i % 4] ?? [0, 0]
    return [`g${i}`, [10 + (i % 3) * 135, 20 + Math.floor(i / 3) * 95, w, h]]
  }),
)

/**
 * The frames of the glass at rest, then while g4 is hovered and pressed (and the frame loop as it
 * comes to rest afterwards, not counted).
 */
async function measure(
  page: Page,
  layout: Layout,
  {
    skipDraws: skip,
    switches = 0,
    sliders = 0,
    checkboxes = 0,
    slides = 0,
    groups = 0,
    dialog = false,
    badges = 0,
    fields = 0,
    tabs = 0,
    popover = false,
    select = false,
    actions = 0,
  }: {
    skipDraws: boolean
    switches?: number
    sliders?: number
    checkboxes?: number
    slides?: number
    tabs?: number
    fields?: number
    badges?: number
    dialog?: boolean
    popover?: boolean
    select?: boolean
    groups?: number
    actions?: number
  },
): Promise<{ rest: Tally[]; moving: Tally[] }> {
  if (skip) await skipDraws(page)
  await page.addInitScript(count)
  await mount(page, layout)
  await glass(page, Object.keys(layout))
  if (switches > 0) await addSwitches(page, switches)
  if (sliders > 0) await addSliders(page, sliders)
  if (checkboxes > 0) await addCheckboxes(page, checkboxes)
  if (slides > 0) await addSlides(page, slides)
  if (groups > 0) await addGroups(page, groups)
  if (dialog) await addDialog(page)
  if (badges > 0) await addBadges(page, badges)
  if (fields > 0) await addFields(page, fields)
  if (tabs > 0) await addTabs(page, tabs)
  if (popover) await addPopover(page)
  if (select) await addSelect(page)
  if (actions > 0) await addActions(page, actions)
  // (A flowing badge never rests: a page with one is given its settling time instead.)
  if (badges > 0) {
    await observed(page)
    await run(page, 500)
    await take(page)
  } else await atRest(page)
  await run(page, 1000)
  const rest = await take(page)
  const [x, y, w, h] = layout['g4'] ?? [0, 0, 0, 0]
  await move(page, x + w / 2, y + h / 2)
  await run(page, 320)
  await press(page)
  await run(page, 320)
  const moving = await take(page)
  await release(page)
  await move(page, 700, 560)
  await run(page, 3000)
  return { rest, moving }
}

/** Puts `n` switches (createSwitch) in a row below the glass, s0 first, and waits until each has drawn. */
async function addSwitches(page: Page, n: number): Promise<void> {
  await page.evaluate((many) => {
    const w = window as unknown as TestWindow
    for (let i = 0; i < many; i++) {
      const element = document.createElement('span')
      element.id = `s${i}`
      element.style.cssText = `position:absolute;left:${40 + i * 100}px;top:440px`
      element.append(Object.assign(document.createElement('input'), { type: 'checkbox' }))
      document.body.append(element)
      w.lg.createSwitch(element)
    }
  }, n)
  // (The page's clock stands still: it is moved on for the switches' first frames.)
  await run(page, 100)
  expect(await page.locator('[data-glass-switch][data-glass-tier="webgl2"]').count()).toBe(n)
}

/** Puts `n` sliders (createSlider, 180 px, at 50) in a row below the glass, r0 first, and waits until each has drawn. */
async function addSliders(page: Page, n: number): Promise<void> {
  await page.evaluate((many) => {
    const w = window as unknown as TestWindow
    for (let i = 0; i < many; i++) {
      const element = document.createElement('span')
      element.id = `r${i}`
      element.style.cssText = `position:absolute;left:${40 + i * 220}px;top:500px;width:180px`
      element.append(Object.assign(document.createElement('input'), { type: 'range' }))
      document.body.append(element)
      w.lg.createSlider(element)
    }
  }, n)
  await run(page, 100)
  expect(await page.locator('[data-glass-slider][data-glass-tier="webgl2"]').count()).toBe(n)
}

/** Puts `n` checkboxes (createCheckbox) in a row below the switches, c0 first, and waits until each has drawn. */
async function addCheckboxes(page: Page, n: number): Promise<void> {
  await page.evaluate((many) => {
    const w = window as unknown as TestWindow
    for (let i = 0; i < many; i++) {
      const element = document.createElement('span')
      element.id = `c${i}`
      element.style.cssText = `position:absolute;left:${40 + i * 100}px;top:500px`
      element.append(Object.assign(document.createElement('input'), { type: 'checkbox' }))
      document.body.append(element)
      w.lg.createCheckbox(element)
    }
  }, n)
  // Longer than the switches': in Firefox the last controls in drew once more a few hundred ms after they
  // were made, and their canvases are given a new buffer and drawn into 500 ms after their last draw
  // (COMPACT_MS), which then fell just after the first take, into the rest. Both must be over before it.
  await run(page, 700)
  expect(await page.locator('[data-glass-checkbox][data-glass-tier="webgl2"]').count()).toBe(n)
}

/** Puts `n` slides to confirm (createSlideToConfirm, 320 px, no band or nudge) in a column below the sliders, t0 first, and waits until each has drawn. */
async function addSlides(page: Page, n: number): Promise<void> {
  await page.evaluate((many) => {
    const w = window as unknown as TestWindow
    for (let i = 0; i < many; i++) {
      const element = document.createElement('div')
      element.id = `t${i}`
      element.style.cssText = `position:absolute;left:40px;top:${540 + i * 70}px;width:320px`
      element.textContent = 'Slide to send $240'
      document.body.append(element)
      w.lg.createSlideToConfirm(element, { hint: false, shimmer: false, onConfirm: () => Promise.resolve() })
    }
  }, n)
  // (The painter is loaded in real time, which the page's clock does not move.)
  await expect
    .poll(async () => {
      await run(page, 100)
      return page.locator('[data-glass-slide-confirm][data-glass-tier="webgl2"]').count()
    })
    .toBe(n)
  await run(page, 600)
}

/** Puts `n` button groups (createButtonGroup, three items) in a row below the sliders, b0 first, over the scene, and waits until each has drawn. */
async function addGroups(page: Page, n: number): Promise<void> {
  await page.evaluate((many) => {
    const w = window as unknown as TestWindow
    const backdrop = document.querySelector<HTMLCanvasElement>('#scene')
    if (backdrop === null) throw new Error('missing scene')
    for (let i = 0; i < many; i++) {
      const element = document.createElement('div')
      element.id = `b${i}`
      element.style.cssText = `position:absolute;left:${40 + i * 200}px;top:540px`
      for (const label of ['One', 'Two', 'Three']) {
        const item = document.createElement('button')
        item.type = 'button'
        item.textContent = label
        element.append(item)
      }
      element.dataset['glassButtonGroup'] = ''
      document.body.append(element)
      // Clear glass: the work counted is a group's glass over the scene (the default, tinted, draws no backdrop).
      w.lg.createButtonGroup(element, { backdrop, material: 'clear' })
    }
  }, n)
  await run(page, 700)
  expect(await page.locator('[data-glass-button-group][data-glass-tier="webgl2"]').count()).toBe(n)
}

/** Makes a dialog (createDialog, over the page's backdrop) on a page that has none open: it is not shown. */
async function addDialog(page: Page): Promise<void> {
  await page.evaluate(() => {
    const w = window as unknown as TestWindow & { dialog: { show(): void; close(): void } }
    const element = document.createElement('dialog')
    element.id = 'dialog'
    element.innerHTML =
      '<h2 data-glass-dialog-title>Rename Board</h2><p data-glass-dialog-description>Everyone on the team will see the new name.</p>'
    document.body.append(element)
    const scene = document.querySelector<HTMLCanvasElement>('#scene')
    if (scene === null) throw new Error('no scene')
    w.dialog = w.lg.createDialog(element, { backdrop: scene })
  })
}

/** Puts `n` badges (createBadge, a label) in a row below the checkboxes, b0 first, and waits until each has drawn. */
async function addBadges(page: Page, n: number): Promise<void> {
  await page.evaluate((many) => {
    const w = window as unknown as TestWindow
    for (let i = 0; i < many; i++) {
      const element = document.createElement('span')
      element.id = `b${i}`
      element.style.cssText = `position:absolute;left:${40 + i * 100}px;top:540px`
      document.body.append(element)
      w.lg.createBadge(element, { label: 'New' })
    }
  }, n)
  // A badge flows once the browser has told it it is on screen, which is in real time, not the page's:
  // an observer of ours, made after theirs, is told in the same turn.
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const seen = new IntersectionObserver(() => {
          seen.disconnect()
          resolve()
        })
        seen.observe(document.querySelector('#b0') ?? document.body)
      }),
  )
  await run(page, 700)
  expect(await page.locator('[data-glass-badge][data-glass-tier="webgl2"]').count()).toBe(n)
}

/** Puts `n` text fields (createInput, 288 px, over the page's backdrop) in a row below the checkboxes, f0 first, and waits until each has drawn. */
async function addFields(page: Page, n: number): Promise<void> {
  await page.evaluate((many) => {
    const w = window as unknown as TestWindow
    const scene = document.querySelector<HTMLCanvasElement>('#scene')
    if (scene === null) throw new Error('no scene')
    for (let i = 0; i < many; i++) {
      const element = document.createElement('div')
      element.id = `f${i}`
      element.style.cssText = `position:absolute;left:${40 + i * 320}px;top:550px`
      element.append(Object.assign(document.createElement('input'), { ariaLabel: 'Email' }))
      document.body.append(element)
      w.lg.createInput(element, { backdrop: scene })
    }
  }, n)
  await run(page, 700)
  expect(await page.locator('[data-glass-input][data-glass-tier="webgl2"]').count()).toBe(n)
}

/** Puts `n` tab lists (createTabs, three tabs) in a row below the sliders, t0 first. They draw nothing until the lens is out. */
async function addTabs(page: Page, n: number): Promise<void> {
  await page.evaluate((many) => {
    const w = window as unknown as TestWindow
    for (let i = 0; i < many; i++) {
      const element = document.createElement('div')
      element.id = `t${i}`
      element.dataset['glassTabs'] = ''
      element.style.cssText = `position:absolute;left:${40 + i * 260}px;top:560px`
      element.innerHTML = ['Day', 'Week', 'Month']
        .map((l) => `<button type="button" role="tab" data-value="${l.toLowerCase()}">${l}</button>`)
        .join('')
      document.body.append(element)
      w.lg.createTabs(element, { value: 'week' })
    }
  }, n)
  await run(page, 700)
}

/** Puts `n` action buttons (createActionButton, with their droplets) in a row below the groups, a0 first, and waits until each has drawn and its droplet has split off. */
async function addActions(page: Page, n: number): Promise<void> {
  await page.evaluate((many) => {
    const w = window as unknown as TestWindow
    const backdrop = document.querySelector<HTMLCanvasElement>('#scene')
    if (backdrop === null) throw new Error('missing scene')
    for (let i = 0; i < many; i++) {
      const element = document.createElement('button')
      element.id = `a${i}`
      element.type = 'button'
      element.textContent = 'Save'
      element.style.cssText = `position:absolute;left:${40 + i * 220}px;top:540px`
      document.body.append(element)
      w.lg.createActionButton(element, {
        backdrop,
        pendingLabel: 'Saving',
        successLabel: 'Saved',
        onAction: () =>
          new Promise<void>((resolve) => {
            // page-clock: the page's clock stands still (installed before the page); only `run` moves it
            setTimeout(resolve, 300)
          }),
      })
    }
  }, n)
  // The droplet splits off on its spring: three seconds is long past it.
  await run(page, 3000)
  expect(await page.locator('[data-glass-action-button][data-glass-tier="webgl2"]').count()).toBe(n)
}

/** Makes a popover (createPopover, over the page's backdrop) against a button of its own, on a page that has none open. */
async function addPopover(page: Page): Promise<void> {
  await page.evaluate(() => {
    const w = window as unknown as TestWindow & { popover: { show(): void; close(): void } }
    const trigger = document.createElement('button')
    trigger.id = 'popover-trigger'
    trigger.style.cssText = 'position:fixed;left:40px;top:40px;width:120px;height:40px'
    const element = document.createElement('div')
    element.id = 'popover'
    element.innerHTML = '<h2 data-glass-popover-title>Remind me</h2><p data-glass-popover-description>Pick a time.</p>'
    document.body.append(trigger, element)
    const scene = document.querySelector<HTMLCanvasElement>('#scene')
    if (scene === null) throw new Error('no scene')
    w.popover = w.lg.createPopover(element, { trigger, backdrop: scene })
  })
}

/** Makes a select (createSelect, over the page's backdrop) of a native one, shut, and waits until its button's glass has drawn. */
async function addSelect(page: Page): Promise<void> {
  await page.evaluate(() => {
    const w = window as unknown as TestWindow & { select: { show(): void; close(): void } }
    const box = document.createElement('div')
    box.id = 'select'
    box.style.cssText = 'position:absolute;left:420px;top:40px;width:256px'
    const element = document.createElement('select')
    element.ariaLabel = 'Role'
    for (const role of ['Admin', 'Editor', 'Viewer']) element.append(new Option(role))
    box.append(element)
    document.body.append(box)
    const scene = document.querySelector<HTMLCanvasElement>('#scene')
    if (scene === null) throw new Error('no scene')
    w.select = w.lg.createSelect(element, { backdrop: scene })
  })
  await run(page, 700)
  expect(await page.locator('[data-glass-select-trigger][data-glass-tier="webgl2"]').count()).toBe(1)
}

async function report(info: TestInfo, title: string, rest: Tally[], moving: Tally[]): Promise<void> {
  const body = [table('at rest', rest), table('hover and press of one glass', moving)].join('\n\n')
  console.log(`\n[${info.project.name}] ${title}\n${body}\n`)
  await info.attach(title, { body, contentType: 'text/markdown' })
}

/** What holds of a frame's work on every page. */
function expectLittleWork(rest: Tally[], moving: Tally[]): void {
  // At rest: nothing is drawn, and no frame is asked for.
  expect(sum(rest, 'drawArrays')).toBe(0)
  // The picture of the surroundings is kept while the glass moves: taken (if at all) on the first
  // frame of a movement, and once it has come to rest; never on a frame that goes on moving.
  const goingOn = moving.filter((f, i) => f['moving'] === 1 && moving[i - 1]?.['moving'] === 1)
  expect(goingOn.length).toBeGreaterThan(20)
  expect(sum(goingOn, 'around pictures')).toBe(0)
  // Each glass drawn is copied to its canvas once.
  expect(sum(moving, 'drawImage')).toBe(sum(moving, 'glass passes'))
  // Only the uniforms that changed are set: far fewer than the glass shader's ~90 per pass.
  // A glass that moves on a frame shows it on that frame: its canvas is drawn in the same frame.
  expect(sum(moving, 'late hand-offs')).toBe(0)
  expect(sum(moving, 'uniform calls') / Math.max(1, sum(moving, 'drawArrays'))).toBeLessThan(30)
}

test('twelve glasses of one size: the work of a frame at rest and under a hover and a press', async ({
  page,
}, info) => {
  const { rest, moving } = await measure(page, SAME, { skipDraws: true })
  await report(info, 'one size', rest, moving)
  expectLittleWork(rest, moving)
})

test('twelve glasses of four sizes: the work of a frame at rest and under a hover and a press', async ({
  page,
}, info) => {
  const { rest, moving } = await measure(page, MIXED, { skipDraws: true })
  await report(info, 'four sizes', rest, moving)
  expectLittleWork(rest, moving)
  // Glass of every size is drawn into one surface that only grows. Once every glass rests it gives
  // its drawing buffer back (pictures.ts, Kept): the frame that wakes them grows it again, and no
  // frame after that.
  expect(sum(rest, 'surface resizes')).toBe(0)
  expect(moving.filter((f) => (f['surface resizes'] ?? 0) > 0).length).toBeLessThanOrEqual(1)
})

test('where no OffscreenCanvas draws WebGL2, the glass is copied to its canvas and still draws', async ({
  page,
}, info) => {
  // Real draws, as the test says: twelve glasses on CI's software GL take a while.
  test.setTimeout(60_000)
  await page.addInitScript(() => {
    Reflect.deleteProperty(window, 'OffscreenCanvas')
  })
  // glass() waits for every glass to report the webgl2 tier: drawn.
  const { rest, moving } = await measure(page, SAME, { skipDraws: false })
  await report(info, 'no OffscreenCanvas', rest, moving)
  expect(sum(moving, 'transferToImageBitmap')).toBe(0)
  expect(sum(moving, 'glass passes')).toBeGreaterThan(0)
  expect(sum(moving, 'drawImage')).toBe(sum(moving, 'glass passes'))
})

test('twelve glasses come to rest: each canvas is emptied once, the pictures go, and nothing is drawn after', async ({
  page,
}) => {
  // Draws are skipped, so the first frames are quick: the sweep's compaction comes before the
  // frames that follow a glass's first draw, and none of them may draw a glass again (its look
  // has not changed) and so undo its rest.
  await skipDraws(page)
  await page.addInitScript(count)
  await mount(page, MIXED)
  const ids = Object.keys(MIXED)
  await glass(page, ids)
  // The glass is drawn in frames of the page: what was counted outside them is the sweep's.
  // Past the compaction (500 ms), the rest (1000 ms) and the sweep that finds every glass at rest.
  await run(page, 3000)
  await take(page)
  const rested = await outside(page)
  const done = (what: string): number => rested.outside[what] ?? 0
  // Each glass's canvas was given a new drawing buffer once, and drawn into it once.
  expect(Object.fromEntries(ids.map((id) => [id, rested.emptied[id] ?? 0]))).toEqual(
    Object.fromEntries(ids.map((id) => [id, 1])),
  )
  expect(done('drawImage')).toBe(ids.length)
  expect(done('glass passes')).toBeGreaterThanOrEqual(ids.length)
  // Each glass gave back its two pictures; the surface gave back its drawing buffer.
  expect(done('deleteTexture')).toBeGreaterThanOrEqual(2 * ids.length)
  expect(rested.surface).toEqual([1, 1])
  // At rest for good: no frame is asked for, and the sweep draws, empties and deletes nothing more.
  await run(page, 6000)
  expect((await take(page)).length).toBe(0)
  expect(await outside(page)).toEqual(rested)
  // What may change a glass's frame but here changes nothing (a resize, a scroll, the page's theme
  // and the glass's own style, written again as they were) draws no glass and undoes no rest: a
  // late notice of one of them once drew every glass again in a frame at rest (WebKit on CI).
  await page.evaluate(() => {
    window.dispatchEvent(new Event('resize'))
    window.dispatchEvent(new Event('scroll'))
    document.documentElement.classList.add('unrelated')
    for (const element of document.querySelectorAll('[data-glass]')) {
      element.setAttribute('style', element.getAttribute('style') ?? '')
    }
  })
  await run(page, 2000)
  expect(sum(await take(page), 'drawArrays')).toBe(0)
  expect(await outside(page)).toEqual(rested)
})

test('a glass whose backdrop WebGL refuses is not drawn, compacted or kept by the sweep', async ({ page }) => {
  await skipDraws(page)
  await page.addInitScript(count)
  await mount(page, { g0: [20, 40, 110, 40] })
  await page.waitForFunction(() => document.querySelector<HTMLImageElement>('#foreign')?.complete === true)
  // The image from another origin, without CORS: WebGL may not read it (tainted).
  await page.evaluate(() => {
    const w = window as unknown as TestWindow
    const element = document.querySelector<HTMLElement>('#g0')
    const backdrop = document.querySelector<HTMLImageElement>('#foreign')
    if (element === null || backdrop === null) throw new Error('missing page')
    w.glasses['g0'] = w.lg.createGlass(element, { backdrop })
  })
  await hold(page)
  await run(page, 200)
  expect(await page.evaluate(() => document.querySelector<HTMLElement>('#g0')?.dataset['glassTier'])).not.toBe('webgl2')
  await run(page, 6000)
  const { outside: counted, emptied } = await outside(page)
  expect(sum(await take(page), 'drawArrays') + (counted['drawArrays'] ?? 0)).toBe(0)
  expect(counted['drawImage'] ?? 0).toBe(0)
  expect(emptied).toEqual({})
})

/** Six cards of Liquid Glass UI's default look, 200 × 200 with 28 px corners, three across and two down. */
const CARDS: Record<string, [number, number, number, number, string]> = Object.fromEntries(
  Array.from({ length: 6 }, (_, i) => [
    `c${i}`,
    [10 + (i % 3) * 210, 10 + Math.floor(i / 3) * 210, 200, 200, 'border-radius:28px'],
  ]),
)

test('six cards: no work at all at rest, and a press lights the card under it alone', async ({ page }, info) => {
  await skipDraws(page)
  await page.addInitScript(count)
  await mount(page, CARDS)
  await glass(page, Object.keys(CARDS), { kind: 'card' })
  await atRest(page)
  await run(page, 1000)
  const rest = await take(page)
  // Over c1, then held down: a card does not swell under a hover, and takes the light under a press.
  await move(page, 320, 110)
  await run(page, 320)
  await press(page)
  await run(page, 320)
  const moving = await take(page)
  await release(page)
  await move(page, 700, 560)
  await run(page, 1000)
  await report(info, 'six cards', rest, moving)
  // At rest: not a call of any kind, and no frame asked for.
  expect(rest.length).toBe(0)
  for (const what of COUNTED) expect(sum(rest, what)).toBe(0)
  // Under the press only c1 is drawn again: one glass copied to its canvas
  // a frame at most, in one pass, or two where its frost has a pass of its own (WebKit's 2 device px
  // per CSS px).
  expect(sum(moving, 'glass passes')).toBeGreaterThan(0)
  expect(Math.max(...moving.map((f) => f['drawImage'] ?? 0))).toBe(1)
  expect(Math.max(...moving.map((f) => f['glass passes'] ?? 0))).toBeLessThanOrEqual(2)
  // Its pictures were given back while it rested (pictures.ts, Kept): the press makes the one it
  // reads again, once.
  expect(sum(moving, 'back pictures')).toBeLessThanOrEqual(1)
  expect(sum(moving, 'around pictures')).toBe(0)
  expect(sum(moving, 'texImage2D')).toBeLessThanOrEqual(1)
})

test.describe('at 2 device px per CSS px', () => {
  test.use({ deviceScaleFactor: 2 })

  test('six cards come to rest: each gives back its picture, and the frost its own once every card rests', async ({
    page,
  }) => {
    await skipDraws(page)
    await page.addInitScript(count)
    await mount(page, CARDS)
    await glass(page, Object.keys(CARDS), { kind: 'card' })
    await run(page, 3000)
    const frames = await take(page)
    const { outside: rested } = await outside(page)
    // A card this large frosts in a pass of its own (card-look.ts, frostPassOf): two passes each.
    expect(sum(frames, 'glass passes')).toBe(2 * sum(frames, 'drawImage'))
    // At rest every card gave back the picture of what lies under it, and the frost its picture.
    expect(rested['deleteTexture'] ?? 0).toBe(Object.keys(CARDS).length + 1)
  })
})

test('twelve glasses and four switches: the glass does the same work as alone, and a switch one pass a frame at most', async ({
  browser,
}, info) => {
  // The same page without switches, then with them, each in a context of its own.
  const alone = await browser.newContext()
  const without = await measure(await alone.newPage(), SAME, { skipDraws: true })
  await alone.close()
  const mixed = await browser.newContext()
  const page = await mixed.newPage()
  const { rest, moving } = await measure(page, SAME, { skipDraws: true, switches: 4 })
  // A switch toggled: pressed and let go, then the knob crosses and settles.
  await move(page, 48, 454)
  await press(page)
  await run(page, 32)
  await release(page)
  await run(page, 1200)
  const toggled = await take(page)
  expect(await page.locator('#s0 input').isChecked()).toBe(true)
  const body = [
    table('at rest', rest),
    table('hover and press of one glass', moving),
    table('toggle of one switch', toggled),
  ].join('\n\n')
  console.log(`\n[${info.project.name}] twelve glasses and four switches\n${body}\n`)
  await info.attach('twelve glasses and four switches', { body, contentType: 'text/markdown' })
  await mixed.close()
  // At rest: nothing at all.
  for (const what of COUNTED) expect(sum(rest, what)).toBe(0)
  // The glass's own work while one is hovered and pressed is the work it does alone.
  for (const what of ['glass passes', 'back pictures', 'around pictures', 'uniform calls', 'late hand-offs'])
    expect([what, sum(moving, what)]).toEqual([what, sum(without.moving, what)])
  // Each pass is copied to its canvas once; the switches draw again only for the cursor light.
  expect(sum(moving, 'drawImage')).toBe(sum(moving, 'glass passes') + sum(moving, 'control passes'))
  // A toggle draws each switch once a frame at most: the one toggled, and the others while the
  // cursor light turns to the mouse (theirs does the same); the track is uploaded only when it changes.
  expect(Math.max(...toggled.map((f) => f['control passes'] ?? 0))).toBeLessThanOrEqual(4)
  expect(sum(toggled, 'texImage2D')).toBeLessThanOrEqual(sum(toggled, 'control passes'))
})

test('twelve glasses, four switches and four checkboxes: the glass does the same work as alone, and a control one pass a frame at most', async ({
  browser,
}, info) => {
  // The same page without switches, then with them, each in a context of its own.
  const alone = await browser.newContext()
  const without = await measure(await alone.newPage(), SAME, { skipDraws: true })
  await alone.close()
  const mixed = await browser.newContext()
  const page = await mixed.newPage()
  const { rest, moving } = await measure(page, SAME, { skipDraws: true, switches: 4, checkboxes: 4 })
  // A switch toggled: pressed and let go, then the knob crosses and settles.
  await move(page, 48, 454)
  await press(page)
  await run(page, 32)
  await release(page)
  await run(page, 1200)
  const toggled = await take(page)
  expect(await page.locator('#s0 input').isChecked()).toBe(true)
  // A checkbox checked: pressed and let go, then the box fills and the cap settles.
  await move(page, 51, 511)
  await press(page)
  await run(page, 32)
  await release(page)
  await run(page, 1200)
  const checked = await take(page)
  expect(await page.locator('#c0 input').isChecked()).toBe(true)
  const body = [
    table('at rest', rest),
    table('hover and press of one glass', moving),
    table('toggle of one switch', toggled),
    table('check of one checkbox', checked),
  ].join('\n\n')
  console.log(`\n[${info.project.name}] twelve glasses, four switches and four checkboxes\n${body}\n`)
  await info.attach('twelve glasses, four switches and four checkboxes', { body, contentType: 'text/markdown' })
  await mixed.close()
  // At rest: nothing at all.
  for (const what of COUNTED) expect(sum(rest, what)).toBe(0)
  // The glass's own work while one is hovered and pressed is the work it does alone.
  for (const what of ['glass passes', 'back pictures', 'around pictures', 'uniform calls', 'late hand-offs'])
    expect([what, sum(moving, what)]).toEqual([what, sum(without.moving, what)])
  // Each pass is copied to its canvas once; the switches draw again only for the cursor light.
  expect(sum(moving, 'drawImage')).toBe(sum(moving, 'glass passes') + sum(moving, 'control passes'))
  // A toggle draws each switch once a frame at most: the one toggled, and the others while the
  // cursor light turns to the mouse (theirs does the same); the track is uploaded only when it changes.
  expect(Math.max(...toggled.map((f) => f['control passes'] ?? 0))).toBeLessThanOrEqual(8)
  expect(sum(toggled, 'texImage2D')).toBeLessThanOrEqual(sum(toggled, 'control passes'))
  // A check the same: each control once a frame at most, its box uploaded only while it fills.
  expect(Math.max(...checked.map((f) => f['control passes'] ?? 0))).toBeLessThanOrEqual(8)
  // The glasses under the cursor on the way to the box upload their back pictures in the same
  // window (one texImage2D each), so those are taken off the count.
  expect(sum(checked, 'texImage2D') - sum(checked, 'back pictures')).toBeLessThanOrEqual(sum(checked, 'control passes'))
})

test('twelve glasses and two badges, still: the badges draw nothing at rest and the glass does its work as alone', async ({
  browser,
}, info) => {
  const alone = await browser.newContext({ reducedMotion: 'reduce' })
  const without = await measure(await alone.newPage(), SAME, { skipDraws: true })
  await alone.close()
  const mixed = await browser.newContext({ reducedMotion: 'reduce' })
  const { rest, moving } = await measure(await mixed.newPage(), SAME, { skipDraws: true, badges: 2 })
  const body = [table('at rest', rest), table('hover and press of one glass', moving)].join('\n\n')
  console.log(`\n[${info.project.name}] twelve glasses and two badges, still\n${body}\n`)
  await info.attach('twelve glasses and two badges, still', { body, contentType: 'text/markdown' })
  await mixed.close()
  // At rest: nothing at all.
  for (const what of COUNTED) expect(sum(rest, what)).toBe(0)
  for (const what of ['around pictures', 'late hand-offs'])
    expect([what, sum(moving, what)]).toEqual([what, sum(without.moving, what)])
  // A mouse that moves leans each badge's rim light, as theirs does: one pass a frame at most each, and
  // each pass is made with the badge's own picture (the back picture) and nothing else.
  const passes = sum(moving, 'glass passes') - sum(without.moving, 'glass passes')
  expect(passes).toBeLessThanOrEqual(2 * moving.length)
  expect(sum(moving, 'back pictures') - sum(without.moving, 'back pictures')).toBeLessThanOrEqual(passes)
})

test('twelve glasses and two flowing badges: each badge one glass pass a frame at most, no picture of the page', async ({
  browser,
}, info) => {
  const mixed = await browser.newContext()
  const { rest } = await measure(await mixed.newPage(), SAME, { skipDraws: true, badges: 2 })
  const body = table('at rest, the badges flowing', rest)
  console.log(`\n[${info.project.name}] twelve glasses and two flowing badges\n${body}\n`)
  await info.attach('twelve glasses and two flowing badges', { body, contentType: 'text/markdown' })
  await mixed.close()
  expect(Math.max(...rest.map((f) => f['glass passes'] ?? 0))).toBeLessThanOrEqual(2)
  // They do flow: a pass most frames, with the badge's own picture and nothing else.
  expect(sum(rest, 'glass passes')).toBeGreaterThan(rest.length)
  expect(sum(rest, 'back pictures')).toBeLessThanOrEqual(sum(rest, 'glass passes'))
  for (const what of ['around pictures', 'late hand-offs']) expect(sum(rest, what)).toBe(0)
})

test('twelve glasses and two sliders: the glass does the same work as alone, and a slider one pass a frame at most', async ({
  browser,
}, info) => {
  const alone = await browser.newContext()
  const without = await measure(await alone.newPage(), SAME, { skipDraws: true })
  await alone.close()
  const mixed = await browser.newContext()
  const page = await mixed.newPage()
  const { rest, moving } = await measure(page, SAME, { skipDraws: true, sliders: 2 })
  // r0's thumb (at 50 of a 180 px track, the strip 33.5 px tall) dragged 40 px right and let go.
  await move(page, 130, 517)
  await press(page)
  for (let i = 1; i <= 10; i++) {
    // oxlint-disable-next-line no-await-in-loop
    await move(page, 130 + 4 * i, 517)
    // oxlint-disable-next-line no-await-in-loop
    await run(page, 16)
  }
  await release(page)
  await run(page, 1200)
  const dragged = await take(page)
  expect(Number(await page.locator('#r0 input').inputValue())).toBeGreaterThan(65)
  const body = [
    table('at rest', rest),
    table('hover and press of one glass', moving),
    table('drag of one slider', dragged),
  ].join('\n\n')
  console.log(`\n[${info.project.name}] twelve glasses and two sliders\n${body}\n`)
  await info.attach('twelve glasses and two sliders', { body, contentType: 'text/markdown' })
  await mixed.close()
  for (const what of COUNTED) expect(sum(rest, what)).toBe(0)
  for (const what of ['glass passes', 'back pictures', 'around pictures', 'uniform calls', 'late hand-offs'])
    expect([what, sum(moving, what)]).toEqual([what, sum(without.moving, what)])
  expect(sum(moving, 'drawImage')).toBe(sum(moving, 'glass passes') + sum(moving, 'control passes'))
  // A drag draws each slider once a frame at most (the other one for the cursor light), and its
  // track is uploaded only when its fill moved.
  expect(Math.max(...dragged.map((f) => f['control passes'] ?? 0))).toBeLessThanOrEqual(2)
  expect(sum(dragged, 'texImage2D')).toBeLessThanOrEqual(sum(dragged, 'control passes'))
})

test('twelve glasses and a slide to confirm: the glass does the same work as alone, and a slide one pass a frame at most', async ({
  browser,
}, info) => {
  const alone = await browser.newContext()
  const without = await measure(await alone.newPage(), SAME, { skipDraws: true })
  await alone.close()
  const mixed = await browser.newContext()
  const page = await mixed.newPage()
  const { rest, moving } = await measure(page, SAME, { skipDraws: true, slides: 1 })
  // The thumb (at 64, 564) dragged 120 px right and let go.
  await move(page, 64, 564)
  await press(page)
  for (let i = 1; i <= 10; i++) {
    // oxlint-disable-next-line no-await-in-loop
    await move(page, 64 + 12 * i, 564)
    // oxlint-disable-next-line no-await-in-loop
    await run(page, 16)
  }
  await release(page)
  await run(page, 1200)
  const dragged = await take(page)
  const body = [
    table('at rest', rest),
    table('hover and press of one glass', moving),
    table('drag of the slide', dragged),
  ].join('\n\n')
  console.log(`\n[${info.project.name}] twelve glasses and a slide to confirm\n${body}\n`)
  await info.attach('twelve glasses and a slide to confirm', { body, contentType: 'text/markdown' })
  await mixed.close()
  for (const what of COUNTED) expect(sum(rest, what)).toBe(0)
  // The slide's thumb is drawn by the glass shader: what it adds, over the glass's own work alone, is a pass a frame
  // at most (while the cursor light turns to the mouse, as a switch's does), and no picture of the page around it.
  const extra = sum(moving, 'glass passes') - sum(without.moving, 'glass passes')
  expect(extra).toBeGreaterThanOrEqual(0)
  expect(extra).toBeLessThanOrEqual(moving.length)
  for (const what of ['around pictures', 'late hand-offs'])
    expect([what, sum(moving, what)]).toEqual([what, sum(without.moving, what)])
  // (Its own picture of the track is blitted for its pass, once: not one of the page's.)
  expect(sum(moving, 'back pictures') - sum(without.moving, 'back pictures')).toBeLessThanOrEqual(extra)
  // (Drawn between the page's glasses, each pass sets the uniforms that differ from the last's: under the ~90 of a full set.)
  expect(sum(moving, 'uniform calls') - sum(without.moving, 'uniform calls')).toBeLessThanOrEqual(extra * 60)
  expect(sum(moving, 'drawImage')).toBe(sum(moving, 'glass passes'))
  // A drag draws the slide once a frame at most, and the shared surface grows to fit its canvas once.
  expect(sum(dragged, 'surface resizes')).toBeLessThanOrEqual(2)
  // (As the cursor moves, every glass takes its light again: the twelve and the slide, a pass each a frame at most.)
  expect(Math.max(...dragged.map((f) => f['glass passes'] ?? 0))).toBeLessThanOrEqual(13)
})

test('twelve glasses and a dialog: shut, it costs nothing; open, it draws and then rests; shut, it lets go of its canvas', async ({
  browser,
}, info) => {
  const alone = await browser.newContext()
  const without = await measure(await alone.newPage(), SAME, { skipDraws: true })
  await alone.close()
  const mixed = await browser.newContext()
  const page = await mixed.newPage()
  const { rest, moving } = await measure(page, SAME, { skipDraws: true, dialog: true })
  expect(await page.locator('#dialog canvas').count()).toBe(0)
  // Opened: the dialog's spring is the browser's (real time); the glass draws every frame of it.
  await page.evaluate(() => {
    ;(window as unknown as { dialog: { show(): void } }).dialog.show()
  })
  // The page's clock stands still: it is moved on for the glass's first frames, and the browser's own
  // animations (the spring) are waited for in real time.
  await run(page, 200)
  await page.waitForFunction(() => document.getAnimations().length === 0, null, { polling: 100, timeout: 20000 })
  await run(page, 500)
  expect(await page.locator('#dialog[data-glass-tier="webgl2"]').count()).toBe(1)
  expect(await page.locator('#dialog canvas').count()).toBe(1)
  await run(page, 1000)
  await take(page)
  await run(page, 1000)
  const open = await take(page)
  // Shut: the exit is the browser's too, and the canvas goes when it is over.
  await page.evaluate(() => {
    ;(window as unknown as { dialog: { close(): void } }).dialog.close()
  })
  await page.waitForFunction(() => document.querySelector('#dialog canvas') === null, null, {
    polling: 100,
    timeout: 20000,
  })
  const body = [
    table('at rest, dialog shut', rest),
    table('hover and press of one glass, dialog shut', moving),
    table('at rest, dialog open', open),
  ].join('\n\n')
  console.log(`\n[${info.project.name}] twelve glasses and a dialog\n${body}\n`)
  await info.attach('twelve glasses and a dialog', { body, contentType: 'text/markdown' })
  await mixed.close()
  for (const what of COUNTED) expect(sum(rest, what)).toBe(0)
  for (const what of ['glass passes', 'back pictures', 'around pictures', 'uniform calls', 'late hand-offs'])
    expect([what, sum(moving, what)]).toEqual([what, sum(without.moving, what)])
  // Open and still: no work at all, as a card's.
  for (const what of COUNTED) expect([what, sum(open, what)]).toEqual([what, 0])
})

test('twelve glasses and a popover: shut, it costs nothing; open, it draws and then rests; shut, it lets go of its canvas', async ({
  browser,
}, info) => {
  const alone = await browser.newContext()
  const without = await measure(await alone.newPage(), SAME, { skipDraws: true })
  await alone.close()
  const mixed = await browser.newContext()
  const page = await mixed.newPage()
  const { rest, moving } = await measure(page, SAME, { skipDraws: true, popover: true })
  expect(await page.locator('#popover canvas').count()).toBe(0)
  await page.evaluate(() => {
    ;(window as unknown as { popover: { show(): void } }).popover.show()
  })
  // The page's clock stands still: it is moved on for the glass's first frames, and the browser's own animations (the
  // spring) are waited for in real time.
  await run(page, 200)
  await page.waitForFunction(() => document.getAnimations().length === 0, null, { polling: 100, timeout: 20000 })
  await run(page, 500)
  expect(await page.locator('#popover[data-glass-tier="webgl2"]').count()).toBe(1)
  expect(await page.locator('#popover canvas').count()).toBe(1)
  await run(page, 1000)
  await take(page)
  await run(page, 1000)
  const open = await take(page)
  await page.evaluate(() => {
    ;(window as unknown as { popover: { close(): void } }).popover.close()
  })
  await page.waitForFunction(() => document.querySelector('#popover canvas') === null, null, {
    polling: 100,
    timeout: 20000,
  })
  const body = [
    table('at rest, popover shut', rest),
    table('hover and press of one glass, popover shut', moving),
    table('at rest, popover open', open),
  ].join('\n\n')
  console.log(`\n[${info.project.name}] twelve glasses and a popover\n${body}\n`)
  await info.attach('twelve glasses and a popover', { body, contentType: 'text/markdown' })
  await mixed.close()
  for (const what of COUNTED) expect(sum(rest, what)).toBe(0)
  for (const what of ['glass passes', 'back pictures', 'around pictures', 'uniform calls', 'late hand-offs'])
    expect([what, sum(moving, what)]).toEqual([what, sum(without.moving, what)])
  // Open and still: no work at all, as a card's.
  for (const what of COUNTED) expect([what, sum(open, what)]).toEqual([what, 0])
})

test('twelve glasses and a select: its button is one glass more; open, its list draws and then rests; shut, the list lets go of its canvas', async ({
  browser,
}, info) => {
  const alone = await browser.newContext()
  const without = await measure(await alone.newPage(), SAME, { skipDraws: true })
  await alone.close()
  const mixed = await browser.newContext()
  const page = await mixed.newPage()
  const { rest, moving } = await measure(page, SAME, { skipDraws: true, select: true })
  const list = '[data-glass-popup="select"]'
  expect(await page.locator(`${list} canvas`).count()).toBe(0)
  await page.evaluate(() => {
    ;(window as unknown as { select: { show(): void } }).select.show()
  })
  // (It swells out of its button on the page's clock, and the jolt of that dies out slowly; its options fade in on the browser's.)
  await run(page, 5000)
  await page.waitForFunction(() => document.getAnimations().length === 0, null, { polling: 100, timeout: 20000 })
  await run(page, 500)
  expect(await page.locator(`${list}[data-glass-tier="webgl2"] canvas`).count()).toBe(1)
  await run(page, 1000)
  await take(page)
  await run(page, 1000)
  const open = await take(page)
  await page.evaluate(() => {
    ;(window as unknown as { select: { close(): void } }).select.close()
  })
  await run(page, 3000)
  await page.waitForFunction((s) => document.querySelector(`${s} canvas`) === null, list, {
    polling: 100,
    timeout: 20000,
  })
  const body = [
    table('at rest, select shut', rest),
    table('hover and press of one glass, select shut', moving),
    table('at rest, select open', open),
  ].join('\n\n')
  console.log(`\n[${info.project.name}] twelve glasses and a select\n${body}\n`)
  await info.attach('twelve glasses and a select', { body, contentType: 'text/markdown' })
  await mixed.close()
  for (const what of COUNTED) expect(sum(rest, what)).toBe(0)
  // Its button is a glass like the twelve: 13 glasses where there were 12, and no more per glass than alone.
  for (const what of ['glass passes', 'back pictures', 'around pictures', 'late hand-offs'])
    expect([what, sum(moving, what) * 12]).toEqual([what, sum(without.moving, what) * 13])
  expect(sum(moving, 'drawImage')).toBe(sum(moving, 'glass passes'))
  // Open and still: no work at all, neither the list's nor the button's.
  for (const what of COUNTED) expect([what, sum(open, what)]).toEqual([what, 0])
})

test('twelve glasses and two button groups: the glass does the same work as alone, and a group is one glass', async ({
  browser,
}, info) => {
  const alone = await browser.newContext()
  const without = await measure(await alone.newPage(), SAME, { skipDraws: true })
  await alone.close()
  const mixed = await browser.newContext()
  const page = await mixed.newPage()
  const { rest, moving } = await measure(page, SAME, { skipDraws: true, groups: 2 })
  // b0 hovered and pressed on its first item.
  await move(page, 60, 556)
  await run(page, 320)
  await press(page)
  await run(page, 320)
  const pressed = await take(page)
  await release(page)
  await move(page, 700, 100)
  await run(page, 2000)
  const body = [
    table('at rest', rest),
    table('hover and press of one glass', moving),
    table('hover and press of one group', pressed),
  ].join('\n\n')
  console.log(`\n[${info.project.name}] twelve glasses and two button groups\n${body}\n`)
  await info.attach('twelve glasses and two button groups', { body, contentType: 'text/markdown' })
  await mixed.close()
  for (const what of COUNTED) expect(sum(rest, what)).toBe(0)
  // The work is each glass's own: fourteen glasses do 14 / 12 of what twelve do (a pass a frame under the
  // cursor light, a back picture each), and nothing else.
  for (const what of ['glass passes', 'back pictures', 'around pictures', 'late hand-offs'])
    expect([what, sum(moving, what)]).toEqual([what, (sum(without.moving, what) * 14) / 12])
  // A group is one glass: no pass of a control's, and each of the fourteen glasses once a frame at most.
  expect(sum(pressed, 'control passes')).toBe(0)
  expect(Math.max(...pressed.map((f) => f['glass passes'] ?? 0))).toBeLessThanOrEqual(14)
})

test('twelve glasses and two fields: the glass does the same work as alone, and a field is glass work only', async ({
  browser,
}, info) => {
  const alone = await browser.newContext()
  const without = await measure(await alone.newPage(), SAME, { skipDraws: true })
  await alone.close()
  const mixed = await browser.newContext()
  const page = await mixed.newPage()
  const { rest, moving } = await measure(page, SAME, { skipDraws: true, fields: 2 })
  // f0 pressed (its text takes the focus) and let go: it holds still and lights where the press lands.
  await move(page, 180, 570)
  await run(page, 320)
  await press(page)
  await run(page, 320)
  await release(page)
  await run(page, 1200)
  const pressed = await take(page)
  await expect(page.locator('#f0 input')).toBeFocused()
  const body = [
    table('at rest', rest),
    table('hover and press of one glass', moving),
    table('hover, press and release of one field', pressed),
  ].join('\n\n')
  console.log(`\n[${info.project.name}] twelve glasses and two fields\n${body}\n`)
  await info.attach('twelve glasses and two fields', { body, contentType: 'text/markdown' })
  await mixed.close()
  for (const what of COUNTED) expect(sum(rest, what)).toBe(0)
  // A field is a glass like the twelve: the work of the page is the work of each glass, 14 glasses
  // where there were 12, and no more per glass than alone.
  for (const what of ['glass passes', 'back pictures', 'around pictures', 'late hand-offs'])
    expect([what, sum(moving, what) * 12]).toEqual([what, sum(without.moving, what) * 14])
  expect(sum(moving, 'drawImage')).toBe(sum(moving, 'glass passes'))
  // The shader's uniforms are set where a glass differs from the one drawn before it. Field glass is button
  // glass with the field's own values put over it (field-look.ts putField), so a field drawn after another
  // field sets the values it takes over twice (11 more calls than after a button): 36 calls a pass in the run
  // that set this bound, 40 allowed. The buttons' own passes set what they did alone.
  const fieldPasses = sum(moving, 'glass passes') - sum(without.moving, 'glass passes')
  expect(sum(moving, 'uniform calls') - sum(without.moving, 'uniform calls')).toBeLessThanOrEqual(40 * fieldPasses)
  // A field is glass, not a control: it never takes a control pass, and a press on it draws it
  // (and the glasses its light reaches) once a frame at most.
  expect(sum(pressed, 'control passes')).toBe(0)
  expect(Math.max(...pressed.map((f) => f['glass passes'] ?? 0))).toBeLessThanOrEqual(MAX_FIELD_PASSES)
})

test('twelve glasses and a tab list: the glass does the same work as alone, the tabs draw only while their lens is out', async ({
  browser,
}, info) => {
  const alone = await browser.newContext()
  const without = await measure(await alone.newPage(), SAME, { skipDraws: true })
  await alone.close()
  const mixed = await browser.newContext()
  const page = await mixed.newPage()
  const { rest, moving } = await measure(page, SAME, { skipDraws: true, tabs: 1 })
  // The last tab chosen: pressed and let go, then the lens slides to it and settles.
  const month = await page.locator('#t0 [data-value="month"]').boundingBox()
  expect(month).not.toBeNull()
  const [mx, my] = [(month?.x ?? 0) + (month?.width ?? 0) / 2, (month?.y ?? 0) + (month?.height ?? 0) / 2]
  await move(page, mx, my)
  await run(page, 64)
  await take(page)
  await press(page)
  await run(page, 32)
  await release(page)
  await run(page, 1500)
  const chosen = await take(page)
  expect(await page.locator('#t0 [aria-selected="true"]').getAttribute('data-value')).toBe('month')
  // Settled: the lens is in again, and nothing is drawn or counted.
  await run(page, 1000)
  const after = await take(page)
  const body = [
    table('at rest', rest),
    table('hover and press of one glass', moving),
    table('one tab chosen', chosen),
    table('and then at rest', after),
  ].join('\n\n')
  console.log(`\n[${info.project.name}] twelve glasses and a tab list\n${body}\n`)
  await info.attach('twelve glasses and a tab list', { body, contentType: 'text/markdown' })
  await mixed.close()
  for (const what of COUNTED) expect(sum(rest, what)).toBe(0)
  for (const what of ['glass passes', 'back pictures', 'around pictures', 'uniform calls', 'late hand-offs'])
    expect([what, sum(moving, what)]).toEqual([what, sum(without.moving, what)])
  expect(sum(moving, 'drawImage')).toBe(sum(moving, 'glass passes') + sum(moving, 'control passes'))
  // The lens is one pass of the glass shader a frame, copied to its canvas once.
  expect(sum(chosen, 'glass passes')).toBeGreaterThan(10)
  // (At most one a frame of the page: the lens, and the glasses lit by the cursor on its way.)
  expect(sum(chosen, 'drawImage')).toBeGreaterThanOrEqual(sum(chosen, 'glass passes'))
  for (const what of COUNTED) expect(sum(after, what)).toBe(0)
})

test('twelve glasses and an action button: the glass does the same work as alone, and the button, droplet and all, is one glass pass a frame', async ({
  browser,
}, info) => {
  const alone = await browser.newContext()
  const without = await measure(await alone.newPage(), SAME, { skipDraws: true })
  await alone.close()
  const mixed = await browser.newContext()
  const page = await mixed.newPage()
  const { rest, moving } = await measure(page, SAME, { skipDraws: true, actions: 1 })
  // Pressed, the droplet melts in (a spring of its own on the same glass); the press is done 300 ms later, and the check swells it.
  await take(page)
  // (By the keyboard: a mouse over the page brings the cursor light in on every glass, which is not the droplet's work.)
  await page.focus('#a0')
  await page.keyboard.press('Enter')
  await run(page, 3500)
  const melting = await take(page)
  const body = [
    table('at rest, the droplet out', rest),
    table('hover and press of one glass', moving),
    table('the button pressed: pending, success, the droplet in', melting),
  ].join('\n\n')
  console.log(`\n[${info.project.name}] twelve glasses and an action button\n${body}\n`)
  await info.attach('twelve glasses and an action button', { body, contentType: 'text/markdown' })
  await mixed.close()
  for (const what of COUNTED) expect(sum(rest, what)).toBe(0)
  // A button is a glass like the twelve: the mouse leans its rim too, one pass a frame at most, and the others do their work as alone.
  expect(sum(moving, 'late hand-offs')).toBe(sum(without.moving, 'late hand-offs'))
  expect(sum(moving, 'glass passes') - sum(without.moving, 'glass passes')).toBeLessThanOrEqual(moving.length)
  // The droplet is drawn by the button's own pass: one glass pass a frame, never one more for the droplet.
  expect(Math.max(...melting.map((f) => f['glass passes'] ?? 0))).toBe(1)
  expect(sum(melting, 'drawImage')).toBe(sum(melting, 'glass passes'))
  expect(sum(melting, 'late hand-offs')).toBe(0)
  expect(sum(melting, 'glass passes')).toBeGreaterThan(20)
})
