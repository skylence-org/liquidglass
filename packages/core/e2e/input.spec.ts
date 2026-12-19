import { readFileSync } from 'node:fs'

import { expect, test, type Page } from '@playwright/test'

// createInput against Liquid Glass UI's own GlassInput (reference/README.md): its pictures, and the
// uniforms its glass shader is given on every frame of a hover and a press, recorded from their
// harness with tools/reference/field.mjs; then what a native text field does, which theirs only
// partly does.
const ORIGIN = 'https://liquidglass.test'
/** What their pictures show: the field at 40, 160 (288 px wide) and the room of its shadow, over the four squares. */
const CLIP = { x: 0, y: 130, width: 400, height: 150 }
/** Where the pointer goes: 30 px right of the field's centre, 4 px above it. */
const POINTER = { x: 40 + 144 + 30, y: 160 + 20 - 4 }

type Frame = Record<string, number[]>
type GlassWindow = Window & { glass: { values: Frame | null; draws: number } }

/** Keeps every uniform the glass program was last given, by name, and how often it was drawn. */
function record(): void {
  const w = window as unknown as GlassWindow
  w.glass = { values: null, draws: 0 }
  const names = new WeakMap<WebGLUniformLocation, { program: WebGLProgram; name: string }>()
  const programs = new Map<WebGLProgram, Frame>()
  let current: WebGLProgram | null = null
  const P = WebGL2RenderingContext.prototype
  // Kept to be called with the context as `this` below.
  // oxlint-disable-next-line typescript/unbound-method
  const locate = P.getUniformLocation
  P.getUniformLocation = function (this: WebGL2RenderingContext, program: WebGLProgram, name: string) {
    const location = locate.call(this, program, name)
    if (location !== null) names.set(location, { program, name })
    return location
  }
  // oxlint-disable-next-line typescript/unbound-method
  const use = P.useProgram
  P.useProgram = function (this: WebGL2RenderingContext, program) {
    current = program
    use.call(this, program)
  }
  for (const fn of [
    'uniform1f',
    'uniform2f',
    'uniform3f',
    'uniform4f',
    'uniform1i',
    'uniform1fv',
    'uniform2fv',
    'uniform3fv',
    'uniform4fv',
  ] as const) {
    const original = P[fn] as (this: WebGL2RenderingContext, ...args: unknown[]) => void
    ;(P as unknown as Record<string, unknown>)[fn] = function (
      this: WebGL2RenderingContext,
      location: WebGLUniformLocation | null,
      ...v: unknown[]
    ) {
      const known = location === null ? undefined : names.get(location)
      if (known !== undefined) {
        let values = programs.get(known.program)
        if (values === undefined) programs.set(known.program, (values = {}))
        const [first] = v
        values[known.name] =
          v.length === 1 && (ArrayBuffer.isView(first) || Array.isArray(first))
            ? Array.from(first as ArrayLike<number>)
            : (v as number[])
      }
      original.call(this, location, ...v)
    }
  }
  // oxlint-disable-next-line typescript/unbound-method
  const draw = P.drawArrays
  P.drawArrays = function (this: WebGL2RenderingContext, ...args) {
    const values = current === null ? undefined : programs.get(current)
    if (values !== undefined && 'uHalf' in values) {
      w.glass.values = structuredClone(values)
      w.glass.draws++
    }
    draw.apply(this, args)
  }
}

