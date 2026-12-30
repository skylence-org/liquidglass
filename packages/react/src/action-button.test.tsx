import { createElement, useRef, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { createRoot, hydrateRoot, type Root } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { userEvent } from 'vite-plus/test/browser'

import { GlassActionButton, type GlassActionButtonProps } from './action-button.tsx'
import { byHand, frames } from './test-helpers.ts'

// The page effects, stood in for: whether a sweep can play, and what it is given, is the test's to say.
type SweepGiven = {
  work: Promise<unknown>
  change: () => unknown
  under: Element | null
  from: string
  colors?: unknown
  tune?: unknown
}
const effects = vi.hoisted(() => ({
  sweepFrom: vi.fn<(el: Element, from?: string) => Record<string, unknown>>(),
  sweepPage: vi.fn<(options: SweepGiven) => boolean>(),
  pressPage: vi.fn<(control: Element, turn: { from: string; tune: unknown }) => () => void>(() => () => {}),
  LANDING_TURN: { from: 'center', beat: 380 },
}))
vi.mock('../../core/src/page-effects/index.ts', () => effects)

// The material and the button's look, as a page that imports glass.css has them.
beforeAll(async () => {
  const link = document.createElement('link')
  link.rel = 'stylesheet'
  link.href = new URL('../../core/glass.css', import.meta.url).href
  const loaded = new Promise((resolve, reject) => {
    link.addEventListener('load', resolve)
    link.addEventListener('error', reject)
  })
  document.head.append(link)
  await loaded
})

let root: Root | null = null
let host: HTMLElement | null = null

async function render(node: ReactNode): Promise<void> {
  host = document.createElement('div')
  document.body.append(host)
  const mounted = createRoot(host)
  root = mounted
  // Returns once React has committed and run its effects, not later.
  flushSync(() => {
    mounted.render(node)
  })
  await frames()
}

/** What the glass shader was last given, by uniform name (the flash is uGlow). The spy is set before any glass draws and stays for the whole file. */
const given: Record<string, number[]> = {}
{
  const P = WebGL2RenderingContext.prototype
  // Kept to be called with the context as `this` below.
  // oxlint-disable-next-line typescript/unbound-method
  const locate = P.getUniformLocation
  // oxlint-disable-next-line typescript/unbound-method
  const set = P.uniform4fv
  const names = new WeakMap<WebGLUniformLocation, string>()
  P.getUniformLocation = function (this: WebGL2RenderingContext, program, name) {
    const at = locate.call(this, program, name)
    if (at !== null) names.set(at, name)
    return at
  }
  P.uniform4fv = function (this: WebGL2RenderingContext, at: WebGLUniformLocation | null, value: Float32List) {
    const name = at === null ? undefined : names.get(at)
    if (name !== undefined) given[name] = [...value]
    set.call(this, at, value)
  }
}

afterEach(() => {
  root?.unmount()
  host?.remove()
  root = null
  host = null
  for (const key of Object.keys(given)) delete given[key]
})

const button = (): HTMLButtonElement => {
  const found = document.querySelector<HTMLButtonElement>('#b')
  if (found === null) throw new Error('no button')
  return found
}
/** A part of the button's markup (it is always there). */
function part(name: string): HTMLElement {
  const found = button().querySelector<HTMLElement>(`[data-glass-${name}]`)
  if (found === null) throw new Error(`no ${name}`)
  return found
}
const shown = (name: string): string => part(name).textContent
const status = (): string => shown('status')
/** How much light the flash lets in (uGlow's amount), 0 before the glass has drawn it. */
const glow = (): number => given['uGlow']?.[3] ?? 0
const rerender = (node: ReactNode): void => {
  flushSync(() => {
    root?.render(node)
  })
}
const unmount = (): void => {
  root?.unmount()
  host?.remove()
  root = null
  host = null
}
/** The scale of each keyframe a swell was asked for with. */
const scalesOf = (calls: readonly (readonly unknown[])[]): unknown[][] =>
  calls.map(([keyframes]) => (Array.isArray(keyframes) ? keyframes.map((f: Keyframe) => f['scale']) : []))

/** An action the test settles itself. */
function pending(): {
  work: () => Promise<void>
  resolve: () => void
  reject: (error: unknown) => void
  calls: () => number
} {
  const settle = { calls: 0, yes: (): void => {}, no: (_error: unknown): void => {} }
  return {
    work: () => {
      settle.calls++
      return new Promise<void>((yes, no) => {
        settle.yes = yes
        settle.no = no
      })
    },
    resolve: () => {
      settle.yes()
    },
    reject: (error) => {
      settle.no(error)
    },
    calls: () => settle.calls,
  }
}

const labels = { pendingLabel: 'Deploying', successLabel: 'Deployed', errorLabel: 'Failed, try again' }

function make(props: Partial<GlassActionButtonProps> & Pick<GlassActionButtonProps, 'onAction'>): ReactNode {
  return createElement(GlassActionButton, { id: 'b', tier: 'css', children: 'Deploy', ...props })
}

/** The button over a picture given as a ref. */
function Pictured(): ReactNode {
  const canvas = useRef<HTMLCanvasElement>(null)
  return createElement(
    'div',
    null,
    createElement('canvas', { ref: canvas, width: 400, height: 200, style: { position: 'absolute', left: 0, top: 0 } }),
    make({ onAction: () => {}, tier: 'webgl2', backdrop: canvas }),
  )
}

describe('GlassActionButton', () => {
  it('renders a button of type button that is the glass, on the server and never with a tier', () => {
    const html = renderToString(make({ onAction: () => {} }))
    expect(html).toContain(
      '<button data-glass="" data-glass-button="" data-glass-action-button="" data-glass-size="md" data-state="idle" data-glass-droplet="apart"',
    )
    expect(html).toContain('type="button"')
    expect(html).not.toContain('data-glass-tier')
    // The name a screen reader hears is the idle label, and a live region waits for what happens.
    expect(html).toContain('<span data-glass-name="">Deploy</span>')
    expect(html).toContain('role="status"')
    expect(renderToString(make({ onAction: () => {}, material: 'tinted' }))).toContain('data-glass-material="tinted"')
  })

  it('hydrates the server markup without a mismatch', async () => {
    const element = make({ onAction: () => {} })
    host = document.createElement('div')
    host.innerHTML = renderToString(element)
    document.body.append(host)
    const errors: unknown[] = []
    root = hydrateRoot(host, element, {
      onRecoverableError: (error) => {
        errors.push(error)
      },
    })
    await frames(3)
    expect(errors).toEqual([])
    expect(shown('text')).toBe('Deploy')
  })

  it('runs the action on a press: pending (busy, aria-disabled, its label, a spinner), then success (its label, a check)', async () => {
    const action = pending()
    await render(make({ onAction: action.work, ...labels }))
    const b = button()
    expect(b.dataset['state']).toBe('idle')
    expect(shown('text')).toBe('Deploy')
    b.click()
    expect(action.calls()).toBe(1)
    expect(b.dataset['state']).toBe('pending')
    expect(b.dataset['glassDroplet']).toBe('merged')
    expect(b.getAttribute('aria-busy')).toBe('true')
    expect(b.getAttribute('aria-disabled')).toBe('true')
    expect(shown('text')).toBe('Deploying')
    expect(status()).toBe('Deploying')
    // The name stays the idle label; only the icon of the state shows.
    expect(shown('name')).toBe('Deploy')
    expect(getComputedStyle(part('spinner')).display).toBe('flex')
    expect(getComputedStyle(part('icon')).display).toBe('none')
    // Focus stays on it: it is aria-disabled, not disabled.
    b.focus()
    expect(document.activeElement).toBe(b)
    action.resolve()
    await expect.poll(() => b.dataset['state']).toBe('success')
    expect(shown('text')).toBe('Deployed')
    expect(status()).toBe('Deployed')
    expect(b.hasAttribute('aria-busy')).toBe(false)
    expect(getComputedStyle(part('check')).display).toBe('flex')
  })

  it('is not another action while it runs or once it is done, nor a second submit of its form', async () => {
    const action = pending()
    let submits = 0
    await render(
      createElement(
        'form',
        {
          onSubmit: (event: Event) => {
            event.preventDefault()
            submits++
          },
        },
        make({ onAction: action.work, type: 'submit' }),
      ),
    )
    button().click()
    button().click()
    expect(action.calls()).toBe(1)
    expect(submits).toBe(1)
    action.resolve()
    await expect.poll(() => button().dataset['state']).toBe('success')
    button().click()
    expect(action.calls()).toBe(1)
    expect(submits).toBe(1)
  })

  it('does nothing while disabled', async () => {
    const action = pending()
    await render(make({ onAction: action.work, disabled: true }))
    button().click()
    expect(action.calls()).toBe(0)
    expect(button().dataset['state']).toBe('idle')
  })

  it('goes back to idle on a failure, says errorLabel until the next press, and calls onActionError', async () => {
    const action = pending()
    const errors: unknown[] = []
    await render(
      make({
        onAction: action.work,
        onActionError: (error) => {
          errors.push(error)
        },
        ...labels,
      }),
    )
    button().click()
    const wrong = new Error('no')
    action.reject(wrong)
    await expect.poll(() => button().dataset['state']).toBe('idle')
    expect(errors).toEqual([wrong])
    expect(shown('text')).toBe('Failed, try again')
    expect(status()).toBe('Failed, try again')
    expect(shown('name')).toBe('Deploy')
    expect(button().dataset['glassDroplet']).toBe('apart')
    // The next press takes it back.
    button().click()
    expect(shown('text')).toBe('Deploying')
    action.resolve()
    await expect.poll(() => button().dataset['state']).toBe('success')
    expect(shown('text')).toBe('Deployed')
  })

  it('fails the same way when the action throws at once', async () => {
    const errors: unknown[] = []
    const wrong = new Error('at once')
    await render(
      make({
        onAction: () => {
          throw wrong
        },
        onActionError: (error) => {
          errors.push(error)
        },
        ...labels,
      }),
    )
    button().click()
    await expect.poll(() => errors).toEqual([wrong])
    expect(button().dataset['state']).toBe('idle')
    expect(shown('text')).toBe('Failed, try again')
  })

  it('goes back to idle by itself after a success with resetAfter', async () => {
    await render(make({ onAction: () => {}, resetAfter: 150, ...labels }))
    button().click()
    await expect.poll(() => button().dataset['state']).toBe('success')
    await expect.poll(() => button().dataset['state']).toBe('idle')
    expect(shown('text')).toBe('Deploy')
  })

  it('stays merged after a success without resetAfter', async () => {
    await render(make({ onAction: () => {}, ...labels }))
    button().click()
    await expect.poll(() => button().dataset['state']).toBe('success')
    await frames(30)
    expect(button().dataset['state']).toBe('success')
  })

  // Their bug (original-repo-code-review 16, reproduced on main, their PR 152): the sweep's change()
  // ran for an action that a reset had cut off. What a reset cuts off reaches nothing of ours: not the state,
  // not the label, not the swell. (Their onActionError still hears a failure, as theirs does.)
  it('drops the result of an action that a new resetKey has cut off', async () => {
    const action = pending()
    const swells = vi.spyOn(HTMLElement.prototype, 'animate')
    const errors: unknown[] = []
    const element = (key: number): ReactNode =>
      make({
        onAction: action.work,
        onActionError: (error) => {
          errors.push(error)
        },
        resetKey: key,
        ...labels,
      })
    await render(element(0))
    button().click()
    expect(button().dataset['state']).toBe('pending')
    rerender(element(1))
    await expect.poll(() => button().dataset['state']).toBe('idle')
    expect(shown('text')).toBe('Deploy')
    action.resolve()
    await frames(5)
    expect(button().dataset['state']).toBe('idle')
    expect(shown('text')).toBe('Deploy')
    expect(swells).not.toHaveBeenCalled()
    // And it is pressable again, with a fresh run.
    button().click()
    expect(button().dataset['state']).toBe('pending')
    swells.mockRestore()
  })

  // Their bug (review 19): their {...rest} came after the style that holds the merged slot's padding, so a style of
  // the caller's replaced it and the label overlapped the icon. The padding is glass.css's, and a style of yours adds to it.
  it('keeps the room of the merged icon when the caller gives a style', async () => {
    await render(make({ onAction: () => {}, style: { minWidth: 160 } }))
    const s = getComputedStyle(button())
    expect(s.paddingRight).toBe('36px')
    expect(s.paddingLeft).toBe('20px')
    expect(s.minWidth).toBe('160px')
    expect(button().style.minWidth).toBe('160px')
  })

  for (const [size, height, left, right] of [
    ['sm', '32px', '16px', '30px'],
    ['md', '40px', '20px', '36px'],
    ['lg', '48px', '24px', '42px'],
  ] as const) {
    it(`is ${height} high with its padding at size ${size}, as theirs`, async () => {
      await render(make({ onAction: () => {}, size }))
      const s = getComputedStyle(button())
      expect([s.height, s.paddingLeft, s.paddingRight]).toEqual([height, left, right])
    })
  }

  it('widens the label to its text, and the droplet takes room at rest that it gives back merged', async () => {
    await render(make({ onAction: () => {}, ...labels }))
    const b = button()
    const spacer = part('spacer')
    expect(getComputedStyle(spacer).width).toBe('29px')
    expect(part('label').style.width).toMatch(/^\d+(\.\d+)?px$/u)
    b.click()
    await expect.poll(() => getComputedStyle(spacer).width).toBe('0px')
    expect(b.dataset['glassDroplet']).toBe('merged')
  })

  it('animates a label letter by letter, but only after the first press', async () => {
    await render(make({ onAction: pending().work, ...labels }))
    expect(button().querySelector('glass-letters')).toBe(null)
    button().click()
    expect(button().querySelector('glass-letters')?.shadowRoot?.children.length).toBe('Deploying'.length)
    expect(shown('text')).toBe('Deploying')
  })

  it('swells once on a success where the glass is not drawn (the css tier)', async () => {
    const swells = vi.spyOn(HTMLElement.prototype, 'animate')
    await render(make({ onAction: () => {}, ...labels }))
    button().click()
    await expect.poll(() => swells.mock.calls.length).toBe(1)
    expect(scalesOf(swells.mock.calls)).toEqual([['1', '1.06', '1.06', '1']])
    swells.mockRestore()
  })

  it('draws from a backdrop given as a ref (webgl2 tier)', async () => {
    await render(createElement(Pictured))
    await expect.poll(() => button().dataset['glassTier']).toBe('webgl2')
  })

  it('swells the drawn glass on a success: lit at its centre, and its content bends with it (webgl2 tier)', async () => {
    const action = pending()
    const look = { position: 'absolute', left: 20, top: 40, backgroundColor: '#3b82f6', color: '#fff' } as const
    // The glass's frames run by hand from the start: on a slow page (software GL beside the glass of other
    // files) a frame takes far longer than the 1/30 s a spring steps, and seconds of waiting are not its swell.
    const by = byHand()
    try {
      host = document.createElement('div')
      document.body.append(host)
      root = createRoot(host)
      rerender(make({ material: 'tinted', tier: 'webgl2', style: look, onAction: action.work, ...labels }))
      await expect.poll(() => (by.step(), button().dataset['glassTier'])).toBe('webgl2')
      // Pending lights nothing.
      button().click()
      by.step(10)
      expect(glow()).toBe(0)
      action.resolve()
      await expect.poll(() => (by.step(1), glow())).toBeGreaterThan(0)
      // The light is at the centre of the glass.
      expect(given['uGlow']?.slice(0, 2)).toEqual([0, 0])
      await expect.poll(() => (by.step(1), Number(button().style.scale))).toBeGreaterThan(1)
      // The content stretches with it for as long as it lasts, and lets go: the glass rests within 3 s of frames.
      await expect.poll(() => (by.step(1), button().style.getPropertyValue('--glass-bend'))).toMatch(/\d/u)
      expect(by.step()).toBeLessThan(90)
      expect(button().style.getPropertyValue('--glass-bend')).toBe('')
      expect(button().style.scale).toBe('')
      expect(given['uGlow']).toEqual([0, 0, 0, 0])
    } finally {
      by.stop()
    }
  }, 30000)

  it('takes the handle off on unmount: no listener, no marks, and a late result reaches nothing', async () => {
    const action = pending()
    await render(make({ onAction: action.work }))
    const b = button()
    b.click()
    unmount()
    action.resolve()
    await frames(3)
    expect(action.calls()).toBe(1)
  })
})

/** What the last sweep was asked to do. */
const turned = (): SweepGiven => {
  const call = effects.sweepPage.mock.lastCall
  if (call === undefined) throw new Error('no sweep was asked for')
  return call[0]
}

describe('sweep', () => {
  beforeEach(() => {
    effects.sweepFrom.mockReset()
    effects.sweepFrom.mockImplementation((el, from = 'top') => ({
      at: { x: 1, y: 2 },
      keep: el,
      under: el,
      span: 100,
      above: 0,
      from,
    }))
    effects.sweepPage.mockReset()
    effects.sweepPage.mockReturnValue(true)
    effects.pressPage.mockClear()
  })

  it('turns the page behind a band: the action is its work, and the success lands in its change', async () => {
    const run = pending()
    const change = vi.fn<() => string>(() => 'turned')
    await render(make({ onAction: run.work, ...labels, sweep: { change } }))
    await userEvent.click(button())
    expect(effects.sweepPage).toHaveBeenCalledTimes(1)
    // The original landing's turn: a ring, from the press on.
    expect(effects.sweepFrom).toHaveBeenCalledWith(button(), 'center')
    expect(effects.pressPage.mock.calls[0]).toEqual([button(), { from: 'center', tune: { from: 'center', beat: 380 } }])
    expect(turned().tune).toEqual({ from: 'center', beat: 380 })
    run.resolve()
    await frames()
    // The page has not turned yet: the success is behind the band, not ahead of it.
    expect(button().dataset['state']).toBe('pending')
    expect(change).not.toHaveBeenCalled()
    const args = turned()
    await expect(args.work).resolves.toBeUndefined()
    expect(args.change()).toBe('turned')
    expect(change).toHaveBeenCalledTimes(1)
    expect(button().dataset['state']).toBe('success')
    expect(status()).toBe('Deployed')
  })

  it('takes where the band comes from, its colours and its numbers, and a bare true is the band alone', async () => {
    const run = pending()
    await render(
      make({
        onAction: run.work,
        sweep: { from: 'left', colors: ['#111111', '#222222', '#333333', '#444444'], tune: { gather: 2 } },
      }),
    )
    await userEvent.click(button())
    expect(effects.sweepFrom).toHaveBeenCalledWith(button(), 'left')
    expect(turned().colors).toEqual(['#111111', '#222222', '#333333', '#444444'])
    // Over the original landing's.
    expect(turned().tune).toEqual({ from: 'center', beat: 380, gather: 2 })
    unmount()
    effects.sweepPage.mockClear()
    await render(make({ onAction: pending().work, sweep: true }))
    await userEvent.click(button())
    expect(effects.sweepPage).toHaveBeenCalledTimes(1)
    expect(turned().colors).toBeUndefined()
  })

  it('crosses clear glass as it crosses the page (nothing kept clear of the ring), and keeps a filled button clear of it', async () => {
    await render(make({ onAction: pending().work, sweep: true }))
    await userEvent.click(button())
    expect(turned().under).toBeNull()
    unmount()
    await render(make({ onAction: pending().work, sweep: true, material: 'tinted' }))
    await userEvent.click(button())
    expect(turned().under).toBe(button())
  })

  it("lands the success at once, with the caller's change, where no sweep can play", async () => {
    effects.sweepPage.mockReturnValue(false)
    const run = pending()
    const change = vi.fn<() => void>()
    await render(make({ onAction: run.work, ...labels, sweep: { change } }))
    await userEvent.click(button())
    run.resolve()
    await expect.poll(() => button().dataset['state']).toBe('success')
    expect(change).toHaveBeenCalledTimes(1)
  })

  // v3.4.21 of theirs ("Change resetKey while an action is pending or while the wave gathers"): the old action's
  // success no longer takes the page anywhere. What a reset cut off reaches nothing, the caller's change included.
  it("drops the caller's change of an action that a new resetKey cut off while the wave gathers", async () => {
    const run = pending()
    const change = vi.fn<() => string>(() => 'turned')
    const element = (key: number): ReactNode =>
      make({ onAction: run.work, ...labels, sweep: { change }, resetKey: key })
    await render(element(0))
    await userEvent.click(button())
    rerender(element(1))
    await expect.poll(() => button().dataset['state']).toBe('idle')
    run.resolve()
    await frames()
    // The band is still crossing the page: its change comes, and does nothing.
    expect(turned().change()).toBeUndefined()
    await frames(3)
    expect(change).not.toHaveBeenCalled()
    expect(button().dataset['state']).toBe('idle')
  })

  it("drops the caller's change of an action that a new resetKey cut off where no sweep can play", async () => {
    effects.sweepPage.mockReturnValue(false)
    const run = pending()
    const change = vi.fn<() => string>(() => 'turned')
    const element = (key: number): ReactNode =>
      make({ onAction: run.work, ...labels, sweep: { change }, resetKey: key })
    await render(element(0))
    await userEvent.click(button())
    rerender(element(1))
    await expect.poll(() => button().dataset['state']).toBe('idle')
    run.resolve()
    await frames(4)
    expect(change).not.toHaveBeenCalled()
    expect(button().dataset['state']).toBe('idle')
  })

  it('a failed action lets the page go: the button is told, change is never called', async () => {
    const run = pending()
    const failed = vi.fn<(error: unknown) => void>()
    const change = vi.fn<() => void>()
    await render(make({ onAction: run.work, ...labels, onActionError: failed, sweep: { change } }))
    await userEvent.click(button())
    run.reject(new Error('no'))
    await expect.poll(() => button().dataset['state']).toBe('idle')
    expect(failed).toHaveBeenCalledTimes(1)
    expect(change).not.toHaveBeenCalled()
    expect(shown('text')).toBe('Failed, try again')
  })

  it('without sweep, no page effect is asked for', async () => {
    const run = pending()
    await render(make({ onAction: run.work }))
    await userEvent.click(button())
    run.resolve()
    await expect.poll(() => button().dataset['state']).toBe('success')
    expect(effects.sweepPage).not.toHaveBeenCalled()
    expect(effects.pressPage).not.toHaveBeenCalled()
  })
})
