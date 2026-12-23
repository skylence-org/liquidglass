import { expect, test, type Page } from '@playwright/test'

import { create, dominant, frames, mount, pixel, type TestWindow } from './backdrop-page.ts'

// Glass that a CSS transition or animation moves (css-motion.ts): it shows what lies behind it on every frame of the
// way, and asks for no frame where nothing moves it.

type CountWindow = TestWindow & {
  /** The frames the page asked for, and the frame function it asks through. */
  asked: number
  frame: typeof requestAnimationFrame
  /** How often each glass was drawn, by its id. */
  drawn: Record<string, number>
}

/** A page with #glass over the scene, inside #panel, that counts the frames asked for and the glass drawn. */
async function open(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const w = window as unknown as CountWindow
    w.asked = 0
    w.drawn = {}
    w.frame = window.requestAnimationFrame.bind(window)
    window.requestAnimationFrame = (callback) => {
      w.asked++
      return w.frame(callback)
    }
    // It is applied with the context as `this` below.
    // oxlint-disable-next-line typescript/unbound-method
    const draw = CanvasRenderingContext2D.prototype.drawImage
    CanvasRenderingContext2D.prototype.drawImage = function (this: CanvasRenderingContext2D, ...args: unknown[]) {
      const id = this.canvas.parentElement?.id ?? ''
      w.drawn[id] = (w.drawn[id] ?? 0) + 1
      Reflect.apply(draw, this, args)
    }
  })
  await mount(page)
  await page.addStyleTag({
    content: `
      @keyframes slide { to { translate: 120px 0 } }
      @keyframes pulse { to { opacity: 0.9; background-color: #eee } }
      @keyframes nowhere { from { translate: 0 0 } to { translate: 0 0 } }
      #panel { position: absolute; left: 0; top: 0; width: 400px; height: 400px }
      #panel.halted, #panel:hover.rests { animation-play-state: paused !important }`,
  })
  await page.evaluate(() => {
    const glass = document.querySelector('#glass')!
    const panel = Object.assign(document.createElement('div'), { id: 'panel' })
    glass.before(panel)
    panel.append(glass)
  })
  await create(page, '#scene')
  await expect.poll(() => asked(page)).toBe(0)
}

/** How many frames the page asks for while `count` of them go by. */
const asked = (page: Page, count = 10): Promise<number> =>
  page.evaluate(
    (n) =>
      new Promise<number>((resolve) => {
        const w = window as unknown as CountWindow
        const before = w.asked
        let left = n
        const step = (): void => {
          if (left-- > 0) w.frame(step)
          else resolve(w.asked - before)
        }
        step()
      }),
    count,
  )

/** What is drawn on each of the next `count` frames: how often each glass, by its id. (Counted in the page: between two calls to it frames go by.) */
const drawnOn = (page: Page, count: number): Promise<Record<string, number>[]> =>
  page.evaluate(
    (n) =>
      new Promise<Record<string, number>[]>((resolve) => {
        const w = window as unknown as CountWindow
        const each: Record<string, number>[] = []
        const step = (): void => {
          each.push(w.drawn)
          w.drawn = {}
          if (each.length <= n) w.frame(step)
          // (The first holds what was drawn before it.)
          else resolve(each.slice(1))
        }
        w.frame(step)
      }),
    count,
  )

/** Sets this style on the element, and waits until the transition or animation it starts is under way. */
const start = (page: Page, selector: string, style: Record<string, string>): Promise<void> =>
  page.evaluate(
    ([at, css]) =>
      new Promise<void>((resolve) => {
        const element = document.querySelector<HTMLElement>(at)!
        const begun = (): void => {
          resolve()
        }
        element.addEventListener('transitionrun', begun, { once: true })
        element.addEventListener('animationstart', begun, { once: true })
        const { transition, animation, ...rest } = css
        if (transition !== undefined) element.style.transition = transition
        if (animation !== undefined) element.style.animation = animation
        // (What a transition starts from has to have been computed.)
        getComputedStyle(element).getPropertyValue('translate')
        Object.assign(element.style, rest)
      }),
    [selector, style] as const,
  )

/** Puts what moves the element half way: at 1000 s from end to end, it all but stands still there. */
const halfWay = async (page: Page, selector: string): Promise<void> => {
  await page.evaluate((at) => {
    for (const animation of document.querySelector(at)!.getAnimations()) animation.currentTime = 500_000
  }, selector)
  await frames(page)
}

const MOVES = { transition: 'translate 1000s linear', translate: '120px 0' }

for (const [what, selector, style] of [
  ['a transition of its own', '#glass', MOVES],
  ['a transition of what it stands in', '#panel', MOVES],
  ['a transition of its place in the layout', '#glass', { transition: 'left 1000s linear', left: '220px' }],
  ['an animation of its own', '#glass', { animation: 'slide 1000s linear' }],
  ['an animation of what it stands in', '#panel', { animation: 'slide 1000s linear' }],
] as const) {
  test(`half way through ${what}, glass shows what lies behind it there`, async ({ page }) => {
    await open(page)
    // Hidden, the scene is seen through the glass alone.
    await page.evaluate(() => {
      document.querySelector<HTMLElement>('#scene')!.style.visibility = 'hidden'
    })
    await frames(page)
    expect(dominant(await pixel(page, 170, 150))).toBe('red')
    await start(page, selector, style)
    await halfWay(page, selector)
    // 60 px on, this part of the glass has gone from the red quadrant to the green one.
    expect(dominant(await pixel(page, 230, 150))).toBe('green')
  })
}

