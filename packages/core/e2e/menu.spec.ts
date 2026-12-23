import { expect, test, type Page } from '@playwright/test'

// createMenu (menu.ts, on menu-items.ts, menu-nav.ts and popup.ts): what it does with native elements on a plain page.
const ORIGIN = 'https://liquidglass.test'

type Lg = typeof import('../src/index.ts')
type MenuWindow = Window & {
  lg: Lg
  menu: ReturnType<Lg['createMenu']>
  log: unknown[]
  selected: { value: string; kind: string; checked: boolean }[]
}

const ITEMS = `<button id="copy" data-glass-menu-item data-value="copy">Copy</button>
<button id="cut" data-glass-menu-item data-value="cut">Cut</button>
<button id="off" data-glass-menu-item data-disabled>Disabled one</button>
<div data-glass-menu-separator></div>
<button id="paste" data-glass-menu-item data-value="paste">Paste</button>
<button id="bold" data-glass-menu-checkbox-item data-value="bold" aria-checked="true">Bold</button>
<div data-glass-menu-radio-group>
  <button id="left" data-glass-menu-radio-item data-value="left" aria-checked="true">Left</button>
  <button id="right" data-glass-menu-radio-item data-value="right">Right</button>
</div>
<div data-glass-menu-sub>
  <button id="more" data-glass-menu-sub-trigger>More</button>
  <div id="subcontent" data-glass-menu-sub-content>
    <button id="deeper" data-glass-menu-item data-value="deeper">Deeper</button>
    <button id="deepest" data-glass-menu-item data-value="deepest">Deepest</button>
  </div>
</div>
<button id="delete" data-glass-menu-item data-destructive data-value="delete">Delete</button>`

const html = (markup: string, options: Record<string, unknown>): string =>
  `<!doctype html><html><head><link rel="stylesheet" href="/glass.css"></head>
<body style="margin:0;background:#fff;font-family:ui-sans-serif,system-ui,sans-serif;line-height:1.5">
<button id="trigger" style="position:absolute;left:300px;top:100px;width:100px;height:40px">Menu</button>
<button id="other" style="position:absolute;left:10px;top:550px">Other</button>
<div id="content">${markup}</div>
<div style="height:1000px"></div>
<script type="module">
  import * as lg from '/core.mjs'
  window.lg = lg
  window.log = []
  window.selected = []
  document.addEventListener('glass-menu-select', (event) => {
    window.selected.push(event.detail)
    if (event.target.id === 'keep') event.preventDefault()
  })
  window.menu = lg.createMenu(document.querySelector('#content'), {
    trigger: document.querySelector('#trigger'),
    onDismiss: (d) => { window.log.push(d) },
    ...${JSON.stringify(options)},
  })
  document.body.dataset.ready = ''
</script></body></html>`

async function serve(p: Page, markup = ITEMS, options: Record<string, unknown> = {}): Promise<void> {
  await p.route(`${ORIGIN}/glass.css`, (route) =>
    route.fulfill({ path: 'packages/core/glass.css', contentType: 'text/css' }),
  )
  await p.route(`${ORIGIN}/core.mjs`, (route) =>
    route.fulfill({ path: 'packages/core/dist/index.mjs', contentType: 'text/javascript' }),
  )
  await p.route(`${ORIGIN}/`, (route) => route.fulfill({ contentType: 'text/html', body: html(markup, options) }))
  await p.goto(`${ORIGIN}/`)
  await p.waitForSelector('body[data-ready]')
}

const isOpen = (p: Page, selector = '#content'): Promise<boolean> =>
  p.evaluate((s) => document.querySelector(s)?.matches(':popover-open') ?? false, selector)
const focused = (p: Page): Promise<string> => p.evaluate(() => document.activeElement?.id ?? '')
const selected = (p: Page): Promise<string[]> =>
  p.evaluate(() => (window as unknown as MenuWindow).selected.map((s) => `${s.kind}:${s.value}:${String(s.checked)}`))
