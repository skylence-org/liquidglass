// Compares the page lean with Liquid Glass UI's (glass-gather.ts): pictures of the same page, led by
// the same values, and the values each draws a gather with over time.
//
//   node tools/reference/lean.mjs pictures [outdir]   one picture a case from each page, and what differs
//   node tools/reference/lean.mjs trace [outdir]      a gather's uniforms, frame by frame, from each page
//
// theirs: glass-gather.ts bundled from tools/reference/harness/src/kit (engine.ts, dom-snapshot.ts and
//         glass-gather.ts of bilalgursen/liquid-glass at ce60ac1, copied as the README says; KIT= names another folder).
// ours:   leanPage / gatherPage from packages/core/dist (npm run build first).
// Both pages are the same markup, 800 x 600, in Playwright's Chromium. Pictures: the lean is led by
// its caller (leanPage's lean and ripple), so no clock is involved; the diff is over the whole page.
import { mkdirSync, writeFileSync } from 'node:fs'
import { build } from 'esbuild'
import { chromium } from 'playwright'

const [mode = 'pictures', outdir = '/tmp/i51-lean_compare'] = process.argv.slice(2)
const ROOT = new URL('../..', import.meta.url).pathname.replace(/\/$/, '')
const KIT = process.env.KIT ?? ROOT + '/tools/reference/harness/src/kit'
const ORIGIN = 'https://liquidglass.test'
const POINT = { x: 400, y: 300 }
mkdirSync(outdir, { recursive: true })

const SCENE = `<body style="margin:0;background:#fff;font:16px/1.4 sans-serif;height:600px;overflow:hidden">
  <h1 style="position:absolute;left:30px;top:24px;margin:0;font-size:32px">A page that leans</h1>
  <div style="position:absolute;left:30px;top:90px;width:300px;height:180px;background:#e5484d"></div>
  <div style="position:absolute;left:350px;top:90px;width:200px;height:180px;background:#3b82f6"></div>
  <div style="position:absolute;left:570px;top:90px;width:200px;height:180px;background:#12a594"></div>
  <p style="position:absolute;left:30px;top:300px;width:340px;margin:0">The page leans in towards a point and ripples. Every colour here is a flat box or a line of text, so that an edge that moves shows.</p>
  <div style="position:absolute;left:420px;top:300px;width:350px;height:20px;background:#000"></div>
  <div style="position:absolute;left:420px;top:340px;width:350px;height:140px;background:repeating-linear-gradient(90deg,#111 0 14px,#fff 14px 28px)"></div>
  <div style="position:absolute;left:30px;top:420px;width:340px;height:140px;background:#f5d90a"></div>
  <div style="position:absolute;left:420px;top:500px;width:350px;height:60px;background:#7c3aed;color:#fff;padding:18px;box-sizing:border-box">Lean</div>
`

const bundled = await build({
  stdin: { contents: "export * from './glass-gather.ts'", resolveDir: KIT, sourcefile: 'theirs.ts', loader: 'ts' },
  bundle: true,
  format: 'iife',
  globalName: 'theirs',
  write: false,
})
const THEIRS = bundled.outputFiles[0].text

/** Every uniform a lean's program is given, by name, kept for each draw (the programs with uGather). */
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
  for (const fn of ['uniform1f', 'uniform2f', 'uniform4f']) {
    const orig = P[fn]
    P[fn] = function (loc, ...v) {
      const n = loc && names.get(loc)
      if (n) {
        if (!programs.has(n.program)) programs.set(n.program, {})
        programs.get(n.program)[n.name] = v
      }
      return orig.call(this, loc, ...v)
    }
  }
  const draw = P.drawArrays
  P.drawArrays = function (...args) {
    const values = programs.get(current)
    if (values && 'uGather' in values) window.__draws.push({ t: performance.now(), values: structuredClone(values) })
    return draw.apply(this, args)
  }
}

async function load(browser, who, options = {}) {
  const page = await browser.newPage({ viewport: { width: 800, height: 600 }, ...options })
  await page.addInitScript(RECORD)
  // SNAPSHOT=1: ours paints the picture with dom-snapshot too (no html-in-canvas), as theirs always does.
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

const CASES = [
  ['lean-1', { span: 420 }, 1, 1, 0, 0],
  ['lean-2', { span: 420 }, 2, 1, 0, 0],
  ['lean-half-ripple', { span: 420 }, 0.6, 0.6, 0.5, 1],
  ['ripple-near', { span: 420 }, 0, 0, 0.3, 1],
  ['ripple-far-faint', { span: 420 }, 0, 0, 0.8, 0.5],
  ['lean-1-span-240', { span: 240 }, 1, 1, 0, 0],
]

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
      let over2 = 0
      let over16 = 0
      for (let i = 0; i < A.data.length; i += 4)
        for (let k = 0; k < 3; k++) {
          const d = Math.abs(A.data[i + k] - B.data[i + k])
          max = Math.max(max, d)
          sum += d
          if (d > 2) over2++
          if (d > 16) over16++
        }
      return { max, mean: sum / ((A.data.length / 4) * 3), over2, over16 }
    },
    [a.toString('base64'), b.toString('base64')],
  )
}