/** Serves `body` (with glass.css, and the core at `/core.mjs`) over a white or dark page. */
async function serve(p: Page, body: string, bg = 'ffffff'): Promise<void> {
  await p.route(`${ORIGIN}/glass.css`, (route) =>
    route.fulfill({ path: 'packages/core/glass.css', contentType: 'text/css' }),
  )
  await p.route(`${ORIGIN}/core.mjs`, (route) =>
    route.fulfill({ path: 'packages/core/dist/index.mjs', contentType: 'text/javascript' }),
  )
  await p.route(`${ORIGIN}/`, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><html style="background:#${bg}"><head><link rel="stylesheet" href="/glass.css"></head><body style="margin:0;background:#${bg};font-family:ui-sans-serif,system-ui,sans-serif,'Apple Color Emoji','Segoe UI Emoji','Segoe UI Symbol','Noto Color Emoji';line-height:1.5">${body}</body></html>`,
    }),
  )
  await p.goto(`${ORIGIN}/`)
}

const CROSS =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17"/></svg>'

/** The four squares, and the field in its host at 40, 160 (`extra`: more markup in the field, `attrs`: on the input). */
function page({
  size = 'md',
  attrs = '',
  options = '',
  before = '',
  after = '',
  backdrop = true,
}: {
  size?: string
  attrs?: string
  options?: string
  before?: string
  after?: string
  backdrop?: boolean
} = {}): string {
  return `<canvas id="scene" style="position:absolute;left:0;top:0;width:400px;height:400px"></canvas>
<div style="position:absolute;left:40px;top:160px"><div id="field" data-glass-input data-glass-size="${size}">${before}<input aria-label="Email" placeholder="Email" ${attrs}>${after}<button type="button" data-glass-clear aria-label="Clear">${CROSS}</button></div></div>
<script type="module">
  import { createInput } from '/core.mjs'
  const scene = document.getElementById('scene')
  scene.width = scene.height = 400 * devicePixelRatio
  const ctx = scene.getContext('2d')
  ctx.scale(devicePixelRatio, devicePixelRatio)
  for (const [x, y, c] of [[0, 0, '#ff0000'], [200, 0, '#00ff00'], [0, 200, '#0000ff'], [200, 200, '#ffff00']]) {
    ctx.fillStyle = c
    ctx.fillRect(x, y, 200, 200)
  }
  window.made = createInput(document.getElementById('field'), { size: '${size}', ${backdrop ? "backdrop: document.getElementById('scene')," : ''} ${options} })
</script>`
}

/** Opens a field (from packages/core/dist) on a stopped clock once its glass has drawn, at rest. */
async function open(
  p: Page,
  { scheme = 'light', ...rest }: { scheme?: string } & Parameters<typeof page>[0] = {},
): Promise<void> {
  await p.clock.install()
  await p.addInitScript(record)
  await serve(p, page(rest), scheme === 'dark' ? '1c1c1e' : 'ffffff')
  await p.waitForFunction(() => document.querySelector<HTMLElement>('#field')?.dataset['glassTier'] === 'webgl2')
  await p.clock.pauseAt((await p.evaluate(() => Date.now())) + 1000)
  // Past the glass's compaction (it draws once more, into a fresh buffer, 500 ms after its last draw).
  await p.clock.runFor(1500)
}

/**
 * Their pictures were taken on a Mac, the placeholder set in its system font (ui-sans-serif, system-ui): other
 * systems set other glyphs. There the native input's box (the text over the glass's face) is left out, and the
 * rest (the rim, the shadow, what lies around) is compared as on a Mac.
 */
const MAC_FONT = process.platform === 'darwin'

/** How far a picture of the page around the field is from theirs: the largest and the mean difference of a channel. */
async function difference(p: Page, reference: string): Promise<{ max: number; mean: number }> {
  const shot = await p.screenshot({ clip: CLIP })
  const expected = readFileSync(new URL(`reference/${reference}`, import.meta.url))
  const [x0, y0, x1, y1] = await p.locator('#field input').evaluate((e) => {
    const r = e.getBoundingClientRect()
    return [r.left, r.top, r.right, r.bottom] as const
  })
  const text = MAC_FONT ? null : [x0 - CLIP.x, y0 - CLIP.y, x1 - CLIP.x, y1 - CLIP.y]
  return p.evaluate(
    async ([a, b, left, width]) => {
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
      // The text's box in device px of the picture, if it is left out.
      const scale = ours.width / width
      const out = left?.map((v) => v * scale)
      let max = ours.width === theirs.width && ours.height === theirs.height ? 0 : 255
      let sum = 0
      for (let i = 0; i < ours.data.length; i++) {
        const px = (i >> 2) % ours.width
        const py = Math.floor((i >> 2) / ours.width)
        if (out !== undefined && px >= out[0]! && px < out[2]! && py >= out[1]! && py < out[3]!) continue
        const d = Math.abs((ours.data[i] ?? 0) - (theirs.data[i] ?? 0))
        max = Math.max(max, d)
        sum += d
      }
      return { max, mean: sum / ours.data.length }
    },
    [[...shot], [...expected], text ?? undefined, CLIP.width] as const,
  )
}

/** Steps `ms` of 16 ms frames, keeping the uniforms of the last draw after each (null: none yet). */
async function frames(p: Page, ms: number, into: (Frame | null)[]): Promise<void> {
  for (let at = 0; at < ms; at += 16) {
    // One frame after the other, in order.
    // oxlint-disable-next-line no-await-in-loop
    await p.clock.runFor(16)
    // oxlint-disable-next-line no-await-in-loop
    into.push(await p.evaluate(() => (window as unknown as GlassWindow).glass.values))
  }
}

for (const dpr of [1, 2]) {
  test.describe(`at ${dpr} device px per CSS px`, () => {
    test.use({ deviceScaleFactor: dpr })
    const suffix = dpr === 2 ? '@2x' : ''
    for (const scheme of ['light', 'dark']) {
      test(`field looks as Liquid Glass UI's does, at rest: ${scheme}`, async ({ page: p, browserName }) => {
        test.skip(browserName !== 'chromium', 'The reference pictures were taken in Chromium.')
        await open(p, { scheme })
        expect((await difference(p, `input-rest-${scheme}${suffix}.png`)).max).toBeLessThanOrEqual(1)
      })

      test(`field looks as Liquid Glass UI's does, pressed: ${scheme}`, async ({ page: p, browserName }) => {
        test.skip(browserName !== 'chromium', 'The reference pictures were taken in Chromium.')
        test.skip(scheme === 'dark' && dpr === 2, 'No such picture.')
        await open(p, { scheme })
        await p.mouse.move(POINTER.x, POINTER.y)
        await p.clock.runFor(304)
        await p.mouse.down()
        await p.clock.runFor(1504)
        // (Theirs has no focus ring; ours is the page's, drawn outside the glass, and is tested apart.)
        await p.addStyleTag({ content: '#field { outline: none !important }' })
        expect((await difference(p, `input-press-${scheme}${suffix}.png`)).max).toBeLessThanOrEqual(1)
      })
    }
  })
}

