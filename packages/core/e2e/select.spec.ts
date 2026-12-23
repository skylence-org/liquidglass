import { expect, test, type Page } from '@playwright/test'

// createSelect (select.ts, on select-list.ts and popup.ts): a native select with a glass list, on a plain page.
const ORIGIN = 'https://liquidglass.test'

type Lg = typeof import('../src/index.ts')
type SelectWindow = Window & { lg: Lg; sel: ReturnType<Lg['createSelect']>; log: string[] }

const OPTIONS = `<option value="" disabled selected hidden>Pick a role</option>
<option value="admin">Admin</option>
<option value="editor">Editor</option>
<option value="viewer" disabled>Viewer</option>
<option value="owner">Owner</option>
<optgroup label="Guests"><option value="guest">Guest</option><option value="bot">Bot</option></optgroup>`

const html = (options: string, attributes: string): string =>
  `<!doctype html><html><head><link rel="stylesheet" href="/glass.css"></head>
<body style="margin:0;background:#fff;font-family:ui-sans-serif,system-ui,sans-serif;line-height:1.5">
<form id="form" style="position:absolute;left:40px;top:60px;width:260px">
<label for="role" id="lab">Role</label>
<select id="role" name="role" ${attributes}>${options}</select>
<button id="submit" type="submit">Send</button><button id="reset" type="reset">Reset</button>
</form>
<button id="other" style="position:absolute;left:500px;top:500px">Other</button>
<div style="height:2000px"></div>
<script type="module">
  import * as lg from '/core.mjs'
  window.lg = lg
  window.log = []
  const select = document.querySelector('#role')
  for (const type of ['input', 'change']) select.addEventListener(type, () => window.log.push(type + ':' + select.value))
  window.sel = lg.createSelect(select, { onOpenChange: (open) => window.log.push('open:' + open) })
  document.body.dataset.ready = ''
</script></body></html>`

async function serve(p: Page, options = OPTIONS, attributes = ''): Promise<void> {
  await p.route(`${ORIGIN}/glass.css`, (route) =>
    route.fulfill({ path: 'packages/core/glass.css', contentType: 'text/css' }),
  )
  await p.route(`${ORIGIN}/core.mjs`, (route) =>
    route.fulfill({ path: 'packages/core/dist/index.mjs', contentType: 'text/javascript' }),
  )
  await p.route(`${ORIGIN}/`, (route) => route.fulfill({ contentType: 'text/html', body: html(options, attributes) }))
  await p.goto(`${ORIGIN}/`)
  await p.waitForSelector('body[data-ready]', { state: 'attached' })
}

const optionsOf = (count: number): string =>
  Array.from({ length: count }, (_, index) => `<option value="${index}">Option ${index}</option>`).join('')

const trigger = '[data-glass-select-trigger]'
const isOpen = (p: Page): Promise<boolean> =>
  p.evaluate(() => document.querySelector('[data-glass-popup="select"]')?.matches(':popover-open') ?? false)
const focusedText = (p: Page): Promise<string> => p.evaluate(() => document.activeElement?.textContent?.trim() ?? '')
const value = (p: Page): Promise<string> =>
  p.evaluate(() => (document.querySelector('#role') as HTMLSelectElement).value)
const shown = (p: Page): Promise<string> =>
  p.evaluate((s) => document.querySelector(s)?.textContent?.trim() ?? '', trigger)
/** When each option and the first group's name start to rise (ms after they were made), and what the list says of it. */
const arrival = (p: Page): Promise<{ delays: number[]; name: number | null; rise: string | undefined }> =>
  p.evaluate(() => {
    const list = document.querySelector('[data-glass-select-list]') as HTMLElement
    const [options, names] = ['[data-glass-select-option]', '[data-glass-select-label]'].map((kind) =>
      [...list.querySelectorAll(kind)].map((row) => {
        const { animationName, animationDelay } = getComputedStyle(row)
        return animationName === 'none' ? 0 : Math.round(Number(animationDelay.replace('s', '')) * 1000)
      }),
    )
    return { delays: options ?? [], name: names?.[0] ?? null, rise: list.dataset['glassRise'] }
  })
const log = (p: Page): Promise<string[]> => p.evaluate(() => (window as unknown as SelectWindow).log)

