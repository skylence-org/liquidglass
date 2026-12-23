import { expect, test, type Page } from '@playwright/test'

// createSelect with `search` (select-search.ts, select-match.ts): a field over the options that narrows them.
const ORIGIN = 'https://liquidglass.test'

type Lg = typeof import('../src/index.ts')
type Options = NonNullable<Parameters<Lg['createSelect']>[1]>
type SelectWindow = Window & { lg: Lg; sel: ReturnType<Lg['createSelect']>; log: string[] }

const CITIES = `<option value="" disabled selected hidden>Pick a city</option>
<option value="any">Anywhere</option>
<optgroup label="Türkiye"><option value="ankara">Ankara</option><option value="izmir">İzmir</option></optgroup>
<optgroup label="Germany"><option value="berlin">Berlin</option><option value="hamburg" disabled>Hamburg</option><option value="munich">Munich</option></optgroup>
<optgroup label="Spain"><option value="madrid">Madrid</option><option value="seville">Seville</option></optgroup>`

const html = (options: string, top: number, given: Options): string =>
  `<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="/glass.css"></head>
<body style="margin:0;background:#fff;font-family:ui-sans-serif,system-ui,sans-serif;line-height:1.5">
<form id="form" style="position:absolute;left:40px;top:${top}px;width:260px">
<label for="city">City</label>
<select id="city" name="city">${options}</select>
</form>
<button id="other" style="position:absolute;left:500px;top:20px">Other</button>
<script type="module">
  import * as lg from '/core.mjs'
  window.lg = lg
  window.log = []
  const select = document.querySelector('#city')
  for (const type of ['input', 'change', 'submit'])
    document.querySelector('#form').addEventListener(type, (event) => {
      event.preventDefault()
      window.log.push(type + ':' + event.target.id)
    })
  window.sel = lg.createSelect(select, { search: 'Search cities', ...${JSON.stringify(given)} })
  document.body.dataset.ready = ''
</script></body></html>`

async function serve(p: Page, given: Options = {}, options = CITIES, top = 60): Promise<void> {
  await p.route(`${ORIGIN}/glass.css`, (route) =>
    route.fulfill({ path: 'packages/core/glass.css', contentType: 'text/css' }),
  )
  await p.route(`${ORIGIN}/core.mjs`, (route) =>
    route.fulfill({ path: 'packages/core/dist/index.mjs', contentType: 'text/javascript' }),
  )
  await p.route(`${ORIGIN}/`, (route) => route.fulfill({ contentType: 'text/html', body: html(options, top, given) }))
  await p.goto(`${ORIGIN}/`)
  await p.waitForSelector('body[data-ready]', { state: 'attached' })
}

const field = '[data-glass-select-search] input'
/** Opens the list from the keyboard, with focus on its button. */
async function open(p: Page): Promise<void> {
  await p.focus('[data-glass-select-trigger]')
  await p.keyboard.press('Enter')
  await expect(p.locator(field)).toBeFocused()
}

type State = { open: boolean; rows: string[]; groups: string[]; at: string | null; empty: string; told: string }
/** What the list shows, the row the arrows are on (as the field says it), and what a screen reader is told. */
const state = (p: Page): Promise<State> =>
  p.evaluate(() => {
    const popup = document.querySelector('[data-glass-popup="select"]') as HTMLElement
    const texts = (of: string): string[] => [...popup.querySelectorAll(of)].map((element) => element.textContent)
    const id = popup.querySelector('input')?.getAttribute('aria-activedescendant') ?? null
    return {
      open: popup.matches(':popover-open'),
      rows: texts('[data-glass-select-option]'),
      groups: texts('[data-glass-select-label]'),
      at: id === null ? null : (document.querySelector(`#${id}`)?.textContent ?? 'no such row'),
      empty: texts('[data-glass-select-empty]').join(''),
      told: texts('[role="status"]').join(''),
    }
  })
const value = (p: Page): Promise<string> =>
  p.evaluate(() => (document.querySelector('#city') as HTMLSelectElement).value)
