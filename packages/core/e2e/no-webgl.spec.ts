import { expect, test, type Page } from '@playwright/test'

// Switch, slider and checkbox in a browser started with WebGL off (their #112: theirs draw nothing there). The specs of
// each take getContext away from the page; here the browser itself has none to give. Chromium alone has such switches.
// (--disable-webgl takes it from a canvas of the page only: an OffscreenCanvas, which the glass is drawn on, still has it
// for as long as there is a GPU, or software standing in for one.)
test.use({
  launchOptions: { args: ['--disable-webgl', '--disable-webgl2', '--disable-gpu', '--disable-software-rasterizer'] },
})
test.skip(({ browserName }) => browserName !== 'chromium', 'only Chromium is started without WebGL')

const ORIGIN = 'https://liquidglass.test'

const BODY = `
<span id="switch" style="position:absolute;left:100px;top:100px"><input type="checkbox" aria-label="Wi-Fi"></span>
<span id="slider" style="position:absolute;left:100px;top:160px;width:320px"><input type="range" value="50" aria-label="Volume"></span>
<span id="checkbox" style="position:absolute;left:100px;top:240px"><input type="checkbox" aria-label="Remember me"></span>
<script type="module">
  import { createCheckbox, createSlider, createSwitch } from '/core.mjs'
  createSwitch(document.getElementById('switch'))
  createSlider(document.getElementById('slider'))
  createCheckbox(document.getElementById('checkbox'))
  document.body.dataset.ready = ''
</script>`

async function open(p: Page): Promise<void> {
  await p.route(`${ORIGIN}/glass.css`, (route) =>
    route.fulfill({ path: 'packages/core/glass.css', contentType: 'text/css' }),
  )
  await p.route(`${ORIGIN}/core.mjs`, (route) =>
    route.fulfill({ path: 'packages/core/dist/index.mjs', contentType: 'text/javascript' }),
  )
  await p.route(`${ORIGIN}/`, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><html><head><link rel="stylesheet" href="/glass.css"></head><body style="margin:0;background:#fff">${BODY}</body></html>`,
    }),
  )
  // (Reduced motion: the css tier's transitions are over at once, so a colour is read as it ends.)
  await p.emulateMedia({ reducedMotion: 'reduce' })
  await p.goto(`${ORIGIN}/`)
  await p.waitForSelector('body[data-ready]', { state: 'attached' })
}

/** The colour of the page at a point. */
async function pixel(p: Page, x: number, y: number): Promise<number[]> {
  const png = await p.screenshot({ clip: { x, y, width: 1, height: 1 }, scale: 'css' })
  return p.evaluate(
    async (bytes) => {
      const image = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: 'image/png' }))
      const ctx = new OffscreenCanvas(1, 1).getContext('2d')
      ctx?.drawImage(image, 0, 0)
      return [...(ctx?.getImageData(0, 0, 1, 1).data ?? [])].slice(0, 3)
    },
    [...png],
  )
}

const TRACK = [198, 197, 201]
const BLUE = [50, 145, 255]
const WHITE = [255, 255, 255]

test.beforeEach(async ({ page: p }) => {
  await open(p)
  const contexts = await p.evaluate(() =>
    (['webgl2', 'webgl'] as const).flatMap((kind) => [
      document.createElement('canvas').getContext(kind) !== null,
      new OffscreenCanvas(8, 8).getContext(kind) !== null,
    ]),
  )
  expect(contexts, 'the browser has no WebGL').toEqual([false, false, false, false])
})

test('a switch is seen, and a press and Space toggle it', async ({ page: p }) => {
  await expect(p.locator('#switch')).toHaveAttribute('data-glass-tier', 'css')
  expect(await pixel(p, 158, 114)).toEqual(TRACK)
  expect(await pixel(p, 110, 114)).toEqual(WHITE)
  await p.mouse.click(130, 114)
  await expect(p.locator('#switch input')).toBeChecked()
  expect(await pixel(p, 106, 114)).toEqual(BLUE)
  await p.keyboard.press('Space')
  await expect(p.locator('#switch input')).not.toBeChecked()
  expect(await pixel(p, 158, 114)).toEqual(TRACK)
})

test('a slider is seen, and a drag and the arrow keys move it', async ({ page: p }) => {
  await expect(p.locator('#slider')).toHaveAttribute('data-glass-tier', 'css')
  const box = await p.locator('#slider').boundingBox()
  const y = Math.round((box?.y ?? 0) + (box?.height ?? 0) / 2)
  expect(await pixel(p, 110, y)).toEqual(BLUE)
  expect(await pixel(p, 260, y)).toEqual(WHITE)
  expect(await pixel(p, 410, y)).toEqual(TRACK)
  await p.mouse.move(260, y)
  await p.mouse.down()
  await p.mouse.move(324, y)
  await p.mouse.up()
  await expect(p.locator('#slider input')).toHaveValue('70')
  expect(await pixel(p, 260, y)).toEqual(BLUE)
  await p.keyboard.press('ArrowLeft')
  await expect(p.locator('#slider input')).toHaveValue('69')
})

test('a checkbox is seen, and a press and Space check it', async ({ page: p }) => {
  await expect(p.locator('#checkbox')).toHaveAttribute('data-glass-tier', 'css')
  expect(Math.max(...(await pixel(p, 111, 240)))).toBeLessThan(220)
  expect(await pixel(p, 111, 251)).toEqual([241, 241, 241])
  await p.mouse.click(111, 251)
  await expect(p.locator('#checkbox input')).toBeChecked()
  expect(await pixel(p, 104, 244)).toEqual(BLUE)
  await p.keyboard.press('Space')
  await expect(p.locator('#checkbox input')).not.toBeChecked()
  expect(await pixel(p, 111, 251)).toEqual([241, 241, 241])
})