const attribute = (p: Page, selector: string, name: string): Promise<string | null> =>
  p.evaluate(([s, n]) => document.querySelector(s as string)?.getAttribute(n as string) ?? null, [selector, name])

test("a group's name is as high as theirs, and a radio's dot ends where a check does", async ({ page: p }) => {
  await serve(p, `<div data-glass-menu-label>Show</div>${ITEMS}`)
  await p.locator('#trigger').click()
  await expect.poll(() => isOpen(p)).toBe(true)
  // 8 + a line of 16 + 4, whatever the page's own line height.
  const label = p.locator('[data-glass-menu-label]')
  expect(await label.evaluate((element: HTMLElement) => element.offsetHeight)).toBe(28)
  const dotMargin = await p.evaluate(
    () => getComputedStyle(document.querySelector('#left')!, '::after').marginInlineEnd,
  )
  expect(dotMargin).toBe('0px')
})

test('opened with focus nowhere, as Safari on macOS leaves it after a press, and taken off while open, focus goes to its trigger', async ({
  page: p,
}) => {
  await serve(p, '<div id="one" data-glass-menu-item>One</div>')
  await p.evaluate(() => {
    ;(window as unknown as MenuWindow).menu.show('first')
  })
  await expect.poll(() => focused(p)).toBe('one')
  await p.evaluate(() => {
    ;(window as unknown as MenuWindow).menu.destroy()
  })
  await expect.poll(() => focused(p)).toBe('trigger')
})

test('made again while it is open, focus stays on the item it was on, and the marks go once it is taken off', async ({
  page: p,
}) => {
  // (Items that take focus by the tabindex the menu writes: an element that is a button keeps focus without it.)
  await serve(p, ['one', 'two', 'three'].map((id) => `<div id="${id}" data-glass-menu-item>${id}</div>`).join(''))
  await p.click('#trigger')
  await p.focus('#two')
  await p.evaluate(() => {
    const w = window as unknown as MenuWindow
    w.menu.destroy()
    w.menu = w.lg.createMenu(document.querySelector('#content') as HTMLElement, {
      trigger: document.querySelector('#trigger') as HTMLElement,
      tint: 0.8,
    })
    w.menu.show('first')
  })
  await p.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => {
          resolve()
        })
      }),
  )
  expect(await isOpen(p)).toBe(true)
  expect(await focused(p)).toBe('two')
  await p.keyboard.press('ArrowDown')
  expect(await focused(p)).toBe('three')
  await p.evaluate(() => {
    ;(window as unknown as MenuWindow).menu.destroy()
  })
  expect(await focused(p)).toBe('trigger')
  const left = ['role', 'tabindex'].map((name) => attribute(p, '#three', name))
  expect(await Promise.all(left)).toEqual([null, null])
})