test.describe('select: the native one stays', () => {
  test('the select is in the page and out of sight, and a button named by its label shows the value', async ({
    page: p,
  }) => {
    await serve(p)
    const info = await p.evaluate(() => {
      const select = document.querySelector('#role') as HTMLSelectElement
      const button = document.querySelector('[data-glass-select-trigger]') as HTMLElement
      const box = select.getBoundingClientRect()
      return {
        hidden: select.getAttribute('aria-hidden'),
        tab: select.tabIndex,
        size: [box.width, box.height],
        role: button.getAttribute('role'),
        haspopup: button.getAttribute('aria-haspopup'),
        expanded: button.getAttribute('aria-expanded'),
        labelledby: button.getAttribute('aria-labelledby'),
        text: button.textContent,
        placeholder: button.querySelector('[data-placeholder]') !== null,
        next: select.nextElementSibling === button,
      }
    })
    expect(info).toMatchObject({
      hidden: 'true',
      tab: -1,
      size: [1, 1],
      role: 'combobox',
      haspopup: 'listbox',
      expanded: 'false',
      text: 'Pick a role',
      placeholder: true,
      next: true,
    })
    expect(info.labelledby).toMatch(/^\S+ \S+$/u)
    await expect(p.getByRole('combobox', { name: 'Role Pick a role' })).toHaveCount(1)
  })

  test('a press on the label reaches the button', async ({ page: p }) => {
    await serve(p)
    await p.click('#lab')
    expect(await p.evaluate(() => document.activeElement?.matches('[data-glass-select-trigger]'))).toBe(true)
  })

  test('made open on a disabled select, it stays shut', async ({ page: p }) => {
    await serve(p, OPTIONS, 'disabled')
    await p.evaluate(() => {
      const { lg, sel } = window as unknown as SelectWindow
      sel.destroy()
      lg.createSelect(document.querySelector('#role') as HTMLSelectElement, { open: true })
    })
    expect(await isOpen(p)).toBe(false)
    expect(await p.getAttribute(trigger, 'aria-expanded')).toBe('false')
  })

  test('disabled follows the select, also when a script changes it', async ({ page: p }) => {
    await serve(p, OPTIONS, 'disabled')
    expect(await p.locator(trigger).isDisabled()).toBe(true)
    await p.evaluate(() => {
      ;(document.querySelector('#role') as HTMLSelectElement).disabled = false
    })
    await expect(p.locator(trigger)).toBeEnabled()
    await p.evaluate(() => {
      ;(document.querySelector('#role') as HTMLSelectElement).disabled = true
    })
    await expect(p.locator(trigger)).toBeDisabled()
    await p.locator(trigger).click({ force: true })
    expect(await isOpen(p)).toBe(false)
  })

  test('submits with the form, and a reset puts the first value back', async ({ page: p }) => {
    await serve(p)
    await p.click(trigger)
    await p.getByRole('option', { name: 'Editor' }).click()
    const sent = await p.evaluate(() => new FormData(document.querySelector('#form') as HTMLFormElement).get('role'))
    expect(sent).toBe('editor')
    expect(await shown(p)).toBe('Editor')
    await p.click('#reset')
    await expect(p.locator(trigger)).toHaveText('Pick a role')
    expect(await value(p)).toBe('')
  })
})

