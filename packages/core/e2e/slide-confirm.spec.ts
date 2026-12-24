import { expect, test, type Page } from '@playwright/test'

import { frames } from './backdrop-page.ts'

// createSlideToConfirm: its behaviour, a native slider's, and what it does where Liquid Glass UI's
// GlassSlideToConfirm fails (findings/review/original-repo-code-review.md, 6): under reduced motion
// one tap of Space or Enter confirmed at once. The css tier here: the glass is slide-glass.spec.ts.
const ORIGIN = 'https://liquidglass.test'
const WIDTH = 320
/** The track at 40, 40: 48 px tall, its thumb 40 px (inset 4), so 272 px of travel. */
const TRACK = { x: 40, y: 40, height: 48 }
const TRAVEL = WIDTH - TRACK.height
const THUMB = { x: TRACK.x + 4 + 20, y: TRACK.y + 24 }

async function serve(p: Page, body: string): Promise<void> {
  await p.route(`${ORIGIN}/glass.css`, (route) =>
    route.fulfill({ path: 'packages/core/glass.css', contentType: 'text/css' }),
  )
  await p.route(`${ORIGIN}/core.mjs`, (route) =>
    route.fulfill({ path: 'packages/core/dist/index.mjs', contentType: 'text/javascript' }),
  )
  await p.route(`${ORIGIN}/`, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><html><head><link rel="stylesheet" href="/glass.css"></head><body style="margin:0">${body}</body></html>`,
    }),
  )
  await p.goto(`${ORIGIN}/`)
}

type Probe = Window & {
  confirmed: number
  errors: unknown[]
  slide: { state: string; destroy(): void; set(o: object): void }
  release: () => void
  states: string[]
}

/** A slide at 40, 40; `options` is the source of its options object (onConfirm is added). */
async function open(p: Page, options = '{}', onConfirm = '() => { window.confirmed++ }'): Promise<void> {
  await serve(
    p,
    `<div id="s" style="position:absolute;left:${TRACK.x}px;top:${TRACK.y}px;width:${WIDTH}px">Slide to send $240</div>
<script type="module">
  import { createSlideToConfirm } from '/core.mjs'
  window.confirmed = 0
  window.errors = []
  window.slide = createSlideToConfirm(document.getElementById('s'), {
    hint: false, tier: 'css', pendingLabel: 'Sending', successLabel: 'Sent', onConfirmError: (e) => window.errors.push(String(e)),
    ...${options}, onConfirm: ${onConfirm},
  })
</script>`,
  )
}

const value = (p: Page): Promise<number> => p.locator('#s input').evaluate((i: HTMLInputElement) => i.valueAsNumber)
const state = (p: Page): Promise<string | undefined> => p.locator('#s').evaluate((e) => e.dataset['state'])

async function drag(p: Page, to: number, release = true): Promise<void> {
  await p.mouse.move(THUMB.x, THUMB.y)
  await p.mouse.down()
  await p.mouse.move(THUMB.x + to / 2, THUMB.y, { steps: 4 })
  await p.mouse.move(THUMB.x + to, THUMB.y, { steps: 4 })
  if (release) await p.mouse.up()
}

/**
 * Drags to `to` of the travel in `moves` moves `gap` ms apart, and lets go: from inside the page. A flick is read from
 * the events' own timestamps, so the events are given them (`gap` apart, to the millisecond) and fired at once: no
 * timer stands between two moves for a slow runner to stretch.
 */
async function swipe(p: Page, to: number, moves: number, gap: number): Promise<void> {
  await p.evaluate(
    ([x, y, travel, share, n, wait]) => {
      const el = document.querySelector<HTMLElement>('#s')!
      const began = performance.now()
      const fire = (type: string, cx: number, at: number): void => {
        const event = new PointerEvent(type, {
          pointerId: 9,
          pointerType: 'mouse',
          isPrimary: true,
          button: 0,
          clientX: cx,
          clientY: y!,
          bubbles: true,
        })
        Object.defineProperty(event, 'timeStamp', { value: began + at })
        el.dispatchEvent(event)
      }
      fire('pointerdown', x!, 0)
      for (let i = 1; i <= n!; i++) fire('pointermove', x! + (travel! * share! * i) / n!, wait! * i)
      fire('pointerup', x! + travel! * share!, wait! * n!)
    },
    [THUMB.x, THUMB.y, TRAVEL, to, moves, gap],
  )
}

test.describe('markup and semantics', () => {
  test('is a native slider named by its text, and starts at 0', async ({ page }) => {
    await open(page)
    const input = page.getByRole('slider', { name: 'Slide to send $240' })
    await expect(input).toHaveCount(1)
    expect(await value(page)).toBe(0)
    await expect(page.locator('#s')).toHaveAttribute('data-state', 'idle')
    await expect(page.locator('#s')).toHaveAttribute('data-glass-tier', 'css')
  })

  test('destroy takes the markup out and puts the text back', async ({ page }) => {
    await open(page)
    await page.evaluate(() => {
      ;(window as unknown as Probe).slide.destroy()
    })
    await expect(page.locator('#s')).toHaveText('Slide to send $240')
    expect(
      await page.locator('#s').evaluate((e) => [e.childElementCount, e.getAttribute('style'), Object.keys(e.dataset)]),
    ).toEqual([0, 'position:absolute;left:40px;top:40px;width:320px', []])
  })

  test('disabled: it takes no focus and no drag', async ({ page }) => {
    await open(page, '{ disabled: true }')
    await expect(page.locator('#s input')).toBeDisabled()
    await drag(page, TRAVEL + 10)
    // Nothing is to happen: twenty frames (about 300 ms on a fast machine, more on a slow one), not a window in milliseconds.
    await frames(page, 20)
    expect(await page.evaluate(() => (window as unknown as Probe).confirmed)).toBe(0)
    expect(await state(page)).toBe('idle')
  })
})

test.describe('the pointer', () => {
  // Their 3.4.20: a track disabled while it is held lets the thumb go, and what the finger does after is nothing.
  test('disabled during a drag: the thumb goes back and the end it is then taken to confirms nothing', async ({
    page,
  }) => {
    await open(page)
    await drag(page, TRAVEL / 2, false)
    await page.evaluate(() => {
      ;(window as unknown as { slide: { set(o: { disabled: boolean }): void } }).slide.set({ disabled: true })
    })
    await page.mouse.move(THUMB.x + TRAVEL + 10, THUMB.y, { steps: 4 })
    await page.mouse.up()
    await frames(page, 40)
    expect(await page.evaluate(() => (window as unknown as Probe).confirmed)).toBe(0)
    expect(await state(page)).toBe('idle')
    expect(await value(page)).toBe(0)
  })

  test('disabled once let go at the end, before the thumb is there: it goes back and confirms nothing', async ({
    page,
  }) => {
    await open(page)
    // Taken past the end and disabled in one task: the thumb has been let go there, and no frame has carried it yet.
    await page.evaluate(
      ([x, y, travel]) => {
        const el = document.querySelector<HTMLElement>('#s')!
        const fire = (type: string, clientX: number): void => {
          el.dispatchEvent(new PointerEvent(type, { pointerId: 9, button: 0, clientX, clientY: y!, bubbles: true }))
        }
        fire('pointerdown', x!)
        fire('pointermove', x! + travel! + 10)
        ;(window as unknown as Probe).slide.set({ disabled: true })
      },
      [THUMB.x, THUMB.y, TRAVEL],
    )
    await frames(page, 40)
    expect(await page.evaluate(() => (window as unknown as Probe).confirmed)).toBe(0)
    expect(await state(page)).toBe('idle')
    await expect.poll(() => value(page)).toBe(0)
  })

  test('dragged to the end it confirms, pending then success, and stays confirmed', async ({ page }) => {
    // The action waits for the test to release it, so "pending" lasts as long as the assertions need on any runner.
    await open(page, '{}', '() => { window.confirmed++; return new Promise((done) => { window.release = done }) }')
    await drag(page, TRAVEL + 20, false)
    await expect.poll(() => state(page)).toBe('pending')
    await expect(page.locator('#s [data-glass-slide="live"]')).toHaveText('Sending')
    await page.mouse.up()
    expect(await state(page)).toBe('pending')
    await expect(page.locator('#s [data-glass-slide="live"]')).toHaveText('Sending')
    await page.evaluate(() => {
      ;(window as unknown as Probe).release()
    })
    await expect.poll(() => state(page)).toBe('success')
    await expect(page.locator('#s [data-glass-slide="live"]')).toHaveText('Sent')
    expect(await page.evaluate(() => (window as unknown as Probe).confirmed)).toBe(1)
    await expect.poll(() => value(page)).toBe(100)
  })

  test('let go past the threshold it confirms; let go short of it, it springs back', async ({ page }) => {
    await open(page)
    await drag(page, TRAVEL * 0.4)
    await expect.poll(() => value(page), { timeout: 4000 }).toBe(0)
    expect(await page.evaluate(() => (window as unknown as Probe).confirmed)).toBe(0)
    await drag(page, TRAVEL * 0.95)
    await expect.poll(() => state(page)).toBe('success')
    expect(await page.evaluate(() => (window as unknown as Probe).confirmed)).toBe(1)
  })

  test('a flick confirms from half way, a slow drag to the same place does not', async ({ page }) => {
    await open(page)
    await swipe(page, 0.6, 20, 40)
    await expect.poll(() => value(page), { timeout: 4000 }).toBe(0)
    expect(await state(page)).toBe('idle')
    await swipe(page, 0.6, 8, 10)
    await expect.poll(() => state(page)).toBe('success')
  })

  test('a press beside the thumb does nothing', async ({ page }) => {
    await open(page)
    await page.mouse.move(TRACK.x + 200, THUMB.y)
    await page.mouse.down()
    await page.mouse.move(TRACK.x + 300, THUMB.y, { steps: 4 })
    // Held there: a thumb that had been taken would be under the pointer by now (and would spring home after the release,
    // which is why the value is read before it).
    await frames(page, 20)
    expect(await value(page)).toBe(0)
    await page.mouse.up()
    // Nothing is to happen: twenty frames (about 300 ms on a fast machine, more on a slow one), not a window in milliseconds.
    await frames(page, 20)
    expect(await value(page)).toBe(0)
  })

  test('a touch drags it too (a pointer the browser does not know cannot be captured)', async ({ page }) => {
    await open(page)
    await page.evaluate(
      ([x, y, to]) => {
        const el = document.querySelector<HTMLElement>('#s')!
        const fire = (type: string, cx: number): void => {
          el.dispatchEvent(
            new PointerEvent(type, {
              pointerId: 77,
              pointerType: 'touch',
              isPrimary: true,
              button: 0,
              clientX: cx,
              clientY: y!,
              bubbles: true,
            }),
          )
        }
        fire('pointerdown', x!)
        for (let i = 1; i <= 10; i++) fire('pointermove', x! + (to! * i) / 10)
        fire('pointerup', x! + to!)
      },
      [THUMB.x, THUMB.y, TRAVEL * 0.97],
    )
    await expect.poll(() => state(page)).toBe('success')
  })

  test('a cancelled touch (a system gesture) leaves the thumb to spring back', async ({ page }) => {
    await open(page)
    await page.evaluate(
      ([x, y, to]) => {
        const el = document.querySelector<HTMLElement>('#s')!
        const fire = (type: string, cx: number): void => {
          el.dispatchEvent(
            new PointerEvent(type, {
              pointerId: 5,
              pointerType: 'touch',
              button: 0,
              clientX: cx,
              clientY: y!,
              bubbles: true,
            }),
          )
        }
        fire('pointerdown', x!)
        fire('pointermove', x! + to!)
        fire('pointercancel', x! + to!)
      },
      [THUMB.x, THUMB.y, TRAVEL * 0.95],
    )
    await expect.poll(() => value(page), { timeout: 4000 }).toBe(0)
    expect(await state(page)).toBe('idle')
  })
})

test.describe('the keys', () => {
  test('arrow keys move the thumb in tenths, Home goes back, End confirms', async ({ page }) => {
    await open(page)
    await page.locator('#s input').focus()
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('ArrowRight')
    await expect.poll(() => value(page)).toBe(20)
    await page.keyboard.press('ArrowLeft')
    await expect.poll(() => value(page)).toBe(10)
    await page.keyboard.press('Home')
    await expect.poll(() => value(page)).toBe(0)
    await page.keyboard.press('End')
    await expect.poll(() => state(page)).toBe('success')
    expect(await page.evaluate(() => (window as unknown as Probe).confirmed)).toBe(1)
  })

  // Their 3.4.32: it was quarters.
  test('Page Up and Page Down move the thumb in fifths', async ({ page }) => {
    await open(page)
    await page.locator('#s input').focus()
    await page.keyboard.press('PageUp')
    await expect.poll(() => value(page)).toBe(20)
    await page.keyboard.press('PageUp')
    await expect.poll(() => value(page)).toBe(40)
    await page.keyboard.press('PageDown')
    await expect.poll(() => value(page)).toBe(20)
  })

  test('once confirmed the keys move nothing: the slider still reads 100', async ({ page }) => {
    await open(page)
    await page.locator('#s input').focus()
    await page.keyboard.press('End')
    await expect.poll(() => state(page)).toBe('success')
    await expect.poll(() => value(page)).toBe(100)
    // (The range's own keys would move its value, which an assistive technology reads out, under a thumb that stays.)
    await page.keyboard.press('ArrowLeft')
    await page.keyboard.press('PageDown')
    await page.keyboard.press('Home')
    expect(await value(page)).toBe(100)
    expect(await state(page)).toBe('success')
  })

  test('holding Space glides the thumb to the end and confirms; a tap does not', async ({ page }) => {
    await open(page)
    await page.locator('#s input').focus()
    await page.keyboard.press('Space')
    // Nothing is to happen: twenty frames (about 300 ms on a fast machine, more on a slow one), not a window in milliseconds.
    await frames(page, 20)
    expect(await state(page)).toBe('idle')
    await page.keyboard.down('Space')
    await expect.poll(() => state(page), { timeout: 3000 }).toBe('success')
    await page.keyboard.up('Space')
  })

  test('reduced motion: a tap of Space or Enter does not confirm (theirs did, at once)', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await open(page)
    await page.locator('#s input').focus()
    await page.keyboard.press('Enter')
    // Nothing is to happen: twenty frames (about 300 ms on a fast machine, more on a slow one), not a window in milliseconds.
    await frames(page, 20)
    expect(await state(page)).toBe('idle')
    expect(await page.evaluate(() => (window as unknown as Probe).confirmed)).toBe(0)
    await page.keyboard.down('Enter')
    await expect.poll(() => state(page), { timeout: 3000 }).toBe('success')
    await page.keyboard.up('Enter')
  })

  test('disabled right after End, before the thumb is there: it goes back and confirms nothing', async ({ page }) => {
    await open(page)
    await page.evaluate(() => {
      document.querySelector('#s input')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }))
      ;(window as unknown as Probe).slide.set({ disabled: true })
    })
    await frames(page, 40)
    expect(await page.evaluate(() => (window as unknown as Probe).confirmed)).toBe(0)
    expect(await state(page)).toBe('idle')
    await expect.poll(() => value(page)).toBe(0)
  })

  test('disabled while Space is held: the thumb goes back', async ({ page }) => {
    await open(page)
    await page.locator('#s input').focus()
    await page.keyboard.down('Space')
    await expect.poll(() => value(page)).toBeGreaterThan(5)
    await page.evaluate(() => {
      ;(window as unknown as Probe).slide.set({ disabled: true })
    })
    await expect.poll(() => value(page)).toBe(0)
    await page.keyboard.up('Space')
    expect(await page.evaluate(() => (window as unknown as Probe).confirmed)).toBe(0)
    expect(await state(page)).toBe('idle')
  })

  test('a slider adjusted by assistive technology (an input event on the range) moves it, and its end confirms', async ({
    page,
  }) => {
    await open(page)
    await page.locator('#s input').evaluate((i: HTMLInputElement) => {
      i.value = '100'
      i.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await expect.poll(() => state(page)).toBe('success')
  })
})

const ring = (p: Page): Promise<string> => p.locator('#s').evaluate((e) => getComputedStyle(e).boxShadow)

// Their 3.4.34: the focus ring is the keyboard's.
test.describe('the focus ring under a finger', () => {
  test.use({ hasTouch: true })

  test('a touch focuses the slide with no ring', async ({ page }) => {
    await open(page)
    await page.touchscreen.tap(THUMB.x, THUMB.y)
    await expect(page.locator('#s input')).toBeFocused()
    await expect.poll(() => ring(page)).toBe('none')
  })

  test('a touch takes away the ring that a key had brought', async ({ page }) => {
    await open(page)
    await page.locator('#s input').press('Home')
    await expect.poll(() => ring(page)).not.toBe('none')
    await page.touchscreen.tap(THUMB.x, THUMB.y)
    await expect(page.locator('#s input')).toBeFocused()
    await expect.poll(() => ring(page)).toBe('none')
  })
})

test.describe('the action', () => {
  test('a failure sends the thumb home, shows the error label and calls onConfirmError', async ({ page }) => {
    await open(page, "{ errorLabel: 'Try again' }", "() => Promise.reject(new Error('no'))")
    await drag(page, TRAVEL + 10)
    await expect.poll(() => page.evaluate(() => (window as unknown as Probe).errors)).toEqual(['Error: no'])
    await expect(page.locator('#s')).toHaveAttribute('data-state', 'idle')
    await expect.poll(() => value(page), { timeout: 5000 }).toBe(0)
    await expect(page.locator('#s [data-glass-slide="copy"]')).toHaveText('Try again')
    await expect(page.locator('#s [data-glass-slide="live"]')).toHaveText('Try again')
    // The next slide reads as the instruction again.
    await drag(page, TRAVEL * 0.3)
    await expect
      .poll(() => page.locator('#s [data-glass-slide="copy"]').textContent(), { timeout: 4000 })
      .toBe('Try again')
  })

  test('resetAfter opens the track again and the thumb flies home', async ({ page }) => {
    await open(page, '{ resetAfter: 300 }')
    // The success lasts 300 ms, too short to poll for on a slow runner: the page writes down every state it goes through.
    await page.evaluate(() => {
      const el = document.querySelector<HTMLElement>('#s')!
      const log: string[] = ((window as unknown as Probe).states = [])
      new MutationObserver(() => {
        const now = el.dataset['state']!
        if (log.at(-1) !== now) log.push(now)
      }).observe(el, { attributes: true, attributeFilter: ['data-state'] })
    })
    const seen = (): Promise<string[]> =>
      page.evaluate(() => (window as unknown as Probe).states.filter((s) => s !== 'pending'))
    await drag(page, TRAVEL + 10)
    await expect.poll(seen, { timeout: 5000 }).toEqual(['success', 'idle'])
    await expect.poll(() => value(page), { timeout: 5000 }).toBe(0)
    await drag(page, TRAVEL + 10)
    await expect.poll(seen, { timeout: 5000 }).toEqual(['success', 'idle', 'success', 'idle'])
    expect(await page.evaluate(() => (window as unknown as Probe).confirmed)).toBe(2)
  })
})

test.describe('where it stands', () => {
  // Their 3.4.32: a fieldset disables what is in it, and the slide in it is one of its controls.
  test('in a disabled fieldset it looks disabled and does not move', async ({ page }) => {
    await open(page)
    await page.evaluate(() => {
      const fieldset = document.createElement('fieldset')
      fieldset.disabled = true
      fieldset.style.display = 'contents'
      const slide = document.querySelector('#s')!
      slide.before(fieldset)
      fieldset.append(slide)
    })
    await expect(page.locator('#s')).toHaveCSS('opacity', '0.4')
    await drag(page, TRAVEL / 2, false)
    await frames(page, 20)
    expect(await value(page)).toBe(0)
    await page.mouse.move(THUMB.x + TRAVEL + 10, THUMB.y, { steps: 4 })
    await page.mouse.up()
    await frames(page, 20)
    expect(await page.evaluate(() => (window as unknown as Probe).confirmed)).toBe(0)
  })

  for (const dir of ['ltr', 'rtl']) {
    test('a long status keeps to the slide, ' + dir, async ({ page }) => {
      const long = 'Sending two hundred and forty dollars to the whole of the design team'
      await open(page, "{ pendingLabel: '" + long + "' }", '() => new Promise(() => {})')
      await page.evaluate((to) => {
        document.documentElement.dir = to
      }, dir)
      const wide = await page.evaluate(() => document.documentElement.scrollWidth)
      await page.locator('#s input').press('End')
      await expect.poll(() => state(page)).toBe('pending')
      const words = page.locator('[data-glass-slide="status-text"] > *').last()
      await expect(words).toHaveText(long)
      // (It comes in from beside the slide, behind the track that draws in.)
      await expect.poll(async () => (await words.boundingBox())!.x).toBeGreaterThanOrEqual(TRACK.x - 1)
      expect((await words.boundingBox())!.width).toBeGreaterThan(200)
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(wide)
    })
  }
})