test.describe('menu: opening and moving', () => {
  test('opens from a press of the trigger and shuts on a second one, aria following', async ({ page: p }) => {
    await serve(p)
    expect(await attribute(p, '#trigger', 'aria-haspopup')).toBe('menu')
    expect(await attribute(p, '#trigger', 'aria-expanded')).toBe('false')
    await p.click('#trigger')
    expect(await isOpen(p)).toBe(true)
    expect(await attribute(p, '#trigger', 'aria-expanded')).toBe('true')
    expect(await attribute(p, '#content', 'role')).toBe('menu')
    expect(await attribute(p, '#copy', 'role')).toBe('menuitem')
    expect(await attribute(p, '#bold', 'role')).toBe('menuitemcheckbox')
    expect(await attribute(p, '#left', 'role')).toBe('menuitemradio')
    expect(await attribute(p, '#more', 'aria-haspopup')).toBe('menu')
    await p.click('#trigger')
    await expect.poll(() => isOpen(p)).toBe(false)
    expect(await attribute(p, '#trigger', 'aria-expanded')).toBe('false')
  })

  test('a menu that lies over its trigger takes the trigger away while it is open, and gives it back once shut', async ({
    page: p,
  }) => {
    await serve(p, ITEMS, { over: 'center' })
    const opacity = (): Promise<string> =>
      p.evaluate(async () => {
        await Promise.allSettled(document.getAnimations().map((a) => a.finished))
        return getComputedStyle(document.querySelector('#trigger') as Element).opacity
      })
    expect(await opacity()).toBe('1')
    await p.click('#trigger')
    expect(await isOpen(p)).toBe(true)
    expect(await opacity()).toBe('0')
    await p.keyboard.press('Escape')
    await expect.poll(() => isOpen(p)).toBe(false)
    await expect.poll(opacity).toBe('1')
  })

  test('a menu beside its trigger takes the trigger away too: the button grows into it, as the original does', async ({
    page: p,
  }) => {
    await serve(p)
    await p.click('#trigger')
    expect(await isOpen(p)).toBe(true)
    const opacity = await p.evaluate(async () => {
      await Promise.allSettled(document.getAnimations().map((a) => a.finished))
      return getComputedStyle(document.querySelector('#trigger') as Element).opacity
    })
    expect(opacity).toBe('0')
  })

  test('a menu out of an item of a button group takes the whole group away while open, as the original does', async ({
    page: p,
  }) => {
    await serve(p)
    // The trigger is an item of a glass button group (GlassMenuTrigger asChild on a GlassButtonGroupItem): the group's
    // glass is the one that grows into the menu, so the group goes, not the item alone (which left an empty pill).
    await p.evaluate(() => {
      const trigger = document.querySelector('#trigger') as HTMLElement
      const group = document.createElement('div')
      group.id = 'group'
      group.dataset['glass'] = ''
      group.dataset['glassButtonGroup'] = ''
      group.style.cssText = 'position:absolute;left:300px;top:100px'
      trigger.replaceWith(group)
      trigger.removeAttribute('style')
      trigger.dataset['glassItem'] = ''
      group.append(trigger)
    })
    const opacity = (selector: string): Promise<string> =>
      p.evaluate(async (s) => {
        await Promise.allSettled(document.getAnimations().map((a) => a.finished))
        return getComputedStyle(document.querySelector(s) as Element).opacity
      }, selector)
    await p.click('#trigger')
    expect(await isOpen(p)).toBe(true)
    expect(await opacity('#group')).toBe('0')
    expect(await opacity('#trigger')).toBe('1')
    await p.keyboard.press('Escape')
    await expect.poll(() => isOpen(p)).toBe(false)
    await expect.poll(() => opacity('#group')).toBe('1')
  })

  test('ArrowDown on the trigger opens it on the first item, ArrowUp on the last', async ({ page: p }) => {
    await serve(p)
    await p.focus('#trigger')
    await p.keyboard.press('ArrowDown')
    expect(await focused(p)).toBe('copy')
    await p.keyboard.press('Escape')
    await expect.poll(() => isOpen(p)).toBe(false)
    expect(await focused(p)).toBe('trigger')
    await p.keyboard.press('ArrowUp')
    expect(await focused(p)).toBe('delete')
  })

  test('the keyboard moves focus over the enabled items, round at the ends, and Home and End go to the ends', async ({
    page: p,
  }) => {
    await serve(p)
    await p.focus('#trigger')
    await p.keyboard.press('Enter')
    expect(await focused(p)).toBe('copy')
    await p.keyboard.press('ArrowDown')
    expect(await focused(p)).toBe('cut')
    // The disabled one is skipped.
    await p.keyboard.press('ArrowDown')
    expect(await focused(p)).toBe('paste')
    await p.keyboard.press('End')
    expect(await focused(p)).toBe('delete')
    await p.keyboard.press('ArrowDown')
    expect(await focused(p)).toBe('copy')
    await p.keyboard.press('ArrowUp')
    expect(await focused(p)).toBe('delete')
    await p.keyboard.press('Home')
    expect(await focused(p)).toBe('copy')
  })

  test('in forced colours the focused item has a ring: its highlight is a background the system paints over', async ({
    page: p,
  }) => {
    await p.emulateMedia({ forcedColors: 'active' })
    await serve(p)
    test.skip(!(await p.evaluate(() => matchMedia('(forced-colors: active)').matches)), 'No forced colours here.')
    const ring = (id: string): Promise<string> =>
      p.evaluate((s) => getComputedStyle(document.querySelector(s) as Element).outlineStyle, id)
    await p.focus('#trigger')
    await p.keyboard.press('ArrowDown')
    expect(await focused(p)).toBe('copy')
    expect(await ring('#copy')).toBe('solid')
    await p.keyboard.press('ArrowDown')
    expect(await ring('#copy')).toBe('none')
    expect(await ring('#cut')).toBe('solid')
  })

  test('typing a word goes to the item that starts with it', async ({ page: p }) => {
    await p.clock.install()
    await serve(p)
    await p.focus('#trigger')
    await p.keyboard.press('ArrowDown')
    // The page's clock stands still from here: the 500 ms the typed word is kept are counted in its time alone.
    await p.clock.pauseAt((await p.evaluate(() => Date.now())) + 1000)
    await p.keyboard.type('pa')
    expect(await focused(p)).toBe('paste')
    await p.clock.runFor(600)
    await p.keyboard.type('d')
    expect(await focused(p)).toBe('delete')
  })

  test('the pointer moves the highlight, and the highlight follows focus', async ({ page: p }) => {
    await serve(p)
    await p.click('#trigger')
    await p.hover('#cut')
    expect(await focused(p)).toBe('cut')
    expect(await attribute(p, '#cut', 'data-highlighted')).toBe('')
    await p.hover('#paste')
    expect(await attribute(p, '#cut', 'data-highlighted')).toBeNull()
    expect(await attribute(p, '#paste', 'data-highlighted')).toBe('')
    // A disabled one is not highlighted.
    await p.hover('#off')
    expect(await focused(p)).toBe('paste')
  })
})