const browser = await chromium.launch()
if (mode === 'pictures') {
  const scratch = await browser.newPage()
  const results = []
  for (const [name, options, lean, haze, along, strength] of CASES) {
    const shots = {}
    for (const who of ['theirs', 'ours']) {
      const page = await load(browser, who)
      if (who === 'theirs') shots.base = await page.screenshot()
      await page.evaluate(
        async ([point, options, lean, haze, along, strength]) => {
          const made = window.theirs.leanPage(point, options)
          if (made === null) throw new Error('no lean')
          // Theirs has no `ready`: its picture is in at once.
          await made.ready
          made.lean(lean, haze)
          made.ripple(along, strength)
        },
        [POINT, options, lean, haze, along, strength],
      )
      // A few frames, and the picture of the page that a retake may bring.
      await page.waitForTimeout(900)
      shots[who] = await page.screenshot()
      shots[who + 'Uniforms'] = await page.evaluate(() => window.__draws.at(-1)?.values ?? null)
      writeFileSync(outdir + '/' + name + '-' + who + '.png', shots[who])
      await page.close()
    }
    const effect = await diff(scratch, shots.base, shots.theirs)
    const against = await diff(scratch, shots.theirs, shots.ours)
    const differing = {}
    for (const [key, value] of Object.entries(shots.theirsUniforms ?? {}))
      if (JSON.stringify(value) !== JSON.stringify(shots.oursUniforms?.[key]))
        differing[key] = { theirs: value, ours: shots.oursUniforms?.[key] }
    results.push({
      name,
      theirsMovesPage: { over2: effect.over2, max: effect.max },
      oursVsTheirs: against,
      uniformsDiffering: differing,
    })
    console.log(JSON.stringify(results.at(-1)))
  }
  writeFileSync(outdir + '/pictures.json', JSON.stringify(results, null, 2))
} else {
  const series = {}
  for (const who of ['theirs', 'ours']) {
    const page = await load(browser, who)
    await page.evaluate((point) => {
      const stop = window.theirs.gatherPage(point, { span: 420 })
      if (stop === null) throw new Error('no gather')
    }, POINT)
    await page.waitForTimeout(3000)
    const draws = await page.evaluate(() => window.__draws)
    series[who] = draws.map((d) => ({
      t: d.t,
      ...Object.fromEntries(['uGather', 'uHaze', 'uFront', 'uRing'].map((n) => [n, d.values[n][0]])),
    }))
    await page.close()
  }
  // Each series from its own first draw; read at every 10 ms by linear interpolation.
  const at = (s, t, name) => {
    const t0 = s[0].t
    const i = s.findIndex((f) => f.t - t0 >= t)
    if (i <= 0) return i === 0 ? s[0][name] : s.at(-1)[name]
    const [p, q] = [s[i - 1], s[i]]
    const k = (t - (p.t - t0)) / (q.t - p.t)
    return p[name] + (q[name] - p[name]) * k
  }
  const end = Math.min(...Object.values(series).map((s) => s.at(-1).t - s[0].t))
  const worst = {}
  for (const name of ['uGather', 'uHaze', 'uFront', 'uRing'])
    for (let t = 0; t <= end; t += 10) {
      const d = Math.abs(at(series.theirs, t, name) - at(series.ours, t, name))
      if (!(name in worst) || d > worst[name].diff)
        worst[name] = { diff: d, t, theirs: at(series.theirs, t, name), ours: at(series.ours, t, name) }
    }
  // The two pages' first frames are not on the same instant (frames are 16 ms apart): ours is read
  // shifted by the offset in -17..17 ms that makes the curves closest, and the worst left is reported.
  let aligned = null
  for (let shift = -17; shift <= 17; shift += 0.5) {
    const left = {}
    for (const name of ['uGather', 'uHaze', 'uFront', 'uRing'])
      for (let t = 20; t <= end - 20; t += 10) {
        const d = Math.abs(at(series.theirs, t, name) - at(series.ours, t + shift, name))
        left[name] = Math.max(left[name] ?? 0, d)
      }
    const score = left.uGather + left.uRing + left.uFront / 483
    if (aligned === null || score < aligned.score) aligned = { shift, score, left }
  }
  const summary = {
    frames: { theirs: series.theirs.length, ours: series.ours.length },
    lasts: { theirs: series.theirs.at(-1).t - series.theirs[0].t, ours: series.ours.at(-1).t - series.ours[0].t },
    range: { uGather: [0, 1], uHaze: [0, 1], uFront: [0, 483], uRing: [0, 1] },
    worst,
    aligned,
  }
  writeFileSync(outdir + '/trace.json', JSON.stringify({ summary, series }, null, 2))
  console.log(JSON.stringify(summary, null, 2))
}
await browser.close()
