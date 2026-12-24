import { expect, test } from '@playwright/test'

import { changes, drag, has, lensDraws, open } from './tab-bar-page.ts'
import { centre, draws, run, selected, type TabsWindow } from './tabs-page.ts'

// createTabBar in the page: what the pointer and the keys do to it, on the webgl2 tier and without it. Its pictures
// against Liquid Glass UI's are tab-bar-reference.spec.ts's.

test.describe('the lens of a tab bar', () => {
  test.beforeEach(({ browserName }) => {
    test.skip(browserName !== 'chromium', 'What the lens draws is counted in one engine.')
  })

  test('a bar at rest draws nothing, and its lens has no pixels', async ({ page: p }) => {
    await open(p)
    // (The renderer draws a glass once more when it has been still for a while.)
    await run(p, 1000)
    const before = await draws(p)
    await run(p, 1000)
    expect(await draws(p)).toBe(before)
    expect(await p.locator('#bar').getAttribute('data-glass-tier')).toBe('webgl2')
    expect(await p.locator('#bar > [data-glass-lens]').evaluate((c: HTMLCanvasElement) => c.width)).toBe(0)
  })

  test('a press lifts the lens, and let go it lands in its pill and draws no more', async ({ page: p }) => {
    await open(p)
    await p.mouse.move(...(await centre(p, 'home')))
    await p.mouse.down()
    await run(p, 400)
    expect(await has(p, 'data-glass-moving')).toBe(true)
    expect((await lensDraws(p)).length).toBeGreaterThan(5)
    await p.mouse.up()
    await run(p, 2400)
    expect(await has(p, 'data-glass-moving')).toBe(false)
    expect(await has(p, 'data-glass-sliding')).toBe(false)
    const still = await draws(p)
    await run(p, 500)
    expect(await draws(p)).toBe(still)
    expect(await p.locator('#bar > [data-glass-lens]').evaluate((c: HTMLCanvasElement) => c.width)).toBe(0)
    expect(await changes(p)).toEqual([])
  })

  test('a tap on another tab chooses it once', async ({ page: p }) => {
    await open(p)
    await p.mouse.move(...(await centre(p, 'inbox')))
    await p.mouse.down()
    await run(p, 64)
    expect(await selected(p)).toBe('home')
    await p.mouse.up()
    await run(p, 2400)
    expect(await selected(p)).toBe('inbox')
    expect(await changes(p)).toEqual(['inbox'])
  })

  test('a drag past the end stretches the bar and chooses the last tab', async ({ page: p }) => {
    await open(p)
    const from = await centre(p, 'home')
    await p.mouse.move(...from)
    await p.mouse.down()
    await drag(p, from, [560, 240], 30)
    await run(p, 160)
    const [x = 1, y = x] = await p.locator('#bar').evaluate((e: HTMLElement) => e.style.scale.split(' ').map(Number))
    expect(x).toBeGreaterThan(y)
    await p.mouse.up()
    await run(p, 3000)
    expect(await changes(p)).toEqual(['profile'])
    expect(await p.locator('#bar').evaluate((e: HTMLElement) => e.style.scale + e.style.translate)).toBe('')
  })

  test('let go over a disabled tab, the selection goes back; a press on one lifts nothing', async ({ page: p }) => {
    await open(p, { disabled: 'search' })
    const from = await centre(p, 'home')
    const to = await centre(p, 'search')
    await p.mouse.move(...from)
    await p.mouse.down()
    await drag(p, from, to, 10)
    await p.mouse.up()
    await run(p, 2400)
    expect(await selected(p)).toBe('home')
    const before = await lensDraws(p)
    await p.mouse.down()
    await run(p, 400)
    await p.mouse.up()
    expect((await lensDraws(p)).length).toBe(before.length)
    expect(await changes(p)).toEqual([])
  })

  test('a press that is not the main button lifts nothing', async ({ page: p }) => {
    await open(p)
    await p.mouse.move(...(await centre(p, 'home')))
    await p.mouse.down({ button: 'right' })
    await run(p, 400)
    await p.mouse.up({ button: 'right' })
    expect(await lensDraws(p)).toEqual([])
  })

  test('the keys slide the pill, with no lens', async ({ page: p }) => {
    await open(p)
    await p.focus('[data-value="home"]')
    await p.keyboard.press('ArrowRight')
    await run(p, 64)
    expect(await selected(p)).toBe('search')
    expect(await has(p, 'data-glass-sliding')).toBe(true)
    await run(p, 1500)
    expect(await has(p, 'data-glass-sliding')).toBe(false)
    expect(await lensDraws(p)).toEqual([])
  })

  test('a frame reads where things are before it writes, so that it works out the page once', async ({ page: p }) => {
    await open(p)
    const from = await centre(p, 'home')
    await p.mouse.move(...from)
    await p.mouse.down()
    // (The first frames of a press read the colours of the labels they paint.)
    await run(p, 160)
    await p.evaluate(watchReads)
    await drag(p, from, await centre(p, 'inbox'), 12)
    expect(await p.evaluate(() => (window as unknown as { late: string[] }).late)).toEqual([])
  })

  test('the bar and its lens use the one WebGL2 context of the page', async ({ page: p }) => {
    await open(p)
    await p.mouse.move(...(await centre(p, 'home')))
    await p.mouse.down()
    await run(p, 400)
    expect(await p.evaluate(() => (window as unknown as TabsWindow).drawn.contexts)).toBe(1)
  })

  test('taken off the page in the middle of a press, it leaves nothing of its own', async ({ page: p }) => {
    await open(p)
    await p.mouse.move(...(await centre(p, 'home')))
    await p.mouse.down()
    await run(p, 200)
    await p.evaluate(() => {
      ;(window as unknown as { bar: { destroy(): void } }).bar.destroy()
    })
    const last = await draws(p)
    await run(p, 300)
    expect(await draws(p)).toBe(last)
    expect(await p.locator('#bar canvas, #bar [data-glass-pill]').count()).toBe(0)
    expect(await has(p, 'data-glass-moving')).toBe(false)
  })
})