test.describe('menu: choosing', () => {
  test('Enter on an item says so on the item, closes the menu and returns focus to the trigger', async ({
    page: p,
  }) => {
    await serve(p)
    await p.focus('#trigger')
    await p.keyboard.press('ArrowDown')
    await p.keyboard.press('Enter')
    await expect.poll(() => isOpen(p)).toBe(false)
    expect(await selected(p)).toEqual(['item:copy:false'])
    expect(await focused(p)).toBe('trigger')
  })

  test('a click does the same, and Space too', async ({ page: p }) => {
    await serve(p)
    await p.click('#trigger')
    await p.click('#cut')
    await expect.poll(() => isOpen(p)).toBe(false)
    await p.focus('#trigger')
    await p.keyboard.press('ArrowDown')
    await p.keyboard.press('Space')
    await expect.poll(() => isOpen(p)).toBe(false)
    expect(await selected(p)).toEqual(['item:cut:false', 'item:copy:false'])
  })

  test('a disabled item says nothing and keeps the menu open', async ({ page: p }) => {
    await serve(p)
    await p.click('#trigger')
    await p.click('#off', { force: true })
    expect(await isOpen(p)).toBe(true)
    expect(await selected(p)).toEqual([])
    expect(await attribute(p, '#off', 'aria-disabled')).toBe('true')
  })

  test('a checkbox flips and keeps the menu open; a radio is chosen and unchooses its group', async ({ page: p }) => {
    await serve(p)
    await p.click('#trigger')
    await p.click('#bold')
    expect(await attribute(p, '#bold', 'aria-checked')).toBe('false')
    await p.click('#bold')
    expect(await attribute(p, '#bold', 'aria-checked')).toBe('true')
    await p.click('#right')
    expect(await attribute(p, '#right', 'aria-checked')).toBe('true')
    expect(await attribute(p, '#left', 'aria-checked')).toBe('false')
    expect(await isOpen(p)).toBe(true)
    expect(await selected(p)).toEqual(['checkbox:bold:false', 'checkbox:bold:true', 'radio:right:true'])
  })

  test('preventDefault on the select event answers it yourself: the checkbox stays, the menu stays', async ({
    page: p,
  }) => {
    await serve(
      p,
      `<button id="keep" data-glass-menu-checkbox-item aria-checked="false">Keep</button>
<button id="plain" data-glass-menu-item>Plain</button>`,
    )
    await p.click('#trigger')
    await p.click('#keep')
    expect(await attribute(p, '#keep', 'aria-checked')).toBe('false')
    expect(await isOpen(p)).toBe(true)
  })
})

