import type { Page } from '@playwright/test'

/**
 * A page for the page effects export (leanPage, gatherPage): 800 × 600, black left of x = 500 and
 * white right of it (a vertical edge the lean moves), a glass over a four-colour canvas well away from the lean's field (span 200 around 400, 300),
 * and `window.fx`: the export's functions, with a counter of the WebGL2 contexts the page is given.
 */
const ORIGIN = 'https://liquidglass.test'

const BODY = `<body style="margin:0;background:#fff;height:600px;overflow:hidden">
  <div id="dark" style="position:absolute;left:0;top:0;width:500px;height:600px;background:#000"></div>
  <canvas id="scene" width="120" height="120" style="position:absolute;left:640px;top:440px;width:120px;height:120px"></canvas>
  <div id="glass" data-glass style="position:absolute;left:640px;top:440px;width:120px;height:120px;--glass-blur:0px;--glass-tint:transparent;--glass-shadow:none"></div>
  <script type="module">
    import * as lg from '/index.mjs'
    import * as fx from '/page-effects/index.mjs'
    const ctx = document.getElementById('scene').getContext('2d')
    for (const [x, y, colour] of [[0, 0, '#ff0000'], [60, 0, '#00ff00'], [0, 60, '#0000ff'], [60, 60, '#ffff00']]) {
      ctx.fillStyle = colour
      ctx.fillRect(x, y, 60, 60)
    }
    window.lg = lg
    window.fx = fx
    document.body.dataset.ready = ''
  </script>
</body>`

type Lg = typeof import('../src/index.ts')
type Fx = typeof import('../src/page-effects/index.ts')
export type EffectsWindow = Window & {
  lg: Lg
  fx: Fx
  contexts: number
  gl?: WebGL2RenderingContext
  lean?: ReturnType<Fx['leanPage']>
  glass?: ReturnType<Lg['createGlass']>
}

/** Loads the test page. `snapshot` takes html-in-canvas away, so that every engine paints with dom-snapshot. */
export async function mountEffects(page: Page, snapshot = false): Promise<void> {
  await page.addInitScript((snap) => {
    const w = window as unknown as EffectsWindow
    w.contexts = 0
    if (snap) Reflect.deleteProperty(CanvasRenderingContext2D.prototype, 'drawElementImage')
    // Counts the WebGL2 contexts the page is given (the renderer's surface is an OffscreenCanvas where there is one).
    for (const type of [HTMLCanvasElement, OffscreenCanvas]) {
      const proto = type.prototype as { getContext: (this: unknown, ...args: unknown[]) => unknown }
      const original = proto.getContext
      proto.getContext = function (this: unknown, ...args: unknown[]) {
        const context = original.apply(this, args)
        if (args[0] === 'webgl2' && context !== null) {
          w.contexts++
          w.gl = context as WebGL2RenderingContext
        }
        return context
      }
    }
  }, snapshot)
  const serve = async (path: string, file: string, type: string): Promise<void> => {
    await page.route(`${ORIGIN}${path}`, (route) => route.fulfill({ path: file, contentType: type }))
  }
  await serve('/index.mjs', 'packages/core/dist/index.mjs', 'text/javascript')
  await serve('/page-picture/index.mjs', 'packages/core/dist/page-picture/index.mjs', 'text/javascript')
  await serve('/page-effects/index.mjs', 'packages/core/dist/page-effects/index.mjs', 'text/javascript')
  await serve('/glass.css', 'packages/core/glass.css', 'text/css')
  // (The page picture's painter is a chunk of its own, shared with the core: dom-snapshot-<hash>.mjs.)
  await page.route(`${ORIGIN}/dom-snapshot-*.mjs`, (route) =>
    route.fulfill({
      path: `packages/core/dist/${new URL(route.request().url()).pathname.slice(1)}`,
      contentType: 'text/javascript',
    }),
  )
  await page.route(`${ORIGIN}/`, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><html><head><link rel="stylesheet" href="/glass.css"></head>${BODY}</html>`,
    }),
  )
  await page.goto(`${ORIGIN}/`)
  await page.waitForSelector('body[data-ready]', { state: 'attached' })
}