test.describe('select: the list', () => {
  test('lies 12 px below the button, as theirs does, and lists no hidden option', async ({ page: p }) => {
    await serve(p)
    await p.click(trigger)
    await p.waitForFunction(() => document.querySelector('[data-glass-popup]')?.getAnimations().length === 0)
    const gap = await p.evaluate(() => {
      const list = document.querySelector('[data-glass-popup="select"]')?.getBoundingClientRect()
      const button = document.querySelector('[data-glass-select-trigger]')?.getBoundingClientRect()
      return list !== undefined && button !== undefined ? list.top - button.bottom : -1
    })
    expect(gap).toBeCloseTo(12, 0)
    expect(await p.locator('[data-glass-select-option]').filter({ hasText: 'Pick a role' }).count()).toBe(0)
  })

  test('opens on the chosen option, with options, groups and disabled ones named', async ({ page: p }) => {
    await serve(
      p,
      OPTIONS.replace('value="admin"', 'value="admin" selected').replace(
        ' disabled selected hidden',
        ' disabled hidden',
      ),
    )
    await p.click(trigger)
    expect(await isOpen(p)).toBe(true)
    expect(await p.locator(trigger).getAttribute('aria-expanded')).toBe('true')
    expect(await focusedText(p)).toBe('Admin')
    const names = await p.getByRole('option').allTextContents()
    // (The placeholder is `hidden`: the button shows it, the list does not.)
    expect(names).toEqual(['Admin', 'Editor', 'Viewer', 'Owner', 'Guest', 'Bot'])
    expect(await p.getByRole('option', { name: 'Admin' }).getAttribute('aria-selected')).toBe('true')
    expect(await p.getByRole('option', { name: 'Viewer' }).getAttribute('aria-disabled')).toBe('true')
    expect(await p.getByRole('group', { name: 'Guests' }).count()).toBe(1)
    expect(await p.getByRole('listbox', { name: 'Role' }).count()).toBe(1)
  })

  test('is at least as wide as the button, and scrolls inside when it is long', async ({ page: p }) => {
    const many = Array.from({ length: 40 }, (_, index) => `<option value="${index}">Option ${index}</option>`).join('')
    await serve(p, many)
    await p.click(trigger)
    const sizes = await p.evaluate(() => {
      const button = document.querySelector('[data-glass-select-trigger]') as HTMLElement
      const popup = document.querySelector('[data-glass-popup="select"]') as HTMLElement
      const list = document.querySelector('[data-glass-select-list]') as HTMLElement
      return {
        button: button.getBoundingClientRect().width,
        popup: popup.offsetWidth,
        list: list.clientHeight,
        scroll: list.scrollHeight,
        popupScrolls: popup.scrollHeight > popup.clientHeight + 1,
      }
    })
    expect(sizes.popup).toBeGreaterThanOrEqual(sizes.button)
    expect(sizes.list).toBeLessThanOrEqual(288)
    expect(sizes.scroll).toBeGreaterThan(sizes.list)
    expect(sizes.popupScrolls).toBe(false)
  })

  test('the wheel scrolls a long list the moment it is open', async ({ page: p }) => {
    const many = Array.from({ length: 40 }, (_, index) => `<option value="${index}">Option ${index}</option>`).join('')
    await serve(p, many)
    await p.click(trigger)
    const box = await p.locator('[data-glass-select-list]').boundingBox()
    await p.mouse.move((box?.x ?? 0) + 20, (box?.y ?? 0) + 40)
    await p.mouse.wheel(0, 240)
    await expect
      .poll(() => p.evaluate(() => (document.querySelector('[data-glass-select-list]') as HTMLElement).scrollTop))
      .toBeGreaterThan(100)
  })

  test('a press on an option chooses it: input then change, once each, the list shuts and focus returns', async ({
    page: p,
  }) => {
    await serve(p)
    await p.click(trigger)
    await p.getByRole('option', { name: 'Owner' }).click()
    await expect.poll(() => isOpen(p)).toBe(false)
    expect(await value(p)).toBe('owner')
    expect(await shown(p)).toBe('Owner')
    expect(await log(p)).toEqual(['open:true', 'input:owner', 'change:owner', 'open:false'])
    expect(await p.evaluate(() => document.activeElement?.matches('[data-glass-select-trigger]'))).toBe(true)
  })

  test('choosing what is chosen says nothing, and a disabled option cannot be chosen', async ({ page: p }) => {
    await serve(p)
    await p.click(trigger)
    await p.getByRole('option', { name: 'Viewer' }).click({ force: true })
    expect(await isOpen(p)).toBe(true)
    await p.getByRole('option', { name: 'Editor' }).click()
    await p.click(trigger)
    await p.getByRole('option', { name: 'Editor' }).click()
    expect((await log(p)).filter((entry) => !entry.startsWith('open'))).toEqual(['input:editor', 'change:editor'])
  })
})

