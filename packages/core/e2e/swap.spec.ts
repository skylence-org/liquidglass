import { expect, test, type Page } from '@playwright/test'

// What a glass button says, changing: the new letters come in over the app's own text, which nobody touches. No glass is
// drawn here (tier css). The motion is held still where a test looks at it: `change` pauses what it starts.
const ORIGIN = 'https://liquidglass.test'

type Lg = typeof import('../src/index.ts')
type TestWindow = Window & { lg: Lg; made: { destroy(): void }[]; seen: string[] }

const ICON = (d: string): string => `<svg viewBox="0 0 24 24" stroke="currentColor"><path d="${d}"/></svg>`

/** A page with this markup: its `data-glass-button` elements are made glass, #g (where there is one) a button group. */
async function mount(page: Page, html: string): Promise<void> {
  await page.route(`${ORIGIN}/glass.css`, (route) =>
    route.fulfill({ path: 'packages/core/glass.css', contentType: 'text/css' }),
  )
  await page.route(`${ORIGIN}/core.mjs`, (route) =>
    route.fulfill({ path: 'packages/core/dist/index.mjs', contentType: 'text/javascript' }),
  )
  await page.route(`${ORIGIN}/`, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><html><head><link rel="stylesheet" href="/glass.css"></head>
<body style="margin:0;padding:40px;background:#fff;font-family:Arial,sans-serif">${html}
<script type="module">
  import * as lg from '/core.mjs'
  window.lg = lg
  window.seen = []
  window.made = [...document.querySelectorAll('[data-glass-button]')].map((b) => lg.createGlass(b, { tier: 'css' }))
  const g = document.querySelector('#g')
  if (g !== null) window.made.push(lg.createButtonGroup(g, { tier: 'css' }))
  document.body.dataset.ready = ''
</script></body></html>`,
    }),
  )
  await page.goto(`${ORIGIN}/`)
  await page.waitForSelector('body[data-ready]', { state: 'attached' })
}

const button = (inner: string, attributes = ''): string =>
  `<button id="b" type="button" data-glass data-glass-button ${attributes}>${inner}</button>`

type Playing = {
  /** The letters coming in, in each text that has changed. */
  letters: string[][]
  /** When each letter of the first begins, and how long it takes (ms). */
  delays: number[]
  duration: number | undefined
  /** The texts left unpainted. */
  unpainted: string[]
  /** What rises as one piece, by its tag. */
  risen: string[]
}

/** Changes the page, holds what that starts still at `time` ms (left to run where there is none), and tells what plays. */
const change = (page: Page, script: string, time: number | null = 0): Promise<Playing> =>
  page.evaluate(
    async ([code, at]) => {
      // oxlint-disable-next-line typescript/no-implied-eval, typescript/no-unsafe-call
      new Function('$', code)((selector: string) => document.querySelector(selector))
      await Promise.resolve()
      const hosts = [...document.querySelectorAll('glass-letters')].map((host) => host.shadowRoot!)
      const each = hosts.map((root) => root.getAnimations())
      // (Not the transitions of the page's own styles.)
      const rises = document.getAnimations().filter((animation) => !(animation instanceof CSSTransition))
      if (at !== null) {
        for (const animation of [...each.flat(), ...rises]) {
          animation.pause()
          // (Short of its end, where it would be over and gone.)
          animation.currentTime = Math.min(at, Number(animation.effect!.getComputedTiming().endTime) - 0.01)
        }
      }
      const timings = (each[0] ?? []).map((animation) => animation.effect!.getComputedTiming())
      return {
        letters: hosts.map((root) => [...root.children].map((letter) => letter.textContent)),
        delays: timings.map((timing) => timing.delay!),
        duration: timings[0]?.duration as number | undefined,
        unpainted: [
          ...[...(CSS.highlights.get('glass-swap') ?? [])].map((range) => (range as Range).toString()),
          ...[...document.querySelectorAll('glass-letters[data-alone]')].map((host) => host.parentElement!.textContent),
        ],
        risen: rises.map((animation) => (animation.effect as KeyframeEffect).target!.tagName.toLowerCase()),
      }
    },
    [script, time] as const,
  )

const nothing: Playing = { letters: [], delays: [], duration: undefined, unpainted: [], risen: [] }
const finish = (page: Page): Promise<void> =>
  page.evaluate(() => {
    for (const host of document.querySelectorAll('glass-letters')) {
      for (const animation of host.shadowRoot!.getAnimations()) animation.finish()
    }
  })
const html = (page: Page, selector = '#b'): Promise<string> =>
  page.evaluate((at) => document.querySelector(at)!.innerHTML, selector)

test('a label that changes comes in letter by letter, and the text is the app’s own all the while', async ({
  page,
}) => {
  await mount(page, button('Share'))
  await page.evaluate(() => {
    ;(window as unknown as { node: Node }).node = document.querySelector('#b')!.firstChild!
  })
  expect(await change(page, "$('#b').firstChild.data = 'Copied it'", null)).toEqual({
    letters: [['C', 'o', 'p', 'i', 'e', 'd', 'i', 't']],
    delays: [0, 10, 20, 30, 40, 50, 70, 80],
    duration: 400,
    unpainted: ['Copied it'],
    risen: [],
  })
  await expect(page.getByRole('button', { name: 'Copied it', exact: true })).toHaveCount(1)
  expect(await page.evaluate(() => document.querySelector('#b')!.textContent)).toBe('Copied it')
  // It ends by itself, and leaves nothing.
  await expect.poll(() => html(page)).toBe('Copied it')
  expect(
    await page.evaluate(() => ({
      same: (window as unknown as { node: Node }).node === document.querySelector('#b')!.firstChild,
      unpainted: CSS.highlights.get('glass-swap')?.size ?? 0,
    })),
  ).toEqual({ same: true, unpainted: 0 })
})

for (const [what, inner, script] of [
  ['beside an icon', `${ICON('M4 12h14')}Share`, "$('#b').lastChild.data = 'AVA fix, To'"],
  [
    'in capitals, spaced and in an element of its own',
    '<span id="s" style="letter-spacing:2px;text-transform:uppercase;font-size:18px">Share</span>',
    "$('#s').textContent = 'Copied'",
  ],
  ['from right to left', '<span id="s" dir="rtl">שתף</span>', "$('#s').textContent = 'הועתק (2)'"],
  ['in a button that is swollen', 'Share', "$('#b').style.scale = '1.25'; $('#b').firstChild.data = 'Copied'"],
] as const) {
  test(`the letters come to stand where the text is, ${what}`, async ({ page }) => {
    await mount(page, button(inner, 'data-glass-size="xl"'))
    await change(page, script, 100_000)
    // (Held at the end of their motion, the letters are what is painted.)
    const letters = await page.evaluate(() => {
      const root = document.querySelector('glass-letters')!.shadowRoot!
      const range = document.createRange()
      return [...root.children].map((letter) => {
        range.selectNodeContents(letter)
        const { left, top } = range.getBoundingClientRect()
        return [left, top]
      })
    })
    const texts = await page.evaluate(() => {
      const walk = document.createTreeWalker(document.querySelector('#b')!, NodeFilter.SHOW_TEXT)
      const text = walk.nextNode() as Text
      const range = document.createRange()
      return [...text.data.matchAll(/\S/gu)].map(({ index }) => {
        range.setStart(text, index)
        range.setEnd(text, index + 1)
        const { left, top } = range.getBoundingClientRect()
        return [left, top]
      })
    })
    expect(letters).toHaveLength(texts.length)
    for (const [i, [left, top]] of letters.entries()) {
      expect(Math.abs(left! - texts[i]![0]!)).toBeLessThan(0.1)
      expect(Math.abs(top! - texts[i]![1]!)).toBeLessThan(0.1)
    }
  })
}

for (const [what, inner, script] of [
  ['right in the button', 'Share', "$('#b').firstChild.data = 'Copied'"],
  ['in an element of its own', '<span id="s">Share</span>', "$('#s').textContent = 'Copied'"],
] as const) {
  test(`at the start of its motion a new text is not seen, at the end it is, ${what}`, async ({ page }) => {
    await mount(page, button(inner, 'data-glass-size="xl"'))
    const dark = async (): Promise<number> => {
      const picture = (await page.locator('#b').screenshot()).toString('base64')
      return page.evaluate(async (data) => {
        const image = new Image()
        image.src = `data:image/png;base64,${data}`
        await image.decode()
        const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height })
        const context = canvas.getContext('2d')!
        context.drawImage(image, 0, 0)
        const { data: px } = context.getImageData(10, 10, image.width - 20, image.height - 20)
        let count = 0
        for (let i = 0; i < px.length; i += 4) if (px[i]! < 100) count++
        return count
      }, picture)
    }
    await change(page, script, 0)
    expect(await dark()).toBe(0)
    await change(page, '', 100_000)
    const letters = await dark()
    await finish(page)
    await expect(page.locator('glass-letters')).toHaveCount(0)
    const text = await dark()
    expect(text).toBeGreaterThan(50)
    expect(Math.abs(letters - text)).toBeLessThan(text * 0.1)
  })
}

test('a text with other text beside it is never painted twice', async ({ page, browserName }) => {
  await mount(page, button('<!---->Songs<!---->'))
  await page.evaluate(() => {
    document.querySelector('#b')!.append('1')
  })
  await finish(page)
  await expect(page.locator('glass-letters')).toHaveCount(0)
  // WebKit cannot leave the one unpainted and not the other: there the new text is simply there.
  const played = { chromium: [['1', '2']], firefox: [['1', '2']], webkit: [] }[browserName]
  expect(await change(page, "$('#b').lastChild.data = '12'")).toMatchObject({ letters: played })
})

test('an icon that changes rises as one piece, by its element or by its path', async ({ page }) => {
  await mount(page, button(`${ICON('M4 12h14')}Share`))
  const swap = `$('svg').outerHTML = '${ICON('M6 6l12 12')}'`
  expect(await change(page, swap)).toEqual({ ...nothing, risen: ['svg'] })
  await page.evaluate(() => {
    for (const animation of document.getAnimations()) animation.finish()
  })
  expect(await change(page, "$('path').setAttribute('d', 'M4 12h14')")).toEqual({ ...nothing, risen: ['svg'] })
  expect(await html(page)).toBe(`${ICON('M4 12h14').replace('/>', '></path>')}Share`)
  await page.evaluate(() => {
    for (const animation of document.getAnimations()) animation.finish()
  })
  // (As a framework does that keys the lines of an icon.)
  expect(
    await change(page, "$('path').replaceWith($('path').cloneNode()); $('path').setAttribute('d', 'M1 1h9')"),
  ).toEqual({
    ...nothing,
    risen: ['svg'],
  })
})

for (const [what, inner, script] of [
  ['the same text written again', 'Share', "$('#b').textContent = 'Share'"],
  ['the same icon made again', ICON('M4 12h14'), `$('#b').innerHTML = '${ICON('M4 12h14')}'`],
  ['a class or a style', '<i>Share</i>', "$('i').className = 'x'; $('#b').style.color = 'red'"],
  ['a text taken away', 'Share', "$('#b').firstChild.data = ''"],
  ['the browser’s translation', 'Share', "$('#b').innerHTML = '<font><font>Partager</font></font>'"],
  ['a badge in the button', '<span data-glass-badge><span>1</span></span>', "$('#b span span').textContent = '2'"],
  ['a button that is not displayed', 'Share', "$('#b').style.display = 'none'; $('#b').firstChild.data = 'Copied'"],
] as const) {
  test(`nothing plays for ${what}`, async ({ page }) => {
    await mount(page, button(inner))
    expect(await change(page, '')).toEqual(nothing)
    expect(await change(page, script)).toEqual(nothing)
  })
}

test('nothing plays under reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await mount(page, button(`${ICON('M4 12h14')}<b>Share</b>`))
  expect(await change(page, "$('b').textContent = 'Copied'; $('path').setAttribute('d', 'M6 6l12 12')")).toEqual(
    nothing,
  )
})

test('the quick tempo is the page’s, or the nearest one’s', async ({ page }) => {
  await mount(page, `<div id="d">${button('Share')}</div>`)
  await page.evaluate(() => {
    ;(window as unknown as TestWindow).lg.setGlassTempo('quick')
  })
  expect(await change(page, "$('#b').firstChild.data = 'Copied'")).toMatchObject({ duration: 250 })
  expect(await change(page, "$('#d').dataset.glassTempo = 'default'; $('#b').firstChild.data = 'Share'")).toMatchObject(
    { duration: 400 },
  )
})

test('a change during a change begins anew with the newest text', async ({ page }) => {
  await mount(page, button('Share'))
  await change(page, "$('#b').firstChild.data = 'Copying'", 150)
  expect(await change(page, "$('#b').firstChild.data = 'Done'")).toMatchObject({
    letters: [['D', 'o', 'n', 'e']],
    unpainted: ['Done'],
  })
  // (As React and Vue write the one text of an element: whatever else is in it goes.)
  expect(await change(page, "$('#b').textContent = 'Go'")).toMatchObject({ letters: [['G', 'o']], unpainted: ['Go'] })
  await finish(page)
  await expect.poll(() => html(page)).toBe('Go')
})

test('letters that join come in by the word', async ({ page }) => {
  await mount(page, button('مشاركة', 'dir="rtl"'))
  expect(await change(page, "$('#b').firstChild.data = 'تم النسخ'")).toMatchObject({ letters: [['تم', 'النسخ']] })
})

test('a selection in the text is still there when the letters stand', async ({ page }) => {
  await mount(page, button('<span id="s" style="user-select:text;-webkit-user-select:text">Share album</span>'))
  await change(page, "$('#s').firstChild.data = 'Link copied'; getSelection().selectAllChildren($('#s'))")
  await finish(page)
  await expect.poll(() => html(page, '#s')).toBe('Link copied')
  expect(await page.evaluate(() => getSelection()!.toString())).toBe('Link copied')
})

for (const [what, script] of [
  ['its glass is destroyed', 'made[0].destroy()'],
  ['it is taken off the page', "$('#b').remove(); made[0].destroy()"],
  ['it is no longer displayed', "$('#b').style.display = 'none'"],
] as const) {
  test(`the motion ends when ${what}`, async ({ page }) => {
    await mount(page, button('Share'))
    await page.evaluate(() => {
      ;(window as unknown as { b: Element }).b = document.querySelector('#b')!
    })
    await change(page, "$('#b').firstChild.data = 'Copied'")
    await change(page, script, null)
    await expect
      .poll(() =>
        page.evaluate(() => [
          (window as unknown as { b: Element }).b.innerHTML,
          CSS.highlights.get('glass-swap')?.size ?? 0,
        ]),
      )
      .toEqual(['Copied', 0])
  })
}

test('a label that changes with an option its glass is made again for still comes in', async ({ page }) => {
  await mount(page, button('Share'))
  const again =
    "$('#b').firstChild.data = 'Copied'; made[0].destroy(); made[0] = lg.createGlass($('#b'), { tier: 'css' })"
  expect(await change(page, again)).toMatchObject({ letters: [['C', 'o', 'p', 'i', 'e', 'd']] })
})

const GROUP = `<div id="g"><button id="a">${ICON('M4 12h14')}<span>Mute</span></button><button id="r" data-glass-reveal>${ICON('M4 12h14')}<span data-glass-word><span>Word</span></span></button><span data-glass-text>1</span></div>`

test('the items of a button group change so too', async ({ page }) => {
  await mount(page, GROUP)
  expect(
    await change(page, `$('#a span').textContent = 'On'; $('#a path').setAttribute('d', 'M6 6l12 12')`),
  ).toMatchObject({ letters: [['O', 'n']], risen: ['svg'] })
})

for (const [what, script] of [
  ['an item that comes', "const b = document.createElement('button'); $('#g').append(b); b.textContent = 'New'"],
  ['an item that opens into its word', "$('#r span span').textContent = 'Other'"],
  ['text that is no item', "$('[data-glass-text]').textContent = '2'"],
] as const) {
  test(`nothing plays in a group for ${what}`, async ({ page }) => {
    await mount(page, GROUP)
    expect(await change(page, script)).toMatchObject({ letters: [], risen: [] })
  })
}

test('a label of your own changes so with createSwap, once where it stands in a glass button', async ({ page }) => {
  await mount(page, `<p id="p">Off</p>${button('<span id="s">Share</span>')}`)
  await page.evaluate(() => {
    const w = window as unknown as TestWindow
    w.made = ['#p', '#s'].map((at) => w.lg.createSwap(document.querySelector<HTMLElement>(at)!))
  })
  expect(await change(page, "$('#p').textContent = 'On'; $('#s').textContent = 'Go'")).toMatchObject({
    letters: [
      ['O', 'n'],
      ['G', 'o'],
    ],
  })
  await finish(page)
  await change(page, 'for (const swap of made) { swap.destroy(); swap.destroy() }')
  expect(await change(page, "$('#p').textContent = 'Off'")).toEqual(nothing)
})

test('no event of the motion reaches the page', async ({ page }) => {
  await mount(page, button('Share'))
  await page.evaluate(() => {
    for (const type of ['animationstart', 'animationend', 'animationcancel']) {
      document.addEventListener(type, () => void (window as unknown as TestWindow).seen.push(type), true)
    }
  })
  await change(page, "$('#b').firstChild.data = 'Go'", null)
  await expect.poll(() => html(page)).toBe('Go')
  expect(await page.evaluate(() => (window as unknown as TestWindow).seen)).toEqual([])
})
