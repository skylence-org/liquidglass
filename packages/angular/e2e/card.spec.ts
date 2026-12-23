import { statSync } from 'node:fs'
import { relative } from 'node:path'
import { fileURLToPath } from 'node:url'

import { expect, test, type Page } from '@playwright/test'

import { skipDraws } from '../../core/e2e/skip-draws.ts'

// GlassCard from the built package (dist), in an Angular app on a plain page: the page loads
// Angular and liquidglass as ES modules through an import map, as built, and the glass draws over
// a canvas. The package is partially compiled (as every Angular library is); an app's build links
// it ahead of time, and here, with no build, Angular's compiler on the page links it when it loads.
// Clock-driven like button.spec.ts: once the glass has drawn, the page's clock stands still and the
// test moves it on.
const ORIGIN = 'https://liquidglass.test'

// The binding's card logic does not differ by engine: these run in Chromium only, which saves the CI
// minutes of two more engines.
test.skip(({ browserName }) => browserName !== 'chromium', "Chromium only: the card glass is core's in every engine")

/** Where a module is, as a path on the test origin. */
const served = (path: string): string => `/m/${relative(process.cwd(), path)}`
const resolved = (specifier: string): string => served(fileURLToPath(import.meta.resolve(specifier)))

/** The modules the app imports by name, and those that Angular imports in turn. */
const imports = {
  ...Object.fromEntries(
    [
      '@angular/core',
      '@angular/core/primitives/di',
      '@angular/core/primitives/signals',
      '@angular/common',
      '@angular/common/http',
      '@angular/compiler',
      '@angular/forms',
      '@angular/platform-browser',
    ].map((name) => [name, resolved(name)]),
  ),
  // RxJS's export map sends Node to CommonJS; the page takes its ES build.
  rxjs: served('node_modules/rxjs/dist/esm/index.js'),
  'rxjs/operators': served('node_modules/rxjs/dist/esm/operators/index.js'),
  // RxJS's ES build imports TypeScript's helpers.
  tslib: served('node_modules/tslib/tslib.es6.mjs'),
  '@skylence-ai/liquidglass': served('packages/core/dist/index.mjs'),
  '@skylence-ai/liquidglass-angular': served('packages/angular/dist/fesm2022/skylence-ai-liquidglass-angular.mjs'),
}

/** The file a module request names. RxJS's ES build leaves out file extensions, which a bundler fills in: so does this. */
function file(url: string): string {
  const path = decodeURIComponent(new URL(url).pathname.slice('/m/'.length))
  return (
    [path, `${path}.js`, `${path}/index.js`].find((p) => statSync(p, { throwIfNoEntry: false })?.isFile() === true) ??
    path
  )
}

/** The four-colour scene and an Angular app with a GlassCard over it, given the scene as its backdrop. */
async function mount(page: Page): Promise<string[]> {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.clock.install()
  await skipDraws(page)
  await page.route(`${ORIGIN}/m/**`, (route) =>
    route.fulfill({ path: file(route.request().url()), contentType: 'text/javascript' }),
  )
  await page.route(`${ORIGIN}/glass.css`, (route) =>
    route.fulfill({ path: 'packages/core/glass.css', contentType: 'text/css' }),
  )
  await page.route(`${ORIGIN}/`, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><html style="background:#fff"><head><link rel="stylesheet" href="/glass.css">
<script type="importmap">${JSON.stringify({ imports })}</script></head>
<body style="margin:0;background:#fff;font-family:Arial,sans-serif">
<canvas id="scene" width="400" height="400" style="position:absolute;left:0;top:0;width:400px;height:400px"></canvas>
<app-root></app-root>
<script type="module">
  import '@angular/compiler'
  import { Component, provideZonelessChangeDetection } from '@angular/core'
  import { bootstrapApplication } from '@angular/platform-browser'
  import { GlassCard } from '@skylence-ai/liquidglass-angular'
  const scene = document.getElementById('scene')
  const ctx = scene.getContext('2d')
  for (const [x, y, c] of [[0, 0, '#ff0000'], [200, 0, '#00ff00'], [0, 200, '#0000ff'], [200, 200, '#ffff00']]) {
    ctx.fillStyle = c
    ctx.fillRect(x, y, 200, 200)
  }
  const App = Component({
    selector: 'app-root',
    imports: [GlassCard],
    template: '<div lgGlassCard id="b" [backdrop]="scene" style="position:absolute;left:80px;top:160px;width:240px;height:160px">Istanbul</div>',
  })(class { scene = scene })
  await bootstrapApplication(App, { providers: [provideZonelessChangeDetection()] })
  document.body.dataset.ready = ''
</script></body></html>`,
    }),
  )
  await page.setViewportSize({ width: 800, height: 600 })
  await page.goto(`${ORIGIN}/`)
  await page.waitForSelector('body[data-ready]', { state: 'attached' })
  return errors
}

const scaleOf = (page: Page): Promise<number> =>
  page.evaluate(() => Number(document.querySelector<HTMLElement>('#b')?.style.scale ?? '') || 1)

test('the built GlassCard draws card glass on the webgl2 tier over its backdrop and stays still under a hover', async ({
  page,
}) => {
  const errors = await mount(page)
  const c = page.locator('#b')
  expect(await c.evaluate((e) => [e.tagName, e.dataset['glass'], e.dataset['glassCard'], e.textContent])).toEqual([
    'DIV',
    '',
    '',
    'Istanbul',
  ])
  await page.waitForFunction(() => document.querySelector<HTMLElement>('#b')?.dataset['glassTier'] === 'webgl2', null, {
    timeout: 30_000,
  })
  expect(await c.evaluate((e) => e.querySelectorAll('canvas[data-glass-canvas]').length)).toBe(1)
  expect(await c.evaluate((e) => e.dataset['glassTone'])).toBe('light')
  const now = await page.evaluate(() => Date.now())
  await page.clock.pauseAt(now + 1000)
  const box = await c.boundingBox()
  if (box === null) throw new Error('no box')
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.clock.runFor(2500)
  // Not interactive: no swell.
  expect(await scaleOf(page)).toBe(1)
  await page.mouse.move(600, 500)
  await page.clock.runFor(3000)
  expect(await scaleOf(page)).toBe(1)
  expect(errors).toEqual([])
})