for (const size of ['sm', 'lg'] as const) {
  test(`a ${size} field looks as Liquid Glass UI's does`, async ({ page: p, browserName }) => {
    test.skip(browserName !== 'chromium', 'The reference pictures were taken in Chromium.')
    await open(p, { size })
    expect((await difference(p, `input-${size}-light.png`)).max).toBeLessThanOrEqual(1)
  })
}

// (Their traces: md, light, 1 device px per CSS px. The rim leans to the mouse as it comes onto
// the field, and a press lights the glass where it lands; nothing swells and nothing flashes.)
const traces = JSON.parse(readFileSync(new URL('reference/input-traces.json', import.meta.url), 'utf8')) as Record<
  'hover' | 'press',
  { labels: string[]; frames: Frame[] }
>

for (const sequence of ['hover', 'press'] as const) {
  test(`a ${sequence} moves the glass's light as Liquid Glass UI's does, frame by frame`, async ({
    page: p,
    browserName,
  }) => {
    test.skip(browserName !== 'chromium', 'The traces were recorded in Chromium.')
    await open(p)
    const ours: (Frame | null)[] = [await p.evaluate(() => (window as unknown as GlassWindow).glass.values)]
    await p.mouse.move(POINTER.x, POINTER.y)
    await frames(p, sequence === 'hover' ? 1008 : 304, ours)
    if (sequence === 'press') {
      await p.mouse.down()
      await frames(p, 1504, ours)
    }
    const expected = traces[sequence].frames
    expect(ours.length).toBe(expected.length)
    for (const [i, theirs] of expected.entries()) {
      for (const name of ['uLightDir', 'uLightMix', 'uLight']) {
        const mine = ours[i]?.[name] ?? []
        const want = theirs[name] ?? []
        expect(mine.length, `${name} on frame ${i}`).toBe(want.length)
        for (const [k, v] of want.entries())
          expect(Math.abs((mine[k] ?? Number.NaN) - v), `${name}[${k}] on frame ${i}`).toBeLessThan(1e-4)
      }
    }
  })
}
