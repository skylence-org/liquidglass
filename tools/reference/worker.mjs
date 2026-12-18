// Spike: the wave drawn in a Worker, on an OffscreenCanvas, while the main thread is busy. Reported, not promised: the
// sweep itself draws on the main thread (packages/core/src/page-effects/sweep-wave.ts) and keeps doing so.
//
//   node tools/reference/worker.mjs run [outdir]     each engine: can the wave's own renderer (wave-renderer.ts) run in a
//                                                    Worker, and how many frames does it draw in 2 s against the same wave on
//                                                    the main thread, with a main thread that is busy 30 ms of every 50
//   node tools/reference/worker.mjs serve [port]     the same page on http://localhost:<port>/?where=worker|main, to be
//                                                    judged by eye in any browser (the main thread blocks in the same way)
//
// The wave's model and renderer are the ones the sweep uses, bundled with esbuild from packages/core/src/page-effects.
import { createServer } from 'node:http'
import { mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { build } from 'esbuild'
import { chromium, firefox, webkit } from '@playwright/test'

const [mode = 'run', arg] = process.argv.slice(2)
const ROOT = new URL('../..', import.meta.url).pathname.replace(/\/$/, '')
const SIZE = { w: 800, h: 600 }
// Firefox on macOS exits at launch without a home folder of its own (microsoft/playwright#42768, as playwright.config.ts).
const home = join(tmpdir(), 'liquidglass-firefox-home')
mkdirSync(home, { recursive: true })

/** The wave, as a script that runs in a Worker or in the page: draws a vertical wave from the bottom over two pictures. */
const WAVE = `
import { WaveRenderer } from './packages/core/src/page-effects/wave-renderer.ts'
import { defaultStyle, duration, newFront, waveFront, rimLumps } from './packages/core/src/page-effects/wave-model.ts'

/** Runs the wave on a canvas (HTMLCanvasElement or OffscreenCanvas); resolves with how it went. */
export async function run(canvas, pictures, vw, vh, ms) {
  const renderer = new WaveRenderer(canvas, { alpha: true })
  if (!renderer.ok) return { ok: false, why: 'no webgl2 on this canvas' }
  renderer.setScreen(pictures[0], vw, vh, 0, 'content')
  renderer.setScreen(pictures[1], vw, vh, 0, 'revealed')
  const style = defaultStyle('vertical')
  style.palette = { colors: [[255, 80, 80], [255, 200, 60], [80, 160, 255], [200, 120, 255], [255, 80, 80], [255, 200, 60], [80, 160, 255]], ahead: [255, 255, 255], behind: [40, 0, 80] }
  const total = duration(style)
  const front = newFront()
  const src = { x: 24, y: vh - 20, w: vw - 48, h: 40 }
  const dots = { data: new Float32Array(3), count: 0 }
  const start = performance.now()
  let frames = 0
  const times = []
  return await new Promise((resolve) => {
    const step = () => {
      const t = performance.now()
      const p = Math.min(1, (t - start) / ms)
      waveFront(p, src, vw, vh, style, null, front)
      renderer.setSize(vw, vh)
      renderer.setBlur(style.blur)
      renderer.render(front, style, rimLumps(p * total, vw, vh, 0, style.rimPulse), dots, { floor: 0, gain: 1, round: true, same: false, light: false, release: 0 })
      frames++
      times.push(performance.now() - t)
      if (p >= 1) {
        resolve({ ok: true, frames, ms: Math.round(performance.now() - start), drawMs: Number((times.reduce((a, b) => a + b, 0) / times.length).toFixed(2)) })
        return
      }
      const next = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : (f) => setTimeout(f, 16)
      next(step)
    }
    step()
  })
}
`

const worker = await build({
  stdin: {
    contents:
      WAVE +
      `
self.onmessage = async (e) => {
  const { canvas, pictures, vw, vh, ms } = e.data
  try {
    postMessage({ done: await run(canvas, pictures, vw, vh, ms), raf: typeof requestAnimationFrame === 'function' })
  } catch (error) {
    postMessage({ done: { ok: false, why: String(error) } })
  }
}`,
    resolveDir: ROOT,
    sourcefile: 'worker.ts',
    loader: 'ts',
  },
  bundle: true,
  format: 'iife',
  write: false,
})
const page = await build({
  stdin: { contents: WAVE + '\nwindow.waveRun = run', resolveDir: ROOT, sourcefile: 'page.ts', loader: 'ts' },
  bundle: true,
  format: 'iife',
  write: false,
})
const WORKER_JS = worker.outputFiles[0].text
const PAGE_JS = page.outputFiles[0].text

const HTML = `<!doctype html><html><body style="margin:0;background:#fff">
<canvas id="c" width="${SIZE.w}" height="${SIZE.h}" style="width:${SIZE.w}px;height:${SIZE.h}px;display:block"></canvas>
<pre id="out" style="position:fixed;left:8px;top:8px;margin:0;font:12px monospace;background:#fffc;padding:4px"></pre>
<script src="/page.js"></script>
<script>
const q = new URLSearchParams(location.search)
const where = q.get('where') ?? 'worker'
const ms = Number(q.get('ms') ?? 2000)
const out = document.getElementById('out')
const picture = (a, b) => {
  const c = document.createElement('canvas'); c.width = ${SIZE.w}; c.height = ${SIZE.h}
  const x = c.getContext('2d'); const g = x.createLinearGradient(0, 0, c.width, c.height)
  g.addColorStop(0, a); g.addColorStop(1, b); x.fillStyle = g; x.fillRect(0, 0, c.width, c.height)
  x.fillStyle = '#fff'; for (let i = 0; i < c.width; i += 80) x.fillRect(i, 0, 10, c.height)
  return createImageBitmap(c)
}
// The main thread is busy 30 ms of every 50.
if (q.get('busy') !== '0') setInterval(() => { const t = performance.now(); while (performance.now() - t < 30); }, 50)
window.result = null
;(async () => {
  const pictures = [await picture('#e5484d', '#3b82f6'), await picture('#12a594', '#f5d90a')]
  const canvas = document.getElementById('c')
  if (where === 'main') {
    window.result = { where, done: await window.waveRun(canvas, pictures, ${SIZE.w}, ${SIZE.h}, ms) }
  } else {
    const off = canvas.transferControlToOffscreen()
    const w = new Worker('/worker.js')
    const done = await new Promise((resolve) => { w.onmessage = (e) => resolve(e.data); w.onerror = (e) => resolve({ done: { ok: false, why: 'worker error: ' + e.message } }); w.postMessage({ canvas: off, pictures, vw: ${SIZE.w}, vh: ${SIZE.h}, ms }, [off, ...pictures]) })
    window.result = { where, ...done }
  }
  out.textContent = JSON.stringify(window.result)
})()
</script></body></html>`

function serve(port) {
  return new Promise((resolve) => {
    const server = createServer((req, res) => {
      const url = req.url.split('?')[0]
      const types = {
        '/': ['text/html', HTML],
        '/page.js': ['text/javascript', PAGE_JS],
        '/worker.js': ['text/javascript', WORKER_JS],
      }
      const hit = types[url]
      if (!hit) return void res.writeHead(404).end()
      res.writeHead(200, { 'content-type': hit[0] }).end(hit[1])
    })
    server.listen(port, () => resolve(server))
  })
}

if (mode === 'serve') {
  await serve(Number(arg ?? 5298))
  console.log(
    'open http://localhost:' +
      (arg ?? 5298) +
      '/?where=worker or ?where=main (&busy=0 for an idle main thread, &ms= for the length)',
  )
} else {
  const outdir = arg ?? '/tmp/i51-sweep_worker'
  mkdirSync(outdir, { recursive: true })
  const server = await serve(5298)
  const report = {}
  for (const [name, type] of [
    ['chromium', chromium],
    ['firefox', firefox],
    ['webkit', webkit],
  ]) {
    const browser = await type.launch(name === 'firefox' ? { env: { ...process.env, CFFIXED_USER_HOME: home } } : {})
    report[name] = {}
    for (const where of ['worker', 'main']) {
      const p = await browser.newPage({ viewport: { width: SIZE.w, height: SIZE.h } })
      const errors = []
      p.on('pageerror', (e) => errors.push(e.message))
      await p.goto('http://localhost:5298/?where=' + where + '&ms=2000')
      // A picture of the page at three moments of the wave; a size under 20 kB is a page with nothing drawn on it.
      const shots = []
      for (const at of [500, 1000, 1500]) {
        await p.waitForTimeout(at === 500 ? 500 : 500)
        const shot = await p.screenshot({ path: outdir + '/' + name + '-' + where + '-' + at + '.png' })
        shots.push(shot.length)
      }
      try {
        await p.waitForFunction(() => window.result !== null, undefined, { timeout: 20_000 })
        const r = await p.evaluate(() => window.result)
        report[name][where] = { ...r.done, raf: r.raf, shotBytes: shots, errors }
      } catch (e) {
        report[name][where] = { ok: false, why: 'no result: ' + String(e).slice(0, 80), errors }
      }
      await p.close()
    }
    await browser.close()
  }
  server.close()
  writeFileSync(outdir + '/worker.json', JSON.stringify(report, null, 2))
  console.log(JSON.stringify(report, null, 2))
}
