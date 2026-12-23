import { expect, test, type Page } from '@playwright/test'

import { tabKey } from './tab-key.ts'

// createOverlay on its own (overlay.ts): the plumbing a dialog and the popups after it share, on a plain page with no
// glass. What the browser's own dialog gives (the top layer, the inert page) is taken as given; what is here is what the
// overlay adds: the held scroll, Escape and the press outside, focus held in, sent in and sent back, and the portal.
const ORIGIN = 'https://liquidglass.test'

type Dismissal = { reason: string; returnValue: string }
type Lg = typeof import('../src/index.ts')
type OverlayWindow = Window & {
  lg: Lg
  log: (Dismissal | string)[]
  overlays: Record<string, ReturnType<Lg['createOverlay']>>
}

const BODY = `
<button id="opener" style="position:absolute;left:10px;top:10px">open</button>
<div id="box" style="position:absolute;left:300px;top:50px;width:200px;height:200px;transform:translateZ(0);overflow:hidden">
  <dialog id="d" style="position:fixed;left:100px;top:100px;width:200px;height:100px;margin:0;padding:0">
    <button id="a" style="width:80px;height:30px">A</button><button id="b" style="width:80px;height:30px">B</button>
  </dialog>
</div>
<dialog id="e" style="position:fixed;left:400px;top:400px;width:100px;height:50px;margin:0;padding:0"><button id="ea">EA</button></dialog>
<dialog id="f" style="width:200px;height:100px"><form method="dialog"><button id="ok" value="ok">OK</button><button id="no" value="no">No</button></form></dialog>
<div id="auto" popover="auto" style="position:fixed;left:50px;top:400px;width:100px;height:40px;margin:0"><button id="aa">AA</button></div>
<div id="pop" popover="manual" style="position:fixed;left:50px;top:300px;width:100px;height:40px;margin:0"><button id="pa">PA</button></div>
<div style="height:3000px"></div>
<script type="module">
  import * as lg from '/core.mjs'
  window.lg = lg
  window.log = []
  window.overlays = {}
  document.body.dataset.ready = ''
</script>`