// Theirs since 3.4.25: the first eight options start one after another, the rest with the eighth, and then the list scrolls.
test.describe('select: its options come in one after another', () => {
  test('60 ms apart up to the eighth, the rest with it; a group name with its first option', async ({ page: p }) => {
    await serve(p, `${optionsOf(3)}<optgroup label="More">${optionsOf(9)}</optgroup>`)
    await p.click(trigger)
    const { delays, name, rise } = await arrival(p)
    // (The first when the popup is 85% open.)
    expect(delays).toEqual([96, 156, 216, 276, 336, 396, 456, 516, 516, 516, 516, 516])
    expect(name).toBe(276)
    expect(rise).toBe('long')
  })

  test('hidden and 6 px low until then; a list that fits shows no scrollbar for them, a long one scrolls at once', async ({
    page: p,
  }) => {
    await serve(p, optionsOf(4))
    const first = await p.evaluate(() => {
      // In one task: no time passes between the press and what is read.
      ;(document.querySelector('[data-glass-select-trigger]') as HTMLElement).click()
      const list = document.querySelector('[data-glass-select-list]') as HTMLElement
      const { opacity, translate } = getComputedStyle(list.lastElementChild as HTMLElement)
      return { opacity, translate, overflow: getComputedStyle(list).overflowY, rise: list.dataset['glassRise'] }
    })
    expect(first).toEqual({ opacity: '0', translate: '0px 6px', overflow: 'hidden', rise: 'fits' })
    await expect
      .poll(() =>
        p.evaluate(() => {
          const list = document.querySelector('[data-glass-select-list]') as HTMLElement
          const { opacity, translate } = getComputedStyle(list.lastElementChild as HTMLElement)
          return { opacity, translate, overflow: getComputedStyle(list).overflowY }
        }),
      )
      .toEqual({ opacity: '1', translate: 'none', overflow: 'auto' })
    await serve(p, optionsOf(40))
    await p.click(trigger)
    expect(
      await p.evaluate(() => getComputedStyle(document.querySelector('[data-glass-select-list]') as Element).overflowY),
    ).toBe('auto')
  })

  test('in 250 ms and less at the quick tempo', async ({ page: p }) => {
    await serve(p, optionsOf(9))
    await p.evaluate(() => {
      ;(window as unknown as SelectWindow).sel.setTempo('quick')
    })
    await p.click(trigger)
    const { delays } = await arrival(p)
    expect(delays[0]).toBe(60)
    expect((delays[7] ?? 0) - (delays[0] ?? 0)).toBe(198)
    expect(delays[8]).toBe(delays[7])
  })

  test('there at once when a key opened it, and under reduced motion', async ({ page: p }) => {
    await serve(p, optionsOf(9))
    await p.focus(trigger)
    await p.keyboard.press('Enter')
    expect(await arrival(p)).toEqual({ delays: Array.from({ length: 9 }, () => 0), name: null, rise: undefined })
    await p.keyboard.press('Escape')
    await expect.poll(() => isOpen(p)).toBe(false)
    await p.emulateMedia({ reducedMotion: 'reduce' })
    await p.click(trigger)
    expect((await arrival(p)).delays).toEqual(Array.from({ length: 9 }, () => 0))
  })

  test('a list made again on the way goes on from where it was', async ({ page: p }) => {
    await p.clock.install()
    await serve(p, optionsOf(9))
    await p.clock.pauseAt((await p.evaluate(() => Date.now())) + 1000)
    await p.click(trigger)
    await p.clock.runFor(200)
    await p.evaluate(() => {
      ;(window as unknown as SelectWindow).sel.sync()
    })
    expect((await arrival(p)).delays.slice(0, 3)).toEqual([-104, -44, 16])
  })
})

test.describe('select: keys', () => {
  test('the arrows or Enter on the button open it; the arrows skip disabled options; Enter chooses', async ({
    page: p,
  }) => {
    await serve(p)
    await p.focus(trigger)
    await p.keyboard.press('ArrowDown')
    expect(await isOpen(p)).toBe(true)
    // Nothing is chosen yet: the first option that can be chosen is.
    expect(await focusedText(p)).toBe('Admin')
    await p.keyboard.press('ArrowDown')
    expect(await focusedText(p)).toBe('Editor')
    await p.keyboard.press('ArrowDown')
    expect(await focusedText(p)).toBe('Owner')
    await p.keyboard.press('End')
    expect(await focusedText(p)).toBe('Bot')
    await p.keyboard.press('ArrowDown')
    expect(await focusedText(p)).toBe('Bot')
    await p.keyboard.press('Home')
    expect(await focusedText(p)).toBe('Admin')
    await p.keyboard.press('Enter')
    await expect.poll(() => isOpen(p)).toBe(false)
    expect(await value(p)).toBe('admin')
    await p.keyboard.press('Space')
    expect(await isOpen(p)).toBe(true)
    expect(await focusedText(p)).toBe('Admin')
  })

  test('in forced colours the focused option has a ring: its highlight is a background the system paints over', async ({
    page: p,
  }) => {
    await p.emulateMedia({ forcedColors: 'active' })
    await serve(p)
    test.skip(!(await p.evaluate(() => matchMedia('(forced-colors: active)').matches)), 'No forced colours here.')
    await p.focus(trigger)
    await p.keyboard.press('ArrowDown')
    expect(await focusedText(p)).toBe('Admin')
    expect(await p.evaluate(() => getComputedStyle(document.activeElement as Element).outlineStyle)).toBe('solid')
  })

  test('typing in the list finds an option; Escape and a press outside close without choosing', async ({ page: p }) => {
    await serve(p)
    await p.focus(trigger)
    await p.keyboard.press('Enter')
    await p.keyboard.type('ow')
    expect(await focusedText(p)).toBe('Owner')
    await p.keyboard.press('Escape')
    await expect.poll(() => isOpen(p)).toBe(false)
    expect(await value(p)).toBe('')
    expect(await p.evaluate(() => document.activeElement?.matches('[data-glass-select-trigger]'))).toBe(true)
    await p.click(trigger)
    await p.click('#other')
    await expect.poll(() => isOpen(p)).toBe(false)
    expect(await value(p)).toBe('')
    await p.focus(trigger)
    await p.keyboard.press('Enter')
    await p.keyboard.press('Tab')
    await expect.poll(() => isOpen(p)).toBe(false)
    expect(await value(p)).toBe('')
  })

  test('typing on the shut button chooses what it finds, as a native select does', async ({ page: p }) => {
    await p.clock.install()
    await serve(p)
    await p.focus(trigger)
    // The page's clock stands still from here: the 500 ms the typed word is kept are counted in its time alone.
    await p.clock.pauseAt((await p.evaluate(() => Date.now())) + 1000)
    await p.keyboard.type('e')
    expect(await value(p)).toBe('editor')
    expect(await isOpen(p)).toBe(false)
    await p.clock.runFor(600)
    await p.keyboard.type('g')
    expect(await value(p)).toBe('guest')
    expect((await log(p)).filter((entry) => entry.startsWith('change'))).toEqual(['change:editor', 'change:guest'])
  })
})