/** Notes in `window.late` each read of the page's layout that comes after a write to the bar in the same script. */
function watchReads(): void {
  const late: string[] = []
  Object.assign(window, { late })
  const writes = new MutationObserver(() => {})
  writes.observe(document.querySelector('#bar')!, { attributes: true, childList: true, subtree: true })
  const watch = (name: string): void => {
    if (writes.takeRecords().length > 0) late.push(name)
  }
  for (const [proto, names] of [
    [HTMLElement.prototype, ['offsetWidth', 'offsetHeight', 'offsetLeft', 'offsetTop']],
    [Element.prototype, ['clientLeft', 'clientTop', 'clientWidth', 'clientHeight']],
  ] as const) {
    for (const name of names) {
      const read = Object.getOwnPropertyDescriptor(proto, name)!
      Object.defineProperty(proto, name, {
        configurable: true,
        get(this: Element): unknown {
          watch(name)
          return read.get!.call(this)
        },
      })
    }
  }
  // oxlint-disable-next-line typescript/unbound-method
  const rect = Element.prototype.getBoundingClientRect
  Element.prototype.getBoundingClientRect = function (this: Element): DOMRect {
    watch('getBoundingClientRect')
    return Reflect.apply(rect, this, [])
  }
}

/** Where the resting pill lies: the middle of the selected tab's own pill (`::before`), on the page. */
const pill = (p: Parameters<typeof open>[0]): Promise<string | null> =>
  p.evaluate(() => {
    const tab = document.querySelector<HTMLElement>('#bar [role="tab"][aria-selected="true"]')
    if (tab === null || getComputedStyle(tab, '::before').content === 'none') return null
    return tab.dataset['value'] ?? null
  })

test('under reduced motion the pill is on the chosen tab at once, and no lens is drawn', async ({ page: p }) => {
  await p.emulateMedia({ reducedMotion: 'reduce' })
  await open(p)
  await p.mouse.move(...(await centre(p, 'inbox')))
  await p.mouse.down()
  await run(p, 200)
  expect(await lensDraws(p)).toEqual([])
  await p.mouse.up()
  await run(p, 32)
  expect(await pill(p)).toBe('inbox')
  expect(await has(p, 'data-glass-sliding')).toBe(false)
  expect(await changes(p)).toEqual(['inbox'])
})

test('without WebGL2 the pill moves to the chosen tab (the css tier)', async ({ page: p }) => {
  await p.addInitScript(() => {
    Reflect.deleteProperty(window, 'OffscreenCanvas')
    const proto = HTMLCanvasElement.prototype
    // oxlint-disable-next-line typescript/unbound-method
    const getContext = proto.getContext
    Object.defineProperty(proto, 'getContext', {
      value(this: HTMLCanvasElement, kind: string, ...rest: unknown[]): unknown {
        return kind === 'webgl2' ? null : Reflect.apply(getContext, this, [kind, ...rest])
      },
    })
  })
  await open(p)
  await p.mouse.click(...(await centre(p, 'profile')))
  await run(p, 600)
  expect(await p.locator('#bar').getAttribute('data-glass-tier')).toBe('css')
  expect(await pill(p)).toBe('profile')
  await p.keyboard.press('Home')
  await run(p, 600)
  expect(await pill(p)).toBe('home')
  expect(await changes(p)).toEqual(['profile', 'home'])
})
