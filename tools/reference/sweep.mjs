// Compares the sweep with Liquid Glass UI's (glass-sweep.ts): the same page turned behind a wave on each,
// with the same numbers, pictures at fixed times after the wave starts, and the values the wave is drawn with.
//
//   node tools/reference/sweep.mjs pictures [outdir]   a picture each at fixed times of the wave, and what differs
//   node tools/reference/sweep.mjs trace [outdir]      the wave's uniforms, frame by frame, from each page
//
// theirs: glass-sweep.ts bundled from tools/reference/harness/src/kit (engine.ts, dom-snapshot.ts, glass-gather.ts,
//         glass-wave-model.ts, glass-wave-renderer.ts and glass-sweep.ts of bilalgursen/liquid-glass at ce60ac1,
//         copied as the README says; KIT= names another folder).
// ours:   sweepPage from packages/core/dist (npm run build first).
// The new page differs from the old by colours (custom properties) and a dark background, which both pictures of a page
// can paint (dom-snapshot paints no CSS filter). Both pages are the same markup, 800 x 600, in Playwright's Chromium, real time: a view transition and a wave
// are not led by a clock the harness could hold, so the pictures are taken at fixed times after the wave's first
// draw and each is read with the wave's own values at that moment. No pixel-identity is promised: where the
// pictures of the page itself differ (html-in-canvas against dom-snapshot) so do the pictures of the wave.
import { mkdirSync, writeFileSync } from 'node:fs'
import { build } from 'esbuild'
import { chromium } from 'playwright'

const [mode = 'pictures', outdir = '/tmp/i51-sweep_compare'] = process.argv.slice(2)
const ROOT = new URL('../..', import.meta.url).pathname.replace(/\/$/, '')
const KIT = process.env.KIT ?? ROOT + '/tools/reference/harness/src/kit'
const ORIGIN = 'https://liquidglass.test'
const POINT = { x: 400, y: 300 }
/** The turn: short, so that a run is a few seconds; the same for both. */
const TUNE = { gather: 400, snap: 300, run: 1400, release: 300 }
const FROMS = (process.env.FROM ?? 'top,center').split(',')
mkdirSync(outdir, { recursive: true })

const SCENE = `<body style="margin:0;background:#fff;font:16px/1.4 sans-serif;height:600px;overflow:hidden">
  <style>body[data-turned]{background:#0e1116;color:#fff;--a:#2dd4bf;--b:#f97316;--c:#ec4899;--d:#38bdf8}</style>
  <h1 style="position:absolute;left:30px;top:24px;margin:0;font-size:32px">A page that turns</h1>
  <div class="box" style="position:absolute;left:30px;top:90px;width:300px;height:180px;background:var(--a,#e5484d)"></div>
  <div class="box" style="position:absolute;left:350px;top:90px;width:200px;height:180px;background:var(--b,#3b82f6)"></div>
  <div class="box" style="position:absolute;left:570px;top:90px;width:200px;height:180px;background:var(--c,#12a594)"></div>
  <p style="position:absolute;left:30px;top:300px;width:340px;margin:0">The page turns behind a wave. Every colour here is a flat box or a line of text, so that an edge that moves shows.</p>
  <div class="box" style="position:absolute;left:420px;top:300px;width:350px;height:20px;background:#000"></div>
  <div class="box" style="position:absolute;left:420px;top:340px;width:350px;height:140px;background:repeating-linear-gradient(90deg,#111 0 14px,#fff 14px 28px)"></div>
  <div class="box" style="position:absolute;left:30px;top:420px;width:340px;height:140px;background:var(--d,#f5d90a)"></div>
  <div class="box" style="position:absolute;left:420px;top:500px;width:350px;height:60px;background:#7c3aed;color:#fff;padding:18px;box-sizing:border-box">Turn</div>
`

const bundled = await build({
  stdin: { contents: "export * from './glass-sweep.ts'", resolveDir: KIT, sourcefile: 'theirs.ts', loader: 'ts' },
  bundle: true,
  format: 'iife',
  globalName: 'theirs',
  write: false,
})
const THEIRS = bundled.outputFiles[0].text