test.describe('select: the page changes it', () => {
  test('options added to the select are in the list, and a value set by a script shows after sync()', async ({
    page: p,
  }) => {
    await serve(p)
    await p.evaluate(() => {
      const select = document.querySelector('#role') as HTMLSelectElement
      select.append(new Option('Auditor', 'auditor'))
      select.value = 'auditor'
      ;(window as unknown as SelectWindow).sel.sync()
    })
    expect(await shown(p)).toBe('Auditor')
    await p.click(trigger)
    expect(await p.getByRole('option', { name: 'Auditor' }).getAttribute('aria-selected')).toBe('true')
  })

  test('a select with several choices is refused', async ({ page: p }) => {
    await serve(p)
    const thrown = await p.evaluate(() => {
      const select = document.createElement('select')
      select.multiple = true
      document.body.append(select)
      try {
        ;(window as unknown as SelectWindow).lg.createSelect(select)
        return ''
      } catch (error) {
        return (error as Error).name
      }
    })
    expect(thrown).toBe('TypeError')
  })
})

test.describe('select: tiers and teardown', () => {
  test('its list is the css tier card when WebGL2 is off', async ({ page: p }) => {
    await p.addInitScript(() => {
      HTMLCanvasElement.prototype.getContext = () => null
    })
    await serve(p)
    await p.click(trigger)
    const material = await p.evaluate(() => {
      const popup = document.querySelector('[data-glass-popup="select"]') as HTMLElement
      return { tier: popup.dataset['glassTier'], canvas: popup.querySelector('canvas') !== null }
    })
    expect(material.canvas).toBe(false)
    expect(['css', 'svg']).toContain(material.tier)
  })

  test('destroy takes the button and the list away and gives the select back', async ({ page: p }) => {
    await serve(p)
    await p.click(trigger)
    await p.evaluate(() => {
      ;(window as unknown as SelectWindow).sel.destroy()
    })
    expect(await p.locator('[data-glass-select-trigger]').count()).toBe(0)
    expect(await p.locator('[data-glass-popup]').count()).toBe(0)
    const after = await p.evaluate(() => ({
      select: (document.querySelector('#role') as HTMLElement).getAttributeNames(),
      label: (document.querySelector('#lab') as HTMLElement).getAttributeNames(),
    }))
    expect(after.select.toSorted()).toEqual(['id', 'name'])
    expect(after.label.toSorted()).toEqual(['for', 'id'])
  })
})

test('in a short window the whole popup stays in it, its padding too', async ({ page: p }) => {
  await p.setViewportSize({ width: 800, height: 300 })
  await serve(p, optionsOf(40))
  await p.click(trigger)
  const popup = '[data-glass-popup="select"]'
  await p.waitForFunction((s) => document.querySelector(s)!.getAnimations().length === 0, popup)
  const box = (await p.locator(popup).boundingBox())!
  expect(box.y + box.height).toBeLessThanOrEqual(292.5)
  // (It is moved up when it is too tall: over the gap to the button.)
  const button = (await p.locator(trigger).boundingBox())!
  expect(box.y - (button.y + button.height)).toBeGreaterThan(11)
})