async function open(p: Page): Promise<void> {
  await p.route(`${ORIGIN}/core.mjs`, (route) =>
    route.fulfill({ path: 'packages/core/dist/index.mjs', contentType: 'text/javascript' }),
  )
  await p.route(`${ORIGIN}/`, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><html><body style="margin:0">${BODY}</body></html>`,
    }),
  )
  await p.goto(`${ORIGIN}/`)
  await p.waitForSelector('body[data-ready]')
}

/** Makes an overlay of `#id` under `name`, its dismissals logged; `keep` refuses them. */
async function make(p: Page, name: string, id: string, options: object = {}, keep = false): Promise<void> {
  await p.evaluate(
    ([n, i, o, k]) => {
      const w = window as unknown as OverlayWindow
      const element = document.querySelector<HTMLElement>(`#${i}`)
      if (element === null) throw new Error(i)
      const { initialFocusId, ignoreIds, portalBody, ...rest } = o as {
        initialFocusId?: string
        ignoreIds?: string[]
        portalBody?: boolean
      }
      w.overlays[n] = w.lg.createOverlay(element, {
        ...rest,
        ...(initialFocusId === undefined
          ? {}
          : { initialFocus: () => document.querySelector<HTMLElement>(`#${initialFocusId}`) }),
        ...(ignoreIds === undefined
          ? {}
          : { ignore: () => ignoreIds.map((item) => document.querySelector(`#${item}`) as Element) }),
        ...(portalBody === true ? { portal: document.body } : {}),
        onDismiss: (d: Dismissal) => {
          w.log.push(d)
          return k ? false : undefined
        },
      })
    },
    [name, id, options, keep] as const,
  )
}

const call = (p: Page, name: string, method: 'show' | 'hide' | 'destroy', value = ''): Promise<void> =>
  p.evaluate(
    ([n, m, v]) => {
      const o = (window as unknown as OverlayWindow).overlays[n]
      if (m === 'show') o?.show()
      else if (m === 'hide') o?.hide(v)
      else o?.destroy()
    },
    [name, method, value] as const,
  )

const log = (p: Page): Promise<(Dismissal | string)[]> => p.evaluate(() => (window as unknown as OverlayWindow).log)
const isOpen = (p: Page, name: string): Promise<boolean> =>
  p.evaluate((n) => (window as unknown as OverlayWindow).overlays[n]?.open === true, name)
const active = (p: Page): Promise<string> =>
  p.evaluate(() => {
    const el = document.activeElement
    return el === null ? '' : el.id === '' ? el.tagName : el.id
  })

test.describe('overlay: a modal dialog', () => {
  test('shows through showModal, closes on Escape as a request, and sends focus back', async ({ page: p }) => {
    await open(p)
    await make(p, 'd', 'd')
    await p.evaluate(() => {
      document.querySelector<HTMLElement>('#opener')?.focus()
    })
    await call(p, 'd', 'show')
    expect(await p.evaluate(() => document.querySelector('#d')?.matches(':modal'))).toBe(true)
    expect(await isOpen(p, 'd')).toBe(true)
    await p.keyboard.press('Escape')
    expect(await log(p)).toEqual([{ reason: 'escape', returnValue: '' }])
    expect(await isOpen(p, 'd')).toBe(false)
    expect(await p.evaluate(() => (document.querySelector('#d') as HTMLDialogElement).open)).toBe(false)
    expect(await active(p)).toBe('opener')
  })

  test('is kept open when onDismiss says so, until its owner hides it (a controlled component)', async ({
    page: p,
  }) => {
    await open(p)
    await make(p, 'd', 'd', {}, true)
    await call(p, 'd', 'show')
    await p.keyboard.press('Escape')
    expect(await isOpen(p, 'd')).toBe(true)
    expect(await log(p)).toHaveLength(1)
    await call(p, 'd', 'hide', 'done')
    expect(await isOpen(p, 'd')).toBe(false)
    expect(await p.evaluate(() => (document.querySelector('#d') as HTMLDialogElement).returnValue)).toBe('done')
    // Hiding is the owner's own: nothing is reported.
    expect(await log(p)).toHaveLength(1)
  })

  test('swallows Escape when closeOnEscape is false', async ({ page: p }) => {
    await open(p)
    await make(p, 'd', 'd', { closeOnEscape: false })
    await call(p, 'd', 'show')
    await p.keyboard.press('Escape')
    await p.keyboard.press('Escape')
    expect(await isOpen(p, 'd')).toBe(true)
    expect(await log(p)).toEqual([])
  })

  test('asks to close on a press on the dim, not on one inside, and not on a drag that ends outside', async ({
    page: p,
  }) => {
    await open(p)
    await make(p, 'd', 'd')
    await call(p, 'd', 'show')
    const box = await p.evaluate(() => document.querySelector('#d')?.getBoundingClientRect().toJSON() as DOMRect)
    // Inside the dialog.
    await p.mouse.click(box.x + 10, box.y + 10)
    expect(await log(p)).toEqual([])
    // Down inside, up on the dim: not a press on the dim.
    await p.mouse.move(box.x + 10, box.y + 10)
    await p.mouse.down()
    await p.mouse.move(5, 500)
    await p.mouse.up()
    expect(await log(p)).toEqual([])
    expect(await isOpen(p, 'd')).toBe(true)
    // On the dim.
    await p.mouse.click(5, 500)
    expect(await log(p)).toEqual([{ reason: 'outside', returnValue: '' }])
    expect(await isOpen(p, 'd')).toBe(false)
  })

  test('does not close on the dim when closeOnOutsidePress is false', async ({ page: p }) => {
    await open(p)
    await make(p, 'd', 'd', { closeOnOutsidePress: false })
    await call(p, 'd', 'show')
    await p.mouse.click(5, 500)
    expect(await isOpen(p, 'd')).toBe(true)
  })

  test('holds the scroll still, and the page where it is, until the last modal overlay closes', async ({ page: p }) => {
    await open(p)
    await make(p, 'd', 'd')
    await make(p, 'f', 'f')
    await p.evaluate(() => {
      window.scrollTo(0, 120)
    })
    const before = await p.evaluate(() => ({
      width: document.body.getBoundingClientRect().width,
      root: document.documentElement.getAttribute('style'),
    }))
    await call(p, 'd', 'show')
    await call(p, 'f', 'show')
    const held = await p.evaluate(() => ({
      overflow: getComputedStyle(document.documentElement).overflow,
      width: document.body.getBoundingClientRect().width,
      y: window.scrollY,
    }))
    expect(held.overflow).toBe('hidden')
    // (The scrollbar goes with the scroll: its width is kept, so the page does not move sideways.)
    expect(held.width).toBe(before.width)
    expect(held.y).toBe(120)
    await call(p, 'f', 'hide')
    expect(await p.evaluate(() => getComputedStyle(document.documentElement).overflow)).toBe('hidden')
    await call(p, 'd', 'hide')
    expect(await p.evaluate(() => document.documentElement.getAttribute('style'))).toBe(before.root)
    expect(await p.evaluate(() => getComputedStyle(document.documentElement).overflow)).toBe('visible')
  })

  test('lets go of everything when it is destroyed while open', async ({ page: p }) => {
    await open(p)
    await make(p, 'd', 'd')
    await call(p, 'd', 'show')
    await call(p, 'd', 'destroy')
    expect(await p.evaluate(() => getComputedStyle(document.documentElement).overflow)).toBe('visible')
    expect(await p.evaluate(() => (document.querySelector('#d') as HTMLDialogElement).open)).toBe(false)
    await call(p, 'd', 'destroy')
    await make(p, 'f', 'f')
    await call(p, 'f', 'show')
    await p.keyboard.press('Escape')
    // The destroyed overlay's own listeners are gone: only f's request is logged.
    expect(await log(p)).toEqual([{ reason: 'escape', returnValue: '' }])
  })

  test('hears a dialog the browser closes itself (a form that submits) and can undo it', async ({ page: p }) => {
    await open(p)
    await make(p, 'f', 'f')
    await call(p, 'f', 'show')
    await p.click('#ok')
    await expect.poll(() => log(p)).toEqual([{ reason: 'form', returnValue: 'ok' }])
    expect(await isOpen(p, 'f')).toBe(false)
    await make(p, 'g', 'f', {}, true)
    await call(p, 'g', 'show')
    await p.click('#no')
    await expect.poll(async () => (await log(p)).length).toBe(2)
    expect(await p.evaluate(() => (document.querySelector('#f') as HTMLDialogElement).open)).toBe(true)
    expect(await isOpen(p, 'g')).toBe(true)
  })

  test('starts focus where initialFocus says, after the browser has picked', async ({ page: p }) => {
    await open(p)
    await make(p, 'd', 'd', { initialFocusId: 'b' })
    await call(p, 'd', 'show')
    expect(await active(p)).toBe('b')
  })

  test('sends focus back to where it was when a non-modal overlay closes (the browser does it for a modal one)', async ({
    page: p,
  }) => {
    await open(p)
    await make(p, 'e', 'e', { modal: false, initialFocusId: 'ea' })
    await p.evaluate(() => {
      document.querySelector<HTMLElement>('#opener')?.focus()
    })
    await call(p, 'e', 'show')
    expect(await active(p)).toBe('ea')
    await call(p, 'e', 'hide')
    expect(await active(p)).toBe('opener')
  })
  test('leaves focus where the visitor took it when a non-modal overlay closes (as the browser does for a popover)', async ({
    page: p,
  }) => {
    await open(p)
    await make(p, 'e', 'e', { modal: false, initialFocusId: 'ea' })
    await p.evaluate(() => {
      const field = document.createElement('input')
      field.id = 'field'
      document.body.prepend(field)
      document.querySelector<HTMLElement>('#opener')?.focus()
    })
    await call(p, 'e', 'show')
    expect(await active(p)).toBe('ea')
    await p.evaluate(() => {
      document.querySelector<HTMLElement>('#field')?.focus()
    })
    await call(p, 'e', 'hide')
    expect(await active(p)).toBe('field')
  })
})

/** What the page is once an open element of it has left: Escape and a press are its own again, and it scrolls. */
async function expectOwn(p: Page): Promise<void> {
  expect(await p.evaluate(() => getComputedStyle(document.documentElement).overflow)).toBe('visible')
  const taken = await p.evaluate(() => {
    const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
    document.dispatchEvent(event)
    return event.defaultPrevented
  })
  expect(taken).toBe(false)
  await p.mouse.click(700, 100)
  expect(await log(p)).toEqual([])
}

test.describe('overlay: an element that leaves the page while it is open', () => {
  for (const [what, id, options] of [
    ['a modal dialog', 'd', {}],
    ['a dialog beside the page', 'd', { modal: false }],
    ['a dialog that traps focus', 'd', { modal: 'trap-focus' }],
    ['a dialog in a portal', 'd', { modal: false, portalBody: true }],
    ['a popover', 'pop', {}],
  ] as const) {
    test(`${what} that is removed lets go of the page, moves no focus, and shows again once it is back`, async ({
      page: p,
    }) => {
      await open(p)
      await make(p, 'o', id, options)
      await p.focus('#opener')
      await call(p, 'o', 'show')
      await p.focus(id === 'd' ? '#a' : '#pa')
      await p.evaluate((i) => {
        const w = window as unknown as { gone: Element | null }
        w.gone = document.querySelector(`#${i}`)
        w.gone?.remove()
      }, id)
      expect(await isOpen(p, 'o')).toBe(false)
      expect(await p.evaluate((i) => document.querySelector(`#${i}`), id)).toBeNull()
      expect(await active(p)).toBe('BODY')
      await expectOwn(p)
      await p.evaluate(() => {
        document.body.append((window as unknown as { gone: Element }).gone)
      })
      await call(p, 'o', 'show')
      expect(await isOpen(p, 'o')).toBe(true)
      await p.keyboard.press('Escape')
      expect(await log(p)).toEqual([{ reason: 'escape', returnValue: '' }])
    })
  }

  test('one in a portal goes when the place it came from does, and goes back there', async ({ page: p }) => {
    await open(p)
    await make(p, 'd', 'd', { modal: false, portalBody: true })
    await call(p, 'd', 'show')
    const back = await p.evaluate(async () => {
      const box = document.querySelector('#box')
      box?.remove()
      await Promise.resolve()
      return box?.querySelector('#d') !== null && document.querySelector('#d') === null
    })
    expect(back).toBe(true)
    expect(await isOpen(p, 'd')).toBe(false)
    await expectOwn(p)
  })

  test('one in a shadow root goes with its host, and with a part of the root', async ({ page: p }) => {
    await open(p)
    const left = await p.evaluate(async () => {
      const { lg } = window as unknown as OverlayWindow
      const states: boolean[] = []
      for (const part of ['host', 'inner'] as const) {
        const host = document.createElement('div')
        const inner = document.createElement('div')
        const dialog = document.createElement('dialog')
        inner.append(dialog)
        host.attachShadow({ mode: 'open' }).append(inner)
        document.body.append(host)
        const overlay = lg.createOverlay(dialog)
        overlay.show()
        states.push(overlay.open)
        if (part === 'host') host.remove()
        else inner.remove()
        // oxlint-disable-next-line no-await-in-loop
        await Promise.resolve()
        states.push(overlay.open)
      }
      return states
    })
    expect(left).toEqual([true, false, true, false])
    await expectOwn(p)
  })

  test('one that is moved within the page, or beside which something else goes, stays open', async ({ page: p }) => {
    await open(p)
    await make(p, 'd', 'd', { modal: false })
    await call(p, 'd', 'show')
    await p.evaluate(() => {
      document.querySelector('#pop')?.remove()
      document.querySelector('#auto')?.append(document.querySelector('#e') as Element)
    })
    expect(await isOpen(p, 'd')).toBe(true)
    await p.keyboard.press('Escape')
    expect(await isOpen(p, 'd')).toBe(false)
  })
})

test.describe('overlay: beside the page', () => {
  test('is not modal, and a press outside asks to close it, except on what is ignored', async ({ page: p }) => {
    await open(p)
    await make(p, 'e', 'e', {
      modal: false,
      ignoreIds: ['opener'],
    })
    await call(p, 'e', 'show')
    expect(await p.evaluate(() => document.querySelector('#e')?.matches(':modal'))).toBe(false)
    expect(await p.evaluate(() => getComputedStyle(document.documentElement).overflow)).toBe('visible')
    await p.mouse.click(410, 410)
    expect(await log(p)).toEqual([])
    await p.click('#opener')
    expect(await log(p)).toEqual([])
    await p.mouse.click(700, 100)
    expect(await log(p)).toEqual([{ reason: 'outside', returnValue: '' }])
    expect(await isOpen(p, 'e')).toBe(false)
  })

  test('answers Escape and a press outside in the topmost overlay only', async ({ page: p }) => {
    await open(p)
    await make(p, 'e', 'e', { modal: false })
    await make(p, 'd', 'd', { modal: false })
    await call(p, 'e', 'show')
    await call(p, 'd', 'show')
    await p.keyboard.press('Escape')
    expect(await isOpen(p, 'd')).toBe(false)
    expect(await isOpen(p, 'e')).toBe(true)
    await p.keyboard.press('Escape')
    expect(await isOpen(p, 'e')).toBe(false)
    expect((await log(p)).length).toBe(2)
  })

  test('traps focus when asked: Tab wraps, and focus from outside is brought in', async ({ page: p }) => {
    await open(p)
    await make(p, 'd', 'd', { modal: 'trap-focus', initialFocusId: 'a' })
    await call(p, 'd', 'show')
    expect(await p.evaluate(() => document.querySelector('#d')?.matches(':modal'))).toBe(false)
    await p.keyboard.press(tabKey())
    expect(await active(p)).toBe('b')
    await p.keyboard.press(tabKey())
    expect(await active(p)).toBe('a')
    await p.keyboard.press(`Shift+${tabKey()}`)
    expect(await active(p)).toBe('b')
    await p.evaluate(() => {
      document.querySelector<HTMLElement>('#opener')?.focus()
    })
    expect(await active(p)).toBe('a')
  })

  test('moves the element to the portal while open, and back to its place when it closes', async ({ page: p }) => {
    await open(p)
    await make(p, 'd', 'd', { modal: false, portalBody: true })
    const place = (): Promise<string> =>
      p.evaluate(() => {
        const d = document.querySelector('#d')
        const parent = d?.parentElement
        const name = parent === null || parent === undefined ? '' : parent.id === '' ? parent.tagName : parent.id
        return `${name}:${[...(parent?.children ?? [])].indexOf(d as Element)}`
      })
    expect(await place()).toBe('box:0')
    await call(p, 'd', 'show')
    expect((await place()).startsWith('BODY:')).toBe(true)
    await call(p, 'd', 'hide')
    expect(await place()).toBe('box:0')
  })

  for (const [what, id] of [
    ['a dialog', 'd'],
    ['a popover', 'pop'],
  ] as const) {
    test(`${what} in a portal, taken off while open and made again at once, sends focus back to where it was`, async ({
      page: p,
    }) => {
      await open(p)
      // (In a box of its own: an element that is in the portal already is not moved.)
      await p.evaluate((i) => {
        const box = document.createElement('div')
        document.body.append(box)
        box.append(document.querySelector(`#${i}`) as Element)
      }, id)
      await make(p, 'one', id, { modal: false, portalBody: true })
      await make(p, 'two', id, { modal: false, portalBody: true })
      await p.focus('#opener')
      await call(p, 'one', 'show')
      await p.focus(id === 'd' ? '#b' : '#pa')
      await p.evaluate(() => {
        const { overlays } = window as unknown as OverlayWindow
        overlays['one']?.destroy()
        overlays['two']?.show()
      })
      await p.focus(id === 'd' ? '#b' : '#pa')
      await call(p, 'two', 'hide')
      expect(await active(p)).toBe('opener')
    })
  }

  test('one shown later, with nothing in focus, does not send it to what had it the time before', async ({
    page: p,
  }) => {
    await open(p)
    await make(p, 'one', 'pop', { modal: false })
    await p.focus('#opener')
    await call(p, 'one', 'show')
    await call(p, 'one', 'hide')
    await p.evaluate(() => {
      document.querySelector<HTMLElement>('#opener')?.blur()
    })
    await call(p, 'one', 'show')
    await p.focus('#pa')
    await call(p, 'one', 'hide')
    expect(await active(p)).not.toBe('opener')
  })

  test('shows and hides an element with the popover attribute, and sends it Escape and outside presses too', async ({
    page: p,
  }) => {
    await open(p)
    await make(p, 'p', 'pop')
    await call(p, 'p', 'show')
    expect(await p.evaluate(() => document.querySelector('#pop')?.matches(':popover-open'))).toBe(true)
    await p.keyboard.press('Escape')
    expect(await log(p)).toEqual([{ reason: 'escape', returnValue: '' }])
    expect(await p.evaluate(() => document.querySelector('#pop')?.matches(':popover-open'))).toBe(false)
    await call(p, 'p', 'show')
    await p.mouse.click(700, 100)
    expect((await log(p)).at(-1)).toEqual({ reason: 'outside', returnValue: '' })
    expect(await isOpen(p, 'p')).toBe(false)
  })
})

// The Dialog review's deferred items: what createOverlay does when the browser, not the visitor's key or press, closes it.
test.describe('overlay: the browser closes it', () => {
  test('hears a popover="auto" the browser takes out of the top layer, and goes on answering Escape', async ({
    page: p,
  }) => {
    await open(p)
    await make(p, 'a', 'auto')
    await call(p, 'a', 'show')
    expect(await isOpen(p, 'a')).toBe(true)
    await p.evaluate(() => {
      ;(document.querySelector('#auto') as HTMLElement).hidePopover()
    })
    await expect.poll(() => isOpen(p, 'a')).toBe(false)
    expect(await log(p)).toEqual([{ reason: 'browser', returnValue: '' }])
    // It is not the topmost overlay of a ghost: the next one answers Escape.
    await make(p, 'p', 'pop')
    await call(p, 'p', 'show')
    await p.keyboard.press('Escape')
    expect((await log(p)).at(-1)).toEqual({ reason: 'escape', returnValue: '' })
  })

  test('opens a popover="auto" again when onDismiss refuses the browser\'s close', async ({ page: p }) => {
    await open(p)
    await make(p, 'a', 'auto', {}, true)
    await call(p, 'a', 'show')
    await p.evaluate(() => {
      ;(document.querySelector('#auto') as HTMLElement).hidePopover()
    })
    await expect.poll(async () => (await log(p)).length).toBe(1)
    expect(await p.evaluate(() => document.querySelector('#auto')?.matches(':popover-open'))).toBe(true)
    expect(await isOpen(p, 'a')).toBe(true)
  })

  test('reports a dialog the page closes itself as the browser, and a form as a form', async ({ page: p }) => {
    await open(p)
    await make(p, 'f', 'f')
    await call(p, 'f', 'show')
    await p.evaluate(() => {
      ;(document.querySelector('#f') as HTMLDialogElement).close('late')
    })
    await expect.poll(() => log(p)).toEqual([{ reason: 'browser', returnValue: 'late' }])
    await call(p, 'f', 'show')
    await p.click('#ok')
    await expect.poll(async () => (await log(p)).length).toBe(2)
    expect((await log(p)).at(-1)).toEqual({ reason: 'form', returnValue: 'ok' })
  })

  test("a form of another method that submits in it does not make the next close a form's", async ({ page: p }) => {
    await open(p)
    await p.evaluate(() => {
      const form = document.createElement('form')
      form.method = 'post'
      form.id = 'post'
      form.addEventListener('submit', (event) => {
        event.preventDefault()
      })
      document.querySelector('#e')?.append(form)
    })
    await make(p, 'e', 'e')
    await call(p, 'e', 'show')
    await p.evaluate(() => {
      ;(document.querySelector('#post') as HTMLFormElement).requestSubmit()
      ;(document.querySelector('#e') as HTMLDialogElement).close('late')
    })
    await expect.poll(() => log(p)).toEqual([{ reason: 'browser', returnValue: 'late' }])
  })

  test('is not left open when the element cannot be shown (not in the page), and shows once it is', async ({
    page: p,
  }) => {
    await open(p)
    const thrown = await p.evaluate(() => {
      const w = window as unknown as OverlayWindow
      const loose = document.createElement('dialog')
      const overlay = w.lg.createOverlay(loose)
      let error = ''
      try {
        overlay.show()
      } catch (e) {
        error = (e as Error).name
      }
      const wedged = overlay.open
      document.body.append(loose)
      overlay.show()
      const shown = overlay.open && loose.open
      overlay.destroy()
      return { error, wedged, shown }
    })
    expect(thrown).toEqual({ error: 'InvalidStateError', wedged: false, shown: true })
  })
})