const log = (p: Page): Promise<string[]> => p.evaluate(() => (window as unknown as SelectWindow).log)

const ALL = ['Anywhere', 'Ankara', 'İzmir', 'Berlin', 'Hamburg', 'Munich', 'Madrid', 'Seville']

test.describe('select with a search field', () => {
  test('is a dialog named as the select, with a combobox and its listbox; focus is in the field', async ({
    page: p,
  }) => {
    await serve(p)
    await open(p)
    await expect(p.getByRole('dialog', { name: 'City' })).toBeVisible()
    await expect(p.getByRole('combobox', { name: 'Search cities' })).toBeFocused()
    await expect(p.getByRole('listbox', { name: 'City' })).toBeVisible()
    await expect(p.getByRole('group', { name: 'Türkiye' }).getByRole('option')).toHaveCount(2)
    const info = await p.evaluate((selector) => {
      const input = document.querySelector(selector) as HTMLInputElement
      const list = document.querySelector('[role="listbox"]') as HTMLElement
      return {
        placeholder: input.placeholder,
        controls: input.getAttribute('aria-controls') === list.id,
        expanded: input.getAttribute('aria-expanded'),
        popup: document.querySelector('[data-glass-select-trigger]')?.getAttribute('aria-haspopup'),
        form: input.form,
      }
    }, field)
    expect(info).toEqual({
      placeholder: 'Search cities',
      controls: true,
      expanded: 'true',
      popup: 'dialog',
      form: null,
    })
    expect(await state(p)).toEqual({
      open: true,
      rows: ALL,
      groups: ['Türkiye', 'Germany', 'Spain'],
      at: 'Anywhere',
      empty: '',
      told: '',
    })
  })

  test('typing narrows the list by an option or its group, says how many there are, and what matched stands out', async ({
    page: p,
  }) => {
    await serve(p)
    await open(p)
    await p.keyboard.type('IZ')
    expect(await state(p)).toMatchObject({ rows: ['İzmir'], groups: ['Türkiye'], at: 'İzmir', told: '1 result' })
    const rest = await p.evaluate(() =>
      [...document.querySelectorAll('[data-glass-select-rest]')].map((part) => part.textContent),
    )
    expect(rest).toEqual(['mir'])
    await p.fill(field, 'spain')
    expect(await state(p)).toMatchObject({
      rows: ['Madrid', 'Seville'],
      groups: ['Spain'],
      at: 'Madrid',
      told: '2 results',
    })
    await p.fill(field, ' ')
    expect(await state(p)).toMatchObject({ rows: ALL, told: '' })
  })

  test('says so when nothing matches, and Enter takes nothing', async ({ page: p }) => {
    await serve(p)
    await open(p)
    await p.keyboard.type('zz')
    expect(await state(p)).toEqual({
      open: true,
      rows: [],
      groups: [],
      at: null,
      empty: 'No results',
      told: 'No results',
    })
    await expect(p.locator('[role="listbox"]')).toBeHidden()
    expect(await p.getAttribute(field, 'aria-expanded')).toBe('false')
    await p.keyboard.press('Enter')
    expect((await state(p)).open).toBe(true)
    expect(await log(p)).toEqual([])
  })

  test('in your words: `empty` shows and is told, and `status` says how many there are', async ({ page: p }) => {
    await serve(p, { empty: 'Geen stad' })
    await open(p)
    await p.keyboard.type('zz')
    expect(await state(p)).toMatchObject({ empty: 'Geen stad', told: 'Geen stad' })
    await p.evaluate(() => {
      const { lg, sel } = window as unknown as SelectWindow
      sel.destroy()
      lg.createSelect(document.querySelector('#city') as HTMLSelectElement, {
        search: 'Zoek',
        empty: 'Geen stad',
        status: (results) => `${results} gevonden`,
      })
    })
    await open(p)
    await p.keyboard.type('zz')
    expect(await state(p)).toMatchObject({ empty: 'Geen stad', told: '0 gevonden' })
    await p.fill(field, 'berl')
    expect(await state(p)).toMatchObject({ empty: '', told: '1 gevonden' })
  })

  test('the arrows go over the options and round, past a disabled one; Enter chooses and the page hears the select alone', async ({
    page: p,
  }) => {
    await serve(p)
    await open(p)
    const after = async (key: string): Promise<string | null> => {
      await p.keyboard.press(key)
      return (await state(p)).at
    }
    const down = 'ArrowDown'
    expect([await after('ArrowUp'), await after(down), await after(down)]).toEqual(['Seville', 'Anywhere', 'Ankara'])
    expect([await after(down), await after(down), await after(down)]).toEqual(['İzmir', 'Berlin', 'Munich'])
    await expect(p.locator(field)).toBeFocused()
    await p.keyboard.type('mad')
    await p.keyboard.press('Enter')
    expect(await value(p)).toBe('madrid')
    expect((await state(p)).open).toBe(false)
    await expect(p.locator('[data-glass-select-trigger]')).toBeFocused()
    expect(await log(p)).toEqual(['input:city', 'change:city'])
  })

  // Safari sends the Enter that ends a composition after it, with `isComposing` false and the key code 229.
  test('the keys of an input method choose nothing and shut nothing', async ({ page: p }) => {
    await serve(p)
    await open(p)
    await p.evaluate((selector) => {
      const input = document.querySelector(selector) as HTMLInputElement
      for (const init of [
        { key: 'Enter', keyCode: 229 },
        { key: 'Enter', isComposing: true },
        { key: 'Escape', keyCode: 229 },
      ])
        input.dispatchEvent(new KeyboardEvent('keydown', { ...init, bubbles: true, cancelable: true }))
    }, field)
    expect(await state(p)).toMatchObject({ open: true, rows: ALL })
    expect(await log(p)).not.toContainEqual(expect.stringContaining('change'))
  })

  test('opens on the chosen option, with nothing typed, and clearing the field goes back to it', async ({
    page: p,
  }) => {
    await serve(p)
    await p.evaluate(() => {
      ;(document.querySelector('#city') as HTMLSelectElement).value = 'berlin'
      ;(window as unknown as SelectWindow).sel.sync()
    })
    await open(p)
    expect((await state(p)).at).toBe('Berlin')
    await p.keyboard.type('se')
    expect((await state(p)).at).toBe('Seville')
    await p.fill(field, '')
    expect((await state(p)).at).toBe('Berlin')
    await p.keyboard.type('se')
    await p.keyboard.press('Escape')
    expect(await state(p)).toMatchObject({ open: false })
    expect(await value(p)).toBe('berlin')
    await open(p)
    expect(await p.inputValue(field)).toBe('')
    expect(await state(p)).toMatchObject({ rows: ALL, at: 'Berlin' })
  })

  test("Home, End and Space are the text's, not the list's; Tab shuts the list and goes on", async ({ page: p }) => {
    await serve(p)
    await open(p)
    await p.keyboard.type('m')
    await p.keyboard.press('ArrowDown')
    const { at } = await state(p)
    // (Where the caret goes is the system's: a Mac's Home and End leave it.)
    await p.keyboard.press('Home')
    await p.keyboard.press('End')
    expect((await state(p)).at).toBe(at)
    await p.keyboard.press('Space')
    expect((await p.inputValue(field)).replace(' ', '')).toBe('m')
    expect((await p.inputValue(field)).length).toBe(2)
    expect((await state(p)).open).toBe(true)
    await p.keyboard.press('Tab')
    expect((await state(p)).open).toBe(false)
    expect(await value(p)).toBe('')
  })

  test("a press on a group's name keeps focus in the field; one on an option chooses it", async ({ page: p }) => {
    await serve(p)
    await open(p)
    await p.getByText('Germany', { exact: true }).click()
    await expect(p.locator(field)).toBeFocused()
    await p.getByRole('option', { name: 'Hamburg' }).click({ force: true })
    expect(await state(p)).toMatchObject({ open: true })
    await p.getByRole('option', { name: 'Munich' }).hover()
    expect((await state(p)).at).toBe('Munich')
    await p.getByRole('option', { name: 'Munich' }).click()
    expect(await value(p)).toBe('munich')
  })

  test('options the page changes meanwhile are searched too, and the arrows stay where they were', async ({
    page: p,
  }) => {
    await serve(p)
    await open(p)
    await p.keyboard.type('ma')
    expect(await state(p)).toMatchObject({ rows: ['Berlin', 'Hamburg', 'Munich', 'Madrid'], at: 'Berlin' })
    await p.keyboard.press('ArrowDown')
    await p.evaluate(() => {
      document.querySelector('#city')?.append(new Option('Mainz', 'mainz'), new Option('Oslo', 'oslo'))
    })
    await expect.poll(async () => (await state(p)).rows).toEqual(['Berlin', 'Hamburg', 'Munich', 'Madrid', 'Mainz'])
    expect((await state(p)).at).toBe('Munich')
  })

  test('is as wide as the button whatever it lists, and cuts a long label short', async ({ page: p }) => {
    const long = `<option value="long">${'A very long name of a city '.repeat(6)}</option>${CITIES}`
    await serve(p, {}, long)
    await open(p)
    const widths = (): Promise<number[]> =>
      p.evaluate(() =>
        ['[data-glass-select-trigger]', '[data-glass-popup="select"]'].map((selector) =>
          Math.round((document.querySelector(selector) as HTMLElement).offsetWidth),
        ),
      )
    expect(await widths()).toEqual([260, 260])
    await p.keyboard.type('mad')
    expect(await widths()).toEqual([260, 260])
  })

  test('fits a short window: the list gives way, not the 12 px to the button', async ({ page: p }) => {
    await p.setViewportSize({ width: 340, height: 360 })
    await serve(p, {}, CITIES, 40)
    await open(p)
    const box = await p.evaluate(() => {
      const popup = document.querySelector('[data-glass-popup="select"]') as HTMLElement
      const button = document.querySelector('[data-glass-select-trigger]') as HTMLElement
      return {
        gap: Math.round(popup.offsetTop - button.getBoundingClientRect().bottom),
        below: window.innerHeight - popup.offsetTop - popup.offsetHeight,
      }
    })
    expect(box.gap).toBe(12)
    expect(box.below).toBeGreaterThanOrEqual(8)
  })

  test('a list that lies above its button stays there while typing makes it shorter', async ({ page: p }) => {
    await p.setViewportSize({ width: 800, height: 600 })
    await serve(p, {}, CITIES, 400)
    await open(p)
    const box = (): Promise<{ side: string | undefined; gap: number }> =>
      p.evaluate(() => {
        const popup = document.querySelector('[data-glass-popup="select"]') as HTMLElement
        const button = document.querySelector('[data-glass-select-trigger]') as HTMLElement
        return {
          side: popup.dataset['side'],
          gap: Math.round(button.getBoundingClientRect().top - popup.offsetTop - popup.offsetHeight),
        }
      })
    expect(await box()).toEqual({ side: 'top', gap: 12 })
    await p.keyboard.type('berl')
    await expect.poll(box).toEqual({ side: 'top', gap: 12 })
  })
})

test.describe('select without one', () => {
  test('is a listbox as it was: no field, no dialog, focus on the options', async ({ page: p }) => {
    await serve(p, { search: '' })
    await p.focus('[data-glass-select-trigger]')
    await p.keyboard.press('Enter')
    const info = await p.evaluate(() => ({
      fields: document.querySelectorAll('[data-glass-popup="select"] input, [role="dialog"], [role="status"]').length,
      popup: document.querySelector('[data-glass-select-trigger]')?.getAttribute('aria-haspopup'),
      focus: document.activeElement?.textContent,
    }))
    expect(info).toEqual({ fields: 0, popup: 'listbox', focus: 'Anywhere' })
  })
})
