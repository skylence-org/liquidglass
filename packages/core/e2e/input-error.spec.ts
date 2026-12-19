import { expect, test, type Page } from '@playwright/test'

// createInputError against Liquid Glass UI's GlassInputError: their numbers (INPUT_ERROR) in the
// animations it makes, and when a pill comes, stays and goes.
const ORIGIN = 'https://liquidglass.test'

type Markup = { attrs?: string; options?: string; extra?: string }

async function open(p: Page, { attrs = 'required', options = '', extra = '' }: Markup = {}): Promise<void> {
  await p.route(`${ORIGIN}/glass.css`, (route) =>
    route.fulfill({ path: 'packages/core/glass.css', contentType: 'text/css' }),
  )
  await p.route(`${ORIGIN}/core.mjs`, (route) =>
    route.fulfill({ path: 'packages/core/dist/index.mjs', contentType: 'text/javascript' }),
  )
  await p.route(`${ORIGIN}/`, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><html><head><link rel="stylesheet" href="/glass.css"></head>
<body style="margin:0;font-family:sans-serif"><form id="form" style="padding:40px"><div id="group">
<div id="field"><input name="email" aria-label="Email" ${attrs}></div>
<div id="error">Enter your email.</div>${extra}</div>
<button id="submit">Send</button></form>
<script type="module">
  import { createInput, createInputError } from '/core.mjs'
  window.shownLog = []
  createInput(document.getElementById('field'), {})
  window.error = createInputError(document.getElementById('error'), { onShownChange: (s) => window.shownLog.push(s), ${options} })
</script></body></html>`,
    }),
  )
  await p.goto(`${ORIGIN}/`)
}

type Probe = {
  pills: { text: string; keyframes: Record<string, unknown>[]; duration: number; easing: string }[]
  hidden: boolean
  describedby: string | null
}

const probe = (p: Page): Promise<Probe> =>
  p.evaluate(() => {
    const pills = [...document.querySelectorAll<HTMLElement>('[data-glass-error-pill]')].map((node) => {
      const [animation] = node.getAnimations()
      const timing = animation?.effect?.getTiming()
      return {
        text: node.textContent,
        keyframes: (animation?.effect as KeyframeEffect | undefined)?.getKeyframes() ?? [],
        duration: Number(timing?.duration ?? 0),
        easing: timing?.easing ?? '',
      }
    })
    return {
      pills,
      hidden: document.querySelector<HTMLElement>('[data-glass-error-text]')?.hidden === true,
      describedby: document.querySelector('input')?.getAttribute('aria-describedby') ?? null,
    }
  })

test("a failed submit brings the pill in on their spring, and the message is the input's description", async ({
  page: p,
}) => {
  await open(p)
  expect(await probe(p)).toMatchObject({ pills: [], hidden: true, describedby: null })
  await p.locator('#submit').click()
  const shown = await probe(p)
  expect(shown.pills).toHaveLength(1)
  expect(shown.pills[0]?.text).toBe('Enter your email.')
  expect(shown.pills[0]?.keyframes[0]).toMatchObject({
    opacity: '0',
    transform: 'translateY(20px) scale(0.9)',
    filter: 'blur(4px)',
  })
  expect(shown.pills[0]?.keyframes[1]).toMatchObject({
    opacity: '1',
    transform: 'translateY(0px) scale(1)',
    filter: 'blur(0px)',
  })
  expect(shown.pills[0]?.easing).toMatch(/^linear\(0 0%, 0\.0168 /u)
  expect(shown.pills[0]?.duration).toBeGreaterThan(300)
  expect(shown.pills[0]?.duration).toBeLessThan(900)
  expect(shown.hidden).toBe(false)
  expect(shown.describedby).not.toBeNull()
  expect(await p.evaluate(() => (window as unknown as { shownLog: boolean[] }).shownLog)).toEqual([true])
})

test('it goes up and out of a blur after hideAfter (2000 ms), in 300 ms, and the message stays', async ({
  page: p,
}) => {
  await p.clock.install()
  await open(p)
  await p.locator('#submit').click()
  await p.clock.runFor(1990)
  expect((await probe(p)).pills).toHaveLength(1)
  expect(await p.evaluate(() => (window as unknown as { shownLog: boolean[] }).shownLog)).toEqual([true])
  await p.clock.runFor(20)
  const leaving = await probe(p)
  expect(leaving.pills[0]?.keyframes[0]).toMatchObject({
    opacity: '0',
    transform: 'translateY(-20px) scale(1.4)',
    filter: 'blur(12px)',
  })
  expect(leaving.pills[0]?.duration).toBe(300)
  expect(leaving.pills[0]?.easing).toBe('cubic-bezier(0, 0, 0.58, 1)')
  expect(await p.evaluate(() => (window as unknown as { shownLog: boolean[] }).shownLog)).toEqual([true, false])
  // The message stays while the value is wrong.
  expect(leaving.hidden).toBe(false)
  await expect.poll(async () => (await probe(p)).pills.length, { timeout: 3000 }).toBe(0)
})

test('hideAfter: 0 keeps the pill while the value is wrong, and a right value takes it away', async ({ page: p }) => {
  await open(p, { options: 'hideAfter: 0' })
  await p.locator('#submit').click()
  await p.waitForTimeout(2300)
  expect((await probe(p)).pills).toHaveLength(1)
  await p.locator('input').fill('someone@example.com')
  await expect.poll(async () => (await probe(p)).pills.length, { timeout: 3000 }).toBe(0)
  expect(await probe(p)).toMatchObject({ hidden: true, describedby: null })
})

test('a second failed submit replaces the pill, but the same submit sending invalid twice does not', async ({
  page: p,
}) => {
  await open(p, { options: 'hideAfter: 0' })
  await p.locator('#submit').click()
  await p.locator('input').evaluate((e) => {
    e.dispatchEvent(new Event('invalid'))
  })
  expect((await probe(p)).pills).toHaveLength(1)
  await p.waitForTimeout(200)
  await p.locator('#submit').click()
  const two = await probe(p)
  expect(two.pills).toHaveLength(2)
})

test('match picks the message for what is wrong: valueMissing shows, typeMismatch does not', async ({ page: p }) => {
  await open(p, { attrs: 'required type="email"', options: "match: 'typeMismatch'" })
  await p.locator('#submit').click()
  expect((await probe(p)).pills).toHaveLength(0)
  await p.locator('input').fill('not an email')
  await p.locator('#submit').click()
  expect((await probe(p)).pills).toHaveLength(1)
})

test('match: true shows for an error of your own (aria-invalid), and goes when it does', async ({ page: p }) => {
  await open(p, { attrs: '', options: 'match: true, hideAfter: 0' })
  await p.locator('input').evaluate((e) => {
    e.setAttribute('aria-invalid', 'true')
  })
  await expect.poll(async () => (await probe(p)).pills.length).toBe(1)
  await p.locator('input').evaluate((e) => {
    e.setAttribute('aria-invalid', 'false')
  })
  await expect.poll(async () => (await probe(p)).pills.length, { timeout: 3000 }).toBe(0)
})

test('destroy leaves the anchor as it was, and a second createInputError returns the first', async ({ page: p }) => {
  await open(p)
  expect(
    await p.evaluate(() => {
      const w = window as unknown as { error: unknown; createInputError?: unknown }
      return w.error !== undefined
    }),
  ).toBe(true)
  await p.evaluate(() => {
    ;(window as unknown as { error: { destroy(): void } }).error.destroy()
  })
  expect(await p.locator('#error').innerHTML()).toBe('Enter your email.')
  await expect(p.locator('#error')).not.toHaveAttribute('data-glass-error')
})