test.describe('menu: leaving', () => {
  test('Escape closes and returns focus, a press outside closes, Tab closes', async ({ page: p }) => {
    await serve(p)
    await p.click('#trigger')
    await p.keyboard.press('Escape')
    await expect.poll(() => isOpen(p)).toBe(false)
    expect(await focused(p)).toBe('trigger')
    await p.click('#trigger')
    await p.click('#other')
    await expect.poll(() => isOpen(p)).toBe(false)
    await p.focus('#trigger')
    await p.keyboard.press('ArrowDown')
    await p.keyboard.press('Tab')
    await expect.poll(() => isOpen(p)).toBe(false)
    const reasons = await p.evaluate(() =>
      (window as unknown as MenuWindow).log.map((d) => (d as { reason: string }).reason),
    )
    expect(reasons).toEqual(['escape', 'outside', 'outside'])
  })

  test('onDismiss answered by false keeps it open (controlled)', async ({ page: p }) => {
    await serve(p, ITEMS, {})
    await p.evaluate(() => {
      const w = window as unknown as MenuWindow
      w.menu.destroy()
      w.menu = w.lg.createMenu(document.querySelector('#content') as HTMLElement, {
        trigger: document.querySelector('#trigger') as HTMLElement,
        onDismiss: () => false,
      })
    })
    await p.click('#trigger')
    await p.keyboard.press('Escape')
    expect(await isOpen(p)).toBe(true)
  })

  test('destroy takes the roles, ids and glass off, and closes', async ({ page: p }) => {
    await serve(p)
    await p.click('#trigger')
    await p.evaluate(() => {
      ;(window as unknown as MenuWindow).menu.destroy()
    })
    expect(await isOpen(p)).toBe(false)
    const names = await p.evaluate(() => [
      ...(document.querySelector('#trigger')?.getAttributeNames() ?? []),
      ...(document.querySelector('#content')?.getAttributeNames() ?? []),
    ])
    expect(names.toSorted()).toEqual(['id', 'id', 'style'])
  })
})

test.describe('menu: submenus', () => {
  test('ArrowRight on the row opens the submenu on its first item, ArrowLeft closes it and returns to the row', async ({
    page: p,
  }) => {
    await serve(p)
    await p.click('#trigger')
    await p.focus('#more')
    await p.keyboard.press('ArrowRight')
    expect(await isOpen(p, '#subcontent')).toBe(true)
    expect(await focused(p)).toBe('deeper')
    await p.keyboard.press('ArrowDown')
    expect(await focused(p)).toBe('deepest')
    await p.keyboard.press('ArrowLeft')
    await expect.poll(() => isOpen(p, '#subcontent')).toBe(false)
    expect(await focused(p)).toBe('more')
    expect(await isOpen(p)).toBe(true)
  })

  test('resting the pointer on the row opens it; choosing inside closes the whole tree', async ({ page: p }) => {
    await serve(p)
    await p.click('#trigger')
    await p.hover('#more')
    await expect.poll(() => isOpen(p, '#subcontent')).toBe(true)
    await p.click('#deepest')
    await expect.poll(() => isOpen(p)).toBe(false)
    expect(await isOpen(p, '#subcontent')).toBe(false)
    expect(await selected(p)).toEqual(['item:deepest:false'])
    expect(await focused(p)).toBe('trigger')
  })

  test('the row of a submenu stays in view while its submenu is open', async ({ page: p }) => {
    await serve(p)
    await p.click('#trigger')
    await p.hover('#more')
    await expect.poll(() => isOpen(p, '#subcontent')).toBe(true)
    const opacity = await p.evaluate(async () => {
      await Promise.allSettled(document.getAnimations().map((a) => a.finished))
      return getComputedStyle(document.querySelector('#more') as Element).opacity
    })
    expect(opacity).toBe('1')
  })

  test('Escape in a submenu closes the submenu and leaves the menu open', async ({ page: p }) => {
    await serve(p)
    await p.click('#trigger')
    await p.focus('#more')
    await p.keyboard.press('ArrowRight')
    await p.keyboard.press('Escape')
    await expect.poll(() => isOpen(p, '#subcontent')).toBe(false)
    expect(await isOpen(p)).toBe(true)
    expect(await focused(p)).toBe('more')
  })
})