/** The wave's draws: every draw of the program that has uF (the wave's uniform array), with its time and values. */
const RECORD = () => {
  const names = new WeakMap()
  const programs = new Map()
  let current = null
  window.__draws = []
  const P = WebGL2RenderingContext.prototype
  const gul = P.getUniformLocation
  P.getUniformLocation = function (program, name) {
    const loc = gul.call(this, program, name)
    if (loc) names.set(loc, { program, name })
    return loc
  }
  const use = P.useProgram
  P.useProgram = function (program) {
    current = program
    return use.call(this, program)
  }
  for (const fn of ['uniform1f', 'uniform2f', 'uniform1fv']) {
    const orig = P[fn]
    P[fn] = function (loc, ...v) {
      const n = loc && names.get(loc)
      if (n) {
        if (!programs.has(n.program)) programs.set(n.program, {})
        programs.get(n.program)[n.name] = v.map((x) => (typeof x === 'object' ? Array.from(x) : x)).flat()
      }
      return orig.call(this, loc, ...v)
    }
  }
  const draw = P.drawArrays
  P.drawArrays = function (...args) {
    const values = programs.get(current)
    if (values && 'uF' in values) window.__draws.push({ t: performance.now(), values: structuredClone(values) })
    return draw.apply(this, args)
  }
}

async function load(browser, who) {
  const page = await browser.newPage({ viewport: { width: 800, height: 600 } })
  await page.addInitScript(RECORD)
  if (who === 'ours' && process.env.SNAPSHOT === '1')
    await page.addInitScript(() => {
      Reflect.deleteProperty(CanvasRenderingContext2D.prototype, 'drawElementImage')
    })
  if (who === 'theirs') {
    await page.route(ORIGIN + '/theirs.js', (r) => r.fulfill({ body: THEIRS, contentType: 'text/javascript' }))
    await page.route(ORIGIN + '/', (r) =>
      r.fulfill({
        contentType: 'text/html',
        body: `<!doctype html><html><head></head>${SCENE}<script src="/theirs.js"></script></body></html>`,
      }),
    )
  } else {
    for (const [path, file] of [
      ['/index.mjs', 'packages/core/dist/index.mjs'],
      ['/page-picture/index.mjs', 'packages/core/dist/page-picture/index.mjs'],
      ['/page-effects/index.mjs', 'packages/core/dist/page-effects/index.mjs'],
    ])
      await page.route(ORIGIN + path, (r) => r.fulfill({ path: ROOT + '/' + file, contentType: 'text/javascript' }))
    // (The page picture's painter is a chunk of its own: dom-snapshot-<hash>.mjs.)
    await page.route(ORIGIN + '/dom-snapshot-*.mjs', (r) =>
      r.fulfill({
        path: ROOT + '/packages/core/dist/' + new URL(r.request().url()).pathname.slice(1),
        contentType: 'text/javascript',
      }),
    )
    await page.route(ORIGIN + '/', (r) =>
      r.fulfill({
        contentType: 'text/html',
        body: `<!doctype html><html><head></head>${SCENE}<script type="module">
  import * as fx from '/page-effects/index.mjs'
  window.theirs = fx
</script></body></html>`,
      }),
    )
  }
  await page.goto(ORIGIN + '/')
  await page.waitForFunction(() => window.theirs !== undefined)
  return page
}

/** Starts the turn; resolves with whether it played. */
const start = (page, from) =>
  page.evaluate(
    ([point, tune, from]) =>
      window.theirs.sweepPage({
        at: point,
        from,
        colors: null,
        tune,
        work: Promise.resolve(),
        change: () => {
          document.body.dataset.turned = ''
        },
      }),
    [POINT, TUNE, from],
  )

const firstDraw = (page) => page.waitForFunction(() => window.__draws.length > 0, undefined, { timeout: 20_000 })

async function diff(page, a, b) {
  return page.evaluate(
    async ([a, b]) => {
      const load = async (b64) => {
        const img = await createImageBitmap(
          new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], { type: 'image/png' }),
        )
        const c = new OffscreenCanvas(img.width, img.height)
        const x = c.getContext('2d')
        x.drawImage(img, 0, 0)
        return x.getImageData(0, 0, img.width, img.height)
      }
      const [A, B] = [await load(a), await load(b)]
      let max = 0
      let sum = 0
      let over16 = 0
      for (let i = 0; i < A.data.length; i += 4)
        for (let k = 0; k < 3; k++) {
          const d = Math.abs(A.data[i + k] - B.data[i + k])
          max = Math.max(max, d)
          sum += d
          if (d > 16) over16++
        }
      return {
        mean: Number((sum / ((A.data.length / 4) * 3)).toFixed(3)),
        max,
        share16: Number((over16 / ((A.data.length / 4) * 3)).toFixed(4)),
      }
    },
    [a.toString('base64'), b.toString('base64')],
  )
}