for (const [what, selector, style] of [
  ['a colour', '#panel', { transition: 'background-color 1000s linear', backgroundColor: '#eee' }],
  ['an opacity', '#glass', { transition: 'opacity 1000s linear', opacity: '0.5' }],
  ['a shadow', '#glass', { transition: 'box-shadow 1000s linear', boxShadow: '0 0 9px #000' }],
  ['an animation of its look alone', '#panel', { animation: 'pulse 1s linear infinite' }],
  ['something beside it', '#foreign', MOVES],
] as const) {
  test(`${what} moves no glass: no frame is asked for`, async ({ page }) => {
    await open(page)
    await start(page, selector, style)
    expect(await asked(page)).toBe(0)
  })
}

for (const [what, end] of [
  [
    'is cancelled',
    () => {
      document.querySelector<HTMLElement>('#panel')!.style.transition = 'none'
    },
  ],
  [
    'is no longer displayed',
    () => {
      document.querySelector<HTMLElement>('#panel')!.style.display = 'none'
    },
  ],
  [
    'is taken off the page',
    () => {
      document.querySelector('#panel')!.remove()
    },
  ],
  [
    'has its glass destroyed',
    () => {
      ;(window as unknown as TestWindow).glass?.destroy()
    },
  ],
  [
    'has come to its end',
    () => {
      for (const animation of document.querySelector('#panel')!.getAnimations()) animation.finish()
    },
  ],
] as const) {
  test(`the frames stop when what moves ${what}`, async ({ page }) => {
    await open(page)
    await start(page, '#panel', MOVES)
    expect(await asked(page)).toBeGreaterThanOrEqual(9)
    await page.evaluate(end)
    await expect.poll(() => asked(page)).toBe(0)
  })
}

test('an endless animation is followed for as long as it moves the glass, and no longer', async ({ page }) => {
  await open(page)
  await start(page, '#panel', { animation: 'slide 1s linear infinite alternate' })
  expect(await asked(page)).toBeGreaterThanOrEqual(9)
  await page.evaluate(() => {
    document.querySelector<HTMLElement>('#panel')!.style.animation = 'none'
  })
  await expect.poll(() => asked(page)).toBe(0)
  // One whole turn that moves nothing says the others will not either.
  await start(page, '#panel', { animation: 'nowhere 0.1s linear infinite' })
  await expect.poll(() => asked(page)).toBe(0)
})

test('an animation that is paused asks for no frame, and is followed again when it goes on', async ({ page }) => {
  await open(page)
  await start(page, '#panel', { animation: 'slide 1s linear infinite alternate' })
  const halt = (on: boolean): Promise<void> =>
    page.evaluate((halted) => {
      document.querySelector('#panel')!.classList.toggle('halted', halted)
    }, on)
  await halt(true)
  await expect.poll(() => asked(page)).toBe(0)
  await halt(false)
  await expect.poll(() => asked(page)).toBeGreaterThanOrEqual(9)
  // By a hover: nothing in the document changes, only the pointer has moved.
  await page.evaluate(() => {
    document.querySelector('#panel')!.className = 'rests'
  })
  // (Moved again before each look: on CI Firefox has a real pointer too, beside the panel, which can take the hover.)
  let x = 200
  await expect
    .poll(async () => {
      await page.mouse.move((x ^= 1), 200)
      return asked(page)
    })
    .toBe(0)
  await page.mouse.move(700, 500)
  await expect.poll(() => asked(page)).toBeGreaterThanOrEqual(9)
})

test('of three glasses the one that moves is drawn, once a frame, also while it answers the pointer', async ({
  page,
}) => {
  await open(page)
  await page.evaluate(() => {
    const w = window as unknown as CountWindow
    const backdrop = document.querySelector<HTMLCanvasElement>('#scene')!
    for (const [i, id] of ['a', 'b', 'c'].entries()) {
      const element = Object.assign(document.createElement('div'), { id })
      element.style.cssText = `position:absolute;left:20px;top:${20 + i * 60}px;width:120px;height:40px`
      document.body.append(element)
      w.lg.createGlass(element, { backdrop, interactive: true })
    }
  })
  await expect.poll(() => asked(page)).toBe(0)
  await start(page, '#b', { animation: 'slide 2s linear infinite alternate' })
  await page.mouse.move(130, 100)
  // (The cursor light, which leans every rim to the pointer, comes in first.)
  await expect
    .poll(async () => [...new Set((await drawnOn(page, 10)).flatMap((frame) => Object.keys(frame)))])
    .toEqual(['b'])
  const counts = (await drawnOn(page, 20)).map((frame) => frame['b'] ?? 0)
  expect(Math.max(...counts)).toBe(1)
  // (It turns round at either end, where it may stand still for a frame.)
  expect(counts.filter((times) => times === 1).length).toBeGreaterThan(10)
})