test.describe('menu: tiers', () => {
  test('its surface is the card glass of the css tier, and works with WebGL2 off', async ({ page: p }) => {
    await p.addInitScript(() => {
      HTMLCanvasElement.prototype.getContext = () => null
    })
    await serve(p)
    await p.click('#trigger')
    const material = await p.evaluate(() => {
      const content = document.querySelector('#content') as HTMLElement
      return { tier: content.dataset['glassTier'], canvas: content.querySelector('canvas') !== null }
    })
    expect(material.canvas).toBe(false)
    expect(['css', 'svg']).toContain(material.tier)
  })
})

const SHORT = `<button id="copy" data-glass-menu-item>Copy</button>
<div data-glass-menu-separator></div>
<button id="delete" data-glass-menu-item data-destructive>Delete</button>`

type Rect = { x: number; y: number; width: number; height: number }

const make = (p: Page, options: Record<string, unknown>): Promise<void> =>
  p.evaluate((extra) => {
    const w = window as unknown as MenuWindow
    w.menu.destroy()
    w.menu = w.lg.createDropdownMenu(document.querySelector('#content') as HTMLElement, {
      trigger: document.querySelector('#trigger') as HTMLElement,
      ...extra,
    })
  }, options)

/** A box once its way in (a spring of scale and fade) has settled. */
const rect = async (p: Page, selector: string): Promise<Rect> => {
  await p.waitForFunction(() => document.getAnimations().length === 0)
  return p.evaluate<Rect, string>((s) => {
    const { x, y, width, height } = (document.querySelector(s) as HTMLElement).getBoundingClientRect()
    return { x, y, width, height }
  }, selector)
}

test.describe('dropdown menu', () => {
  test('lies centred on its trigger, 12 px below it, as its own kind of popup', async ({ page: p }) => {
    await serve(p, SHORT)
    await make(p, {})
    await p.click('#trigger')
    expect(await attribute(p, '#content', 'data-glass-popup')).toBe('dropdown-menu')
    const [t, c] = [await rect(p, '#trigger'), await rect(p, '#content')]
    expect(c.x + c.width / 2).toBeCloseTo(t.x + t.width / 2, 0)
    expect(c.y).toBeCloseTo(t.y + t.height + 12, 0)
  })

  test('a dropdown menu beside its trigger leaves the trigger as it is', async ({ page: p }) => {
    await serve(p, SHORT)
    await make(p, {})
    await p.click('#trigger')
    const opacity = await p.evaluate(async () => {
      await Promise.allSettled(document.getAnimations().map((a) => a.finished))
      return getComputedStyle(document.querySelector('#trigger') as Element).opacity
    })
    expect(opacity).toBe('1')
  })

  test('lies over its trigger with over="center": centre on centre', async ({ page: p }) => {
    await serve(p, SHORT)
    await make(p, { over: 'center' })
    await p.click('#trigger')
    const [t, c] = [await rect(p, '#trigger'), await rect(p, '#content')]
    expect(c.x + c.width / 2).toBeCloseTo(t.x + t.width / 2, 0)
    expect(c.y + c.height / 2).toBeCloseTo(t.y + t.height / 2, 0)
  })
})