const browser = await chromium.launch()
if (mode === 'pictures') {
  const scratch = await browser.newPage()
  const results = []
  for (const from of FROMS)
    for (const at of [200, 500, 800, 1100]) {
      const shots = {}
      for (const who of ['theirs', 'ours']) {
        const page = await load(browser, who)
        if (who === 'theirs') shots.base = await page.screenshot()
        if (!(await start(page, from))) throw new Error(who + ': nothing played')
        await firstDraw(page)
        const t0 = await page.evaluate(() => window.__draws[0].t)
        await page.waitForFunction((t) => performance.now() >= t, t0 + at)
        const asked = await page.evaluate(() => performance.now())
        shots[who] = await page.screenshot()
        // The wave's own clock at that moment: the last draw before the picture was asked for.
        shots[who + 'At'] = await page.evaluate((asked) => {
          const d = window.__draws.filter((x) => x.t <= asked).at(-1)
          return d ? { sinceFirstDraw: d.t - window.__draws[0].t, uF: d.values.uF } : null
        }, asked)
        writeFileSync(outdir + '/' + from + '-' + at + '-' + who + '.png', shots[who])
        await page.close()
      }
      const against = await diff(scratch, shots.theirs, shots.ours)
      const wave = {}
      if (shots.theirsAt && shots.oursAt) {
        wave.sinceFirstDraw = {
          theirs: Math.round(shots.theirsAt.sinceFirstDraw),
          ours: Math.round(shots.oursAt.sinceFirstDraw),
        }
        wave.uFWorstDiff = Math.max(...shots.theirsAt.uF.map((v, i) => Math.abs(v - shots.oursAt.uF[i])))
      }
      results.push({ from, at, oursVsTheirs: against, wave })
      console.log(JSON.stringify(results.at(-1)))
    }
  writeFileSync(outdir + '/pictures.json', JSON.stringify(results, null, 2))
} else {
  const summary = {}
  for (const from of FROMS) {
    const series = {}
    for (const who of ['theirs', 'ours']) {
      const page = await load(browser, who)
      if (!(await start(page, from))) throw new Error(who + ': nothing played')
      await firstDraw(page)
      // Until the wave has been quiet for a while.
      await page.waitForFunction(
        () => window.__draws.length > 0 && performance.now() - window.__draws.at(-1).t > 600,
        undefined,
        { timeout: 30_000, polling: 100 },
      )
      const draws = await page.evaluate(() => window.__draws)
      series[who] = draws.map((d) => ({ t: d.t, uF: d.values.uF }))
      await page.close()
    }
    const len = (s) => s.at(-1).t - s[0].t
    const at = (s, t, i) => {
      const t0 = s[0].t
      const k = s.findIndex((f) => f.t - t0 >= t)
      if (k <= 0) return k === 0 ? s[0].uF[i] : s.at(-1).uF[i]
      const [p, q] = [s[k - 1], s[k]]
      return p.uF[i] + (q.uF[i] - p.uF[i]) * ((t - (p.t - t0)) / (q.t - p.t))
    }
    const end = Math.min(len(series.theirs), len(series.ours))
    const n = series.theirs[0].uF.length
    const worst = Array.from({ length: n }, (_, i) => {
      let w = { diff: 0, t: 0 }
      for (let t = 0; t <= end; t += 10) {
        const d = Math.abs(at(series.theirs, t, i) - at(series.ours, t, i))
        if (d > w.diff)
          w = { diff: Number(d.toFixed(4)), t, theirs: at(series.theirs, t, i), ours: at(series.ours, t, i) }
      }
      return w
    })
    // Ours read shifted by the offset in -34..34 ms that brings the curves closest (the first frames are not on one instant).
    let aligned = null
    for (let shift = -34; shift <= 34; shift += 1) {
      const left = Array.from({ length: n }, (_, i) => {
        let m = 0
        for (let t = 40; t <= end - 40; t += 10)
          m = Math.max(m, Math.abs(at(series.theirs, t, i) - at(series.ours, t + shift, i)))
        return Number(m.toFixed(4))
      })
      const score = left.reduce((a, b) => a + b, 0)
      if (aligned === null || score < aligned.score) aligned = { shift, score: Number(score.toFixed(3)), left }
    }
    summary[from] = {
      frames: { theirs: series.theirs.length, ours: series.ours.length },
      drawnMs: { theirs: Math.round(len(series.theirs)), ours: Math.round(len(series.ours)) },
      uFWorstDiffUnaligned: worst.map((w) => w.diff),
      aligned: { shift: aligned.shift, uFWorstDiffLeft: aligned.left },
    }
    writeFileSync(outdir + '/trace-' + from + '.json', JSON.stringify({ series }, null, 2))
  }
  writeFileSync(outdir + '/trace.json', JSON.stringify(summary, null, 2))
  console.log(JSON.stringify(summary, null, 2))
}
await browser.close()
