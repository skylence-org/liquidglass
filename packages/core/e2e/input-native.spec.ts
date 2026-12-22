import { expect, test, type Page } from '@playwright/test'

// What a native text field does, in createInput's field: Liquid Glass UI's GlassInput is a wrapper
// over a native input, and these are the parts of it that the pictures cannot show. Their review
// (findings/review/original-repo-code-review.md) found 8: a width class that loses to the built-in
// width, and a clear label that cannot be set. Both are tests here first.
const ORIGIN = 'https://liquidglass.test'
const CROSS =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17"/></svg>'

type Markup = {
  fieldset?: boolean
  attrs?: string
  host?: string
  before?: string
  label?: string
  options?: string
  wrap?: string
}

/** Serves a form with a field in it (glass.css, and the core from packages/core/dist), made on the css tier. */
async function open(
  p: Page,
  { fieldset = false, attrs = '', host = '', before = '', label = 'Clear', options = '', wrap = '' }: Markup = {},
): Promise<void> {
  await p.route(`${ORIGIN}/glass.css`, (route) =>
    route.fulfill({ path: 'packages/core/glass.css', contentType: 'text/css' }),
  )
  await p.route(`${ORIGIN}/core.mjs`, (route) =>
    route.fulfill({ path: 'packages/core/dist/index.mjs', contentType: 'text/javascript' }),
  )
  await p.route(`${ORIGIN}/`, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><html><head><link rel="stylesheet" href="/glass.css"><style>.mine { width: 200px }</style></head>
<body style="margin:0;font-family:sans-serif"><form id="form" style="padding:40px">
${fieldset ? '<fieldset id="set" style="border:0;padding:0;margin:0">' : ''}${wrap === '' ? '' : `<div ${wrap}>`}<div id="field" ${host}>${before}<input name="email" aria-label="Email" placeholder="Email" ${attrs}><button type="button" data-glass-clear aria-label="${label}">${CROSS}</button></div>${wrap === '' ? '' : '</div>'}${fieldset ? '</fieldset>' : ''}
<button id="submit">Send</button></form>
<script type="module">
  import { createInput } from '/core.mjs'
  window.createInput = createInput
  window.made = createInput(document.getElementById('field'), { ${options} })
  window.heard = 0
  document.querySelector('input').addEventListener('input', () => { window.heard++ })
</script></body></html>`,
    }),
  )
  await p.goto(`${ORIGIN}/`)
}

const field = (p: Page): ReturnType<Page['locator']> => p.locator('#field')
const clearButton = (p: Page): ReturnType<Page['locator']> => p.locator('#field [data-glass-clear]')

/**
 * Presses Send and resolves to how many animations each of `selectors` runs as the input hears its `invalid`: counted
 * in that event, after the glass's own listener, as Firefox can send it after the click has resolved and a 200 ms shake
 * can be over before a later look.
 */
async function shaken(p: Page, ...selectors: string[]): Promise<number[]> {
  const heard = p.locator('input').evaluate(
    (input, targets) =>
      new Promise<number[]>((resolve) => {
        input.addEventListener(
          'invalid',
          () => {
            resolve(targets.map((target) => document.querySelector(target)?.getAnimations().length ?? -1))
          },
          { once: true },
        )
      }),
    selectors,
  )
  await p.locator('#submit').click()
  return heard
}

/** Whether the clear button is out for the user (not aria-hidden, in the tab order). */
const out = (p: Page): Promise<boolean> =>
  p.evaluate(() => {
    const b = document.querySelector<HTMLElement>('[data-glass-clear]')
    return b !== null && !b.hasAttribute('aria-hidden') && b.tabIndex !== -1
  })

test('a width class on the field wins over the built-in width (their review 8)', async ({ page: p }) => {
  await open(p, { host: 'class="mine"' })
  expect((await field(p).boundingBox())?.width).toBe(200)
})

test('the built-in width is 18rem, and the field is as tall as its size says', async ({ page: p }) => {
  for (const [size, height] of [
    ['sm', 32],
    ['md', 40],
    ['lg', 48],
  ] as const) {
    // eslint-disable-next-line no-await-in-loop
    await open(p, { options: `size: '${size}'` })
    // eslint-disable-next-line no-await-in-loop
    const box = await field(p).boundingBox()
    expect(box?.width).toBe(288)
    expect(box?.height).toBe(height)
    // eslint-disable-next-line no-await-in-loop
    await p.unrouteAll()
  }
})

test('the clear button keeps the label the page gave it (their review 8)', async ({ page: p }) => {
  await open(p, { label: 'Effacer' })
  await p.locator('input').fill('abc')
  await expect(clearButton(p)).toHaveAttribute('aria-label', 'Effacer')
  await clearButton(p).click()
  await expect(clearButton(p)).toHaveAttribute('aria-label', 'Effacer')
})

test('the clear button is out while there is text, empties it with an input event, and focuses the field', async ({
  page: p,
}) => {
  await open(p)
  expect(await out(p)).toBe(false)
  await expect(field(p)).not.toHaveAttribute('data-filled')
  await p.locator('input').fill('abc')
  expect(await out(p)).toBe(true)
  await expect(field(p)).toHaveAttribute('data-filled', '')
  const before = await p.evaluate(() => (window as unknown as { heard: number }).heard)
  await clearButton(p).click()
  await expect(p.locator('input')).toHaveValue('')
  await expect(p.locator('input')).toBeFocused()
  expect(await p.evaluate(() => (window as unknown as { heard: number }).heard)).toBe(before + 1)
  expect(await out(p)).toBe(false)
  await expect(field(p)).not.toHaveAttribute('data-filled')
})

test('a value set by a script, and a form reset, show and hide the clear button', async ({ page: p }) => {
  await open(p)
  await p.evaluate(() => {
    document.querySelector('input')!.value = 'set by a script'
  })
  expect(await out(p)).toBe(true)
  await p.evaluate(() => {
    document.forms[0]!.reset()
  })
  await expect(p.locator('input')).toHaveValue('')
  expect(await out(p)).toBe(false)
})

test('disabled and read-only fields have no clear button to press', async ({ page: p }) => {
  await open(p, { attrs: 'value="abc" readonly' })
  expect(await out(p)).toBe(false)
  await p.evaluate(() => {
    document.querySelector('input')!.readOnly = false
  })
  expect(await out(p)).toBe(true)
  await p.evaluate(() => {
    document.querySelector('input')!.disabled = true
  })
  expect(await out(p)).toBe(false)
  await expect(field(p)).toHaveCSS('opacity', '0.4')
  await expect(field(p)).toHaveCSS('cursor', 'not-allowed')
})

test('a fieldset around the field disables it as it does a native input, and enables it again', async ({ page: p }) => {
  await open(p, { attrs: 'value="abc"', fieldset: true })
  expect(await out(p)).toBe(true)
  await p.evaluate(() => {
    document.querySelector<HTMLFieldSetElement>('#set')!.disabled = true
  })
  await expect.poll(() => out(p)).toBe(false)
  await expect(field(p)).toHaveCSS('opacity', '0.4')
  await clearButton(p).dispatchEvent('click')
  await expect(p.locator('input')).toHaveValue('abc')
  await p.evaluate(() => {
    document.querySelector<HTMLFieldSetElement>('#set')!.disabled = false
  })
  await expect.poll(() => out(p)).toBe(true)
  await expect(field(p)).toHaveCSS('opacity', '1')
})

test('pressing a start slot focuses the field, and the text keeps its own press', async ({ page: p }) => {
  await open(p, { before: '<span data-glass-start id="start">https://</span>' })
  await p.locator('#start').click()
  await expect(p.locator('input')).toBeFocused()
})

test('type, name and the form belong to the native input: it submits with the form', async ({ page: p }) => {
  await open(p, { attrs: 'type="email" required' })
  await p.locator('input').fill('someone@example.com')
  const data = await p.evaluate(() => Object.fromEntries(new FormData(document.forms[0])))
  expect(data).toEqual({ email: 'someone@example.com' })
})

test('the css tier is drawn without WebGL: its height, its pill, its edge and its tier mark', async ({ page: p }) => {
  await open(p)
  await expect(field(p)).toHaveAttribute('data-glass-tier', 'css')
  await expect(field(p)).toHaveCSS('border-top-left-radius', '9999px')
  await expect(field(p)).toHaveCSS('border-top-width', '1px')
  await expect(field(p)).toHaveCSS('border-top-color', 'rgba(0, 0, 0, 0.1)')
  expect(await p.locator('#field canvas').count()).toBe(0)
})

test('the focus ring is on the field while the text has the focus, and the text has none of its own', async ({
  page: p,
}) => {
  await open(p)
  await p.keyboard.press('Tab')
  await expect(p.locator('input')).toBeFocused()
  await expect(field(p)).toHaveCSS('outline-style', 'solid')
  await expect(field(p)).toHaveCSS('outline-width', '2px')
  await expect(p.locator('input')).toHaveCSS('outline-style', 'none')
})

test('a failed submit shakes the field, and so does aria-invalid coming on', async ({ page: p }) => {
  await open(p, { attrs: 'required' })
  expect(await field(p).evaluate((e) => e.getAnimations().length)).toBe(0)
  expect(await shaken(p, '#field')).toEqual([1])
  // Its 200 ms are the browser's own time, which a busy machine stretches: it ends, however long that takes.
  await expect.poll(() => field(p).evaluate((e) => e.getAnimations().length)).toBe(0)
  // Counted in the same step, a microtask on: after the one that tells the glass of the attribute.
  const marked = await p.locator('input').evaluate(async (e) => {
    e.setAttribute('aria-invalid', 'true')
    await Promise.resolve()
    return document.querySelector('#field')?.getAnimations().length
  })
  expect(marked).toBe(1)
})

test('what shakes is the nearest data-glass-shake, and not under reduced motion', async ({ page: p }) => {
  await open(p, { attrs: 'required', wrap: 'id="group" data-glass-shake' })
  expect(await shaken(p, '#group', '#field')).toEqual([1, 0])
  await p.unrouteAll()
  await p.emulateMedia({ reducedMotion: 'reduce' })
  await open(p, { attrs: 'required' })
  expect(await shaken(p, '#field')).toEqual([0])
})

test('shake: false never shakes', async ({ page: p }) => {
  await open(p, { attrs: 'required', options: 'shake: false' })
  expect(await shaken(p, '#field')).toEqual([0])
})

test('destroy leaves the element as it was, and the clear button does nothing more', async ({ page: p }) => {
  await open(p, { attrs: 'value="abc"' })
  await p.evaluate(() => {
    ;(window as unknown as { made: { destroy(): void } }).made.destroy()
  })
  await expect(field(p)).not.toHaveAttribute('data-glass-input')
  await expect(field(p)).not.toHaveAttribute('data-filled')
  await expect(field(p)).not.toHaveAttribute('data-glass-size')
  expect(await p.locator('#field canvas').count()).toBe(0)
  await clearButton(p).dispatchEvent('click')
  await expect(p.locator('input')).toHaveValue('abc')
})

test('destroy gives the clear button back what the page gave it', async ({ page: p }) => {
  await open(p)
  expect(await out(p)).toBe(false)
  await p.evaluate(() => {
    ;(window as unknown as { made: { destroy(): void } }).made.destroy()
  })
  await expect(clearButton(p)).not.toHaveAttribute('aria-hidden')
  await expect(clearButton(p)).not.toHaveAttribute('tabindex')
})

test('a second createInput on the same element returns the first', async ({ page: p }) => {
  await open(p)
  expect(
    await p.evaluate(() => {
      const w = window as unknown as { createInput(e: Element): unknown; made: unknown }
      return w.createInput(document.querySelector('#field')!) === w.made
    }),
  ).toBe(true)
})
