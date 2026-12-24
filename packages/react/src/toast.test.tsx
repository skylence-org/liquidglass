import { StrictMode, useEffect, useRef, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { userEvent } from 'vite-plus/test/browser'

import { GlassToaster, toast, type GlassToasterProps } from './toast.tsx'
import { frames } from './test-helpers.ts'
import { ARRIVE, LEAD, loadGather } from '../../core/src/toast-gather.ts'

// The page effects, stood in for: whether the page can lean, and what asks it to, is the test's to say.
type Point = { x: number; y: number }
type Lean = { skip: (el: Element) => boolean; haze: number }
const effects = vi.hoisted(() => ({
  GATHER: { in: 360 },
  canGather: vi.fn<() => boolean>(() => false),
  gatherPage: vi.fn<(point: Point, options: Lean) => (() => void) | null>(() => null),
}))
vi.mock('../../core/src/page-effects/index.ts', () => effects)

const STYLES = new URL('../../core/glass.css', import.meta.url).href

beforeAll(async () => {
  const link = document.createElement('link')
  link.rel = 'stylesheet'
  link.href = STYLES
  const loaded = new Promise((resolve, reject) => {
    link.addEventListener('load', resolve)
    link.addEventListener('error', reject)
  })
  document.head.append(link)
  await loaded
})

let root: Root | null = null
let host: HTMLElement | null = null

async function mount(node: ReactNode): Promise<void> {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  const mounted = root
  flushSync(() => {
    mounted.render(node)
  })
  await frames()
}

function rerender(node: ReactNode): void {
  const mounted = root
  flushSync(() => {
    mounted?.render(node)
  })
}

afterEach(async () => {
  vi.useRealTimers()
  // The real pointer stays where a click left it: put it back, or the next toaster starts out hovered (its timers wait).
  await userEvent.unhover(document.body)
  root?.unmount()
  root = null
  host?.remove()
  host = null
})

const region = (): HTMLElement => {
  const found = document.querySelector<HTMLElement>('[data-glass-toaster]')
  if (found === null) throw new Error('no toaster')
  return found
}
const toasts = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('[data-glass-toast]')]
/** The toasts that are not on their way out. */
const standing = (): HTMLElement[] => toasts().filter((t) => t.dataset['ending'] === undefined)
const front = (): HTMLElement => {
  const found = region().querySelector<HTMLElement>('[data-glass-toast][data-front]')
  if (found === null) throw new Error('no front toast')
  return found
}

/** The toasts' own time (their timers, and the clock they keep what is left by), in the test's hands from here. */
const holdTime = (): void => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
}
const noop = (): void => {}
const text = (el: Element | undefined, part: string): string | null | undefined =>
  el?.querySelector(`[data-glass-toast-${part}]`)?.textContent
const shiftOf = (el: HTMLElement | undefined, name = 'shift'): number =>
  Number(el?.style.getPropertyValue(`--glass-toast-${name}`).replace('px', ''))
const heightOf = (el: HTMLElement | undefined): number => el?.offsetHeight ?? 0
const backdropOf = (el: HTMLElement | undefined): string => getComputedStyle(el ?? document.body).backdropFilter
const stackHeight = (): number => Number(region().style.getPropertyValue('--glass-toaster-height').replace('px', ''))
/** A picture of the viewport, in the page behind the toasts, as the glass reads it. */
function viewportPicture(): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = window.innerWidth
  canvas.height = window.innerHeight
  canvas.style.cssText = 'position:fixed;left:0;top:0;pointer-events:none'
  const context = canvas.getContext('2d')
  if (context !== null) {
    context.fillStyle = '#3b82f6'
    context.fillRect(0, 0, canvas.width, canvas.height)
  }
  document.body.append(canvas)
  return canvas
}

/** Waits for every transition and animation of the page to end. */
const settled = async (): Promise<void> => {
  await Promise.all(document.getAnimations().map((a) => a.finished.catch(noop)))
}
const press = (el: Element | null): Promise<void> => userEvent.click(el as HTMLElement)

/** A pointer event of this pointer, as late as `time` says. */
function pointer(type: string, x: number, y: number, time: number): PointerEvent {
  const event = new PointerEvent(type, { pointerId: 7, clientX: x, clientY: y, button: 0, bubbles: true })
  Object.defineProperty(event, 'timeStamp', { value: time })
  return event
}

/** A drag of a toast by `dx`, `dy` px over `ms` milliseconds. */
function swipe(toastEl: HTMLElement, dx: number, dy: number, ms = 400): void {
  const box = toastEl.getBoundingClientRect()
  const x = box.left + 40
  const y = box.top + 10
  toastEl.dispatchEvent(pointer('pointerdown', x, y, 0))
  toastEl.dispatchEvent(pointer('pointermove', x + dx / 2, y + dy / 2, ms / 2))
  toastEl.dispatchEvent(pointer('pointermove', x + dx, y + dy, ms))
  toastEl.dispatchEvent(pointer('pointerup', x + dx, y + dy, ms))
}

/** Asks for a toast from an effect, once: a ref keeps the second run of StrictMode from asking again. */
function Asks({ title }: { title: string }): ReactNode {
  const asked = useRef(false)
  useEffect(() => {
    if (asked.current) return
    asked.current = true
    toast(title)
  }, [title])
  return null
}

/** What the page was last asked to lean towards, and how. */
function leanArgs(): { point: Point; options: Lean } {
  const call = effects.gatherPage.mock.lastCall
  if (call === undefined) throw new Error('the page was not asked to lean')
  return { point: call[0], options: call[1] }
}

/** A page that asks for reduced motion. */
function reduceMotion(): void {
  const real = window.matchMedia.bind(window)
  vi.spyOn(window, 'matchMedia').mockImplementation((query) =>
    query.includes('prefers-reduced-motion')
      ? ({
          matches: true,
          media: query,
          onchange: null,
          addEventListener: noop,
          removeEventListener: noop,
          dispatchEvent: () => false,
        } as unknown as MediaQueryList)
      : real(query),
  )
}

/** A toaster with the page effects in, and the clock in the test's hands. */
async function gathering(props: GlassToasterProps = {}): Promise<void> {
  await mount(<Toaster {...props} />)
  await loadGather()
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
}

/** Three toasts in a toaster. */
async function three(props: GlassToasterProps = {}): Promise<void> {
  await mount(<Toaster {...props} />)
  toast('One')
  toast('Two')
  toast('Three')
  await frames(2)
}

/** A toaster with short timers and no waiting on the page's own motion. */
function Toaster(props: GlassToasterProps): ReactNode {
  return <GlassToaster duration={60_000} {...props} />
}

/** A toaster over a picture given as a ref. */
function Pictured(): ReactNode {
  const canvas = useRef<HTMLCanvasElement>(null)
  return (
    <>
      <canvas ref={canvas} width={800} height={600} style={{ position: 'fixed', left: 0, top: 0 }} />
      <Toaster backdrop={canvas} />
    </>
  )
}

describe('GlassToaster', () => {
  it('renders nothing in place and stands a region in the top layer of the document', async () => {
    await mount(<Toaster />)
    expect(host?.childElementCount).toBe(0)
    expect(region().getAttribute('role')).toBe('region')
    expect(region().getAttribute('aria-label')).toBe('Notifications')
    expect(region().matches(':popover-open')).toBe(true)
    expect(region().dataset['side']).toBe('top')
    expect(region().dataset['align']).toBe('end')
  })

  it('shows a toast with its title, description and type, as a live region', async () => {
    await mount(<Toaster />)
    toast({ title: 'Saved', description: 'Friday at 10:00', type: 'success' })
    await frames()
    const [first] = standing()
    expect(text(first, 'title')).toBe('Saved')
    expect(text(first, 'description')).toBe('Friday at 10:00')
    expect(first?.dataset['type']).toBe('success')
    expect(first?.getAttribute('role')).toBe('status')
    expect(first?.getAttribute('aria-live')).toBe('polite')
    expect(first?.getAttribute('aria-atomic')).toBe('true')
  })

  it('announces an error and a warning at once (role alert)', async () => {
    await mount(<Toaster />)
    toast.error('Could not save')
    toast.warning('Low battery')
    toast.info('FYI')
    await frames()
    const roles = standing().map((t) => [t.dataset['type'], t.getAttribute('role'), t.getAttribute('aria-live')])
    expect(roles).toEqual([
      ['error', 'alert', 'assertive'],
      ['warning', 'alert', 'assertive'],
      ['info', 'status', 'polite'],
    ])
  })

  it('draws a toast as card glass on the css tier with WebGL2 off (no backdrop)', async () => {
    await mount(<Toaster tier="css" />)
    toast('Hello')
    await frames(2)
    const [first] = standing()
    expect(first?.dataset['glass']).toBe('')
    expect(first?.dataset['glassCard']).toBe('')
    expect(first?.dataset['glassTier']).toBe('css')
    expect(backdropOf(first)).toContain('blur(10.25px)')
  })

  it('has a close button in the corner named in the page language (review: it was hard-coded)', async () => {
    await mount(<Toaster labels={{ close: 'Kapat', region: 'Bildirimler' }} />)
    toast('Merhaba')
    await frames()
    const close = front().querySelector('[data-glass-toast-close]')
    expect(close?.getAttribute('aria-label')).toBe('Kapat')
    expect(region().getAttribute('aria-label')).toBe('Bildirimler')
    rerender(<Toaster labels={{ close: 'Fermer', region: 'Notifications' }} />)
    expect(front().querySelector('[data-glass-toast-close]')?.getAttribute('aria-label')).toBe('Fermer')
  })

  it('closes from its corner button, and says why', async () => {
    await mount(<Toaster />)
    const onClose = vi.fn<(reason: string) => void>()
    toast({ title: 'Bye', onClose })
    await frames()
    await press(front().querySelector('[data-glass-toast-close]'))
    await vi.waitFor(() => {
      expect(toasts()).toHaveLength(0)
    })
    expect(onClose).toHaveBeenCalledExactlyOnceWith('dismiss')
  })

  it('runs an action, closes with it, and says so', async () => {
    await mount(<Toaster />)
    const onAction = vi.fn<() => void>()
    const onClose = vi.fn<(reason: string) => void>()
    toast({ title: 'Archived', action: { label: 'Undo', onAction }, onClose })
    await frames()
    await press(front().querySelector('[data-glass-toast-action]'))
    expect(onAction).toHaveBeenCalledTimes(1)
    expect(onClose).toHaveBeenCalledExactlyOnceWith('action')
  })

  it('dismisses by id, and every toast with no id (cleared)', async () => {
    await mount(<Toaster />)
    const first = toast('One')
    toast('Two')
    toast('Three')
    await frames()
    expect(standing()).toHaveLength(3)
    toast.dismiss(first)
    await vi.waitFor(() => {
      expect(standing()).toHaveLength(2)
    })
    toast.dismiss()
    await vi.waitFor(() => {
      expect(toasts()).toHaveLength(0)
    })
  })

  it('updates a toast that shows the same id', async () => {
    await mount(<Toaster />)
    toast({ id: 'job', title: 'Working', type: 'loading' })
    toast({ id: 'job', title: 'Done', type: 'success' })
    await frames()
    expect(standing()).toHaveLength(1)
    expect(text(front(), 'title')).toBe('Done')
    expect(front().dataset['type']).toBe('success')
  })

  it('follows a promise: loading, then success or error', async () => {
    await mount(<Toaster />)
    const settle: { done: (value: number) => void } = { done: noop }
    const pending = new Promise<number>((resolve) => {
      settle.done = resolve
    })
    void toast.promise(pending, { loading: 'Saving…', success: (n) => `Saved ${n}`, error: 'Could not save' })
    await frames()
    expect(front().dataset['type']).toBe('loading')
    settle.done(3)
    await vi.waitFor(() => {
      expect(text(front(), 'title')).toBe('Saved 3')
    })
    expect(front().dataset['type']).toBe('success')
    const failing = Promise.reject(new Error('no'))
    failing.catch(noop)
    void toast.promise(failing, { loading: 'Saving…', success: 'Saved', error: 'Could not save' }).catch(noop)
    await vi.waitFor(() => {
      expect(text(front(), 'title')).toBe('Could not save')
    })
  })

  it('goes by itself after its time, and a loading toast stays', async () => {
    await mount(<Toaster duration={150} />)
    toast('Short')
    toast.loading('Working')
    await vi.waitFor(() => {
      expect(standing().map((t) => t.dataset['type'])).toEqual(['loading'])
    })
  })

  it('keeps its time while the pointer is on the stack, and goes on when it leaves', async () => {
    // (The pointer is on the stack from the moment it is there, with no wait for the toast's arrival to settle (force): that
    // wait is on the page's own pace, and a slow page let the time run out first. A real pointer still, so the stack is hit.)
    await mount(<Toaster duration={1500} />)
    holdTime()
    toast('Waiting')
    await frames()
    await userEvent.hover(front(), { force: true })
    vi.advanceTimersByTime(2000)
    await frames(2)
    expect(standing()).toHaveLength(1)
    await userEvent.unhover(front(), { force: true })
    await vi.waitFor(
      () => {
        expect(standing()).toHaveLength(0)
      },
      { timeout: 4000 },
    )
  })

  it('keeps its time while the keyboard focus is in the stack', async () => {
    await mount(<Toaster duration={500} />)
    holdTime()
    toast({ title: 'Focus me', action: { label: 'Undo', onAction: noop } })
    await frames()
    front().querySelector<HTMLElement>('[data-glass-toast-action]')?.focus()
    vi.advanceTimersByTime(900)
    await frames(2)
    expect(standing()).toHaveLength(1)
    document.querySelector<HTMLElement>('[data-glass-toast-action]')?.blur()
    await vi.waitFor(
      () => {
        expect(standing()).toHaveLength(0)
      },
      { timeout: 3000 },
    )
  })

  it('shows maxVisible toasts and lets the rest wait for room', async () => {
    await mount(<Toaster maxVisible={2} />)
    const ids = [toast('One'), toast('Two'), toast('Three')]
    await frames()
    expect(standing().map((t) => text(t, 'title'))).toEqual(['One', 'Two'])
    toast.dismiss(ids[0])
    await vi.waitFor(() => {
      expect(standing()).toHaveLength(2)
    })
    expect(standing().map((t) => text(t, 'title'))).toEqual(['Two', 'Three'])
  })
})

describe('glass', () => {
  it('is the css tier over the page, and webgl2 only where a backdrop is passed', async () => {
    const canvas = viewportPicture()
    await mount(<Toaster backdrop={canvas} />)
    toast('Over a picture')
    await vi.waitFor(() => {
      expect(front().dataset['glassTier']).toBe('webgl2')
    })
    expect(front().querySelector('canvas')).not.toBeNull()
    canvas.remove()
  })

  it('draws from a backdrop given as a ref (webgl2 tier)', async () => {
    await mount(<Pictured />)
    toast('Over a picture')
    await vi.waitFor(() => {
      expect(front().dataset['glassTier']).toBe('webgl2')
    })
  })

  it('has no canvas and no GPU memory without a backdrop', async () => {
    await mount(<Toaster />)
    toast('Over the page')
    await frames(2)
    expect(front().querySelector('canvas')).toBeNull()
    expect(front().dataset['glassTier']).toBe('css')
  })
})

describe('the stack', () => {
  it('is a pile: the newest in front, the others behind it, a little smaller and lower, out of reach', async () => {
    await three()
    expect(region().dataset['open']).toBeUndefined()
    const [oldest, middle, newest] = standing()
    expect(newest?.dataset['front']).toBe('')
    expect(middle?.dataset['front']).toBeUndefined()
    expect([newest, middle, oldest].map((el) => shiftOf(el))).toEqual([0, 10, 20])
    expect([newest, middle, oldest].map((el) => shiftOf(el, 'scale'))).toEqual([1, 0.95, 0.9])
    expect(newest?.inert).toBe(false)
    expect(middle?.inert).toBe(true)
    expect(oldest?.inert).toBe(true)
    expect(stackHeight()).toBeCloseTo(heightOf(newest) + 20, 0)
  })

  it('opens into a list when it is pressed, and folds with its Show less button', async () => {
    await three()
    await userEvent.click(front())
    expect(region().dataset['open']).toBe('')
    const [first, second, third] = standing().toReversed()
    expect(shiftOf(first)).toBe(54)
    expect(shiftOf(second)).toBe(54 + heightOf(first) + 10)
    expect(shiftOf(third)).toBe(shiftOf(second) + heightOf(second) + 10)
    expect(standing().every((t) => !t.inert)).toBe(true)
    expect(region().querySelector<HTMLElement>('[data-glass-toaster-head]')?.hidden).toBe(false)
    await press(region().querySelector('[data-glass-toaster-less]'))
    expect(region().dataset['open']).toBeUndefined()
  })

  it('opens when the keyboard comes into it, and Escape folds it again', async () => {
    await three()
    await userEvent.keyboard('{F6}')
    expect(document.activeElement).toBe(region())
    await userEvent.tab()
    expect(region().dataset['open']).toBe('')
    await userEvent.keyboard('{Escape}')
    expect(region().dataset['open']).toBeUndefined()
  })

  it('clears every toast with the header button, and names the open list', async () => {
    await three({ title: 'Inbox', labels: { clear: 'Alles weg' } })
    await userEvent.click(front())
    expect(region().querySelector('[data-glass-toaster-title]')?.textContent).toBe('Inbox')
    const clear = region().querySelector<HTMLElement>('[data-glass-toaster-clear]')
    expect(clear?.textContent).toBe('Alles weg')
    expect(clear?.getAttribute('aria-label')).toBe('Alles weg')
    await userEvent.hover(front())
    await expect.poll(() => clear?.offsetWidth).toBe(32)
    await userEvent.hover(clear ?? document.body)
    await expect.poll(() => clear?.offsetWidth).toBeGreaterThan(50)
    await press(clear)
    await vi.waitFor(() => {
      expect(toasts()).toHaveLength(0)
    })
    expect(region().dataset['open']).toBeUndefined()
  })

  it('is the list the caller says (controlled): it asks and waits', async () => {
    const onExpandedChange = vi.fn<(open: boolean) => void>()
    await three({ expanded: false, onExpandedChange })
    await userEvent.click(front())
    expect(onExpandedChange).toHaveBeenCalledWith(true)
    expect(region().dataset['open']).toBeUndefined()
    rerender(<Toaster expanded onExpandedChange={onExpandedChange} />)
    expect(region().dataset['open']).toBe('')
    rerender(<Toaster expanded={false} onExpandedChange={onExpandedChange} />)
    expect(region().dataset['open']).toBeUndefined()
  })

  it('starts open when defaultExpanded says so (uncontrolled)', async () => {
    await three({ defaultExpanded: true })
    expect(region().dataset['open']).toBe('')
  })

  it('stands at the bottom with the newest lowest, and the list header over the list', async () => {
    await three({ side: 'bottom', align: 'start' })
    expect(region().dataset['side']).toBe('bottom')
    await settled()
    const bottom = region().getBoundingClientRect().bottom
    expect(Math.abs(bottom - (window.innerHeight - 16))).toBeLessThan(2)
    expect(front().getBoundingClientRect().bottom).toBeCloseTo(bottom, 0)
    expect(region().getBoundingClientRect().left).toBeCloseTo(16, 0)
  })
})

describe('swiping', () => {
  it('dismisses a toast thrown towards its edge, and says it was a swipe', async () => {
    await mount(<Toaster />)
    const onClose = vi.fn<(reason: string) => void>()
    toast({ title: 'Swipe me', onClose })
    await frames()
    swipe(front(), 120, 0)
    expect(onClose).toHaveBeenCalledExactlyOnceWith('swipe')
    expect(toasts()[0]?.style.getPropertyValue('--glass-toast-exit-x')).toBe('1')
    await vi.waitFor(() => {
      expect(toasts()).toHaveLength(0)
    })
  })

  it('brings a toast back that was not pulled far enough, or the wrong way', async () => {
    await mount(<Toaster />)
    toast('Stay')
    await frames()
    swipe(front(), 20, 0, 900)
    swipe(front(), -120, 0)
    swipe(front(), 0, 120)
    expect(standing()).toHaveLength(1)
    expect(front().style.getPropertyValue('--glass-toast-swipe-x')).toBe('')
    expect(front().dataset['swiping']).toBeUndefined()
  })

  it('does not open the pile at the end of a swipe', async () => {
    await mount(<Toaster />)
    toast('One')
    toast('Two')
    await frames(2)
    swipe(front(), 20, 0, 900)
    front().dispatchEvent(new MouseEvent('click', { bubbles: true }))
    expect(region().dataset['open']).toBeUndefined()
  })
})

describe('mounting', () => {
  it('shows a toast asked for before a toaster mounted, once one does', async () => {
    toast('Early')
    await mount(<Toaster />)
    await frames()
    expect(standing().map((t) => t.querySelector('[data-glass-toast-title]')?.textContent)).toEqual(['Early'])
  })

  it('shows a typed toast and a promise asked for before a toaster mounted, too (they were dropped)', async () => {
    toast.success('Early success')
    void toast.promise(new Promise<string>(noop), { loading: 'Early wait', success: 'Done', error: 'Failed' })
    await mount(<Toaster />)
    await frames()
    const titles = standing().map((t) => t.querySelector('[data-glass-toast-title]')?.textContent)
    expect(titles.toSorted((a, b) => String(a).localeCompare(String(b)))).toEqual(['Early success', 'Early wait'])
  })

  it('takes everything away as it unmounts, and mounts again (StrictMode runs the effect twice)', async () => {
    await mount(
      <StrictMode>
        <Toaster />
      </StrictMode>,
    )
    expect(document.querySelectorAll('[data-glass-toaster]')).toHaveLength(1)
    toast('After the second mount')
    await frames()
    expect(standing()).toHaveLength(1)
    expect(front().dataset['glass']).toBe('')
    toast('Another')
    toast('A third')
    await frames()
    expect(standing()).toHaveLength(3)
    root?.unmount()
    root = null
    await Promise.resolve()
    expect(document.querySelectorAll('[data-glass-toaster]')).toHaveLength(0)
    expect(toasts()).toHaveLength(0)
  })

  it('keeps a toast fired from an effect, as StrictMode unmounts and mounts the toaster (the simulated unmount took it)', async () => {
    await mount(
      <StrictMode>
        <Asks title="Before" />
        <Toaster />
        <Asks title="After" />
      </StrictMode>,
    )
    await frames()
    expect(document.querySelectorAll('[data-glass-toaster]')).toHaveLength(1)
    expect(standing().map((t) => text(t, 'title'))).toEqual(expect.arrayContaining(['Before', 'After']))
    expect(standing()).toHaveLength(2)
  })

  it('keeps its toasts when the page re-renders it with other settings', async () => {
    await mount(<Toaster />)
    toast('Stays')
    await frames()
    const el = front()
    rerender(<Toaster side="bottom" align="center" offset={24} />)
    expect(front()).toBe(el)
    expect(region().dataset['side']).toBe('bottom')
    expect(region().dataset['align']).toBe('center')
    expect(region().style.getPropertyValue('--glass-toaster-offset')).toBe('24px')
  })

  it('goes back to the default of a setting that is no longer given', async () => {
    await mount(<Toaster side="bottom" align="center" />)
    rerender(<Toaster />)
    expect([region().dataset['side'], region().dataset['align']]).toEqual(['top', 'end'])
  })
})

describe('gather', () => {
  beforeEach(() => {
    effects.canGather.mockReset()
    effects.canGather.mockReturnValue(true)
    effects.gatherPage.mockReset()
    effects.gatherPage.mockReturnValue(null)
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('leans the page in towards a toast LEAD ms after it arrives, once, at the middle of its place', async () => {
    await gathering()
    toast('Arrives')
    vi.advanceTimersByTime(LEAD - 1)
    expect(effects.gatherPage).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(effects.gatherPage).toHaveBeenCalledTimes(1)
    const { point, options } = leanArgs()
    const box = region().getBoundingClientRect()
    expect(point.x).toBeCloseTo(box.left + box.width / 2, 0)
    expect(point.y).toBeCloseTo(box.top + front().offsetHeight / 2, 0)
    expect(options.haze).toBe(ARRIVE.haze)
    // What it arrives in is left out of the picture of the page.
    expect(options.skip(region())).toBe(true)
    expect(options.skip(document.body)).toBe(false)
    vi.advanceTimersByTime(5000)
    expect(effects.gatherPage).toHaveBeenCalledTimes(1)
  })

  it('has the toast wait for the page: it comes up once the page is half way in', async () => {
    await gathering()
    toast('Waits')
    expect(front().dataset['entering']).toBe('')
    vi.advanceTimersByTime(LEAD + Math.round(effects.GATHER.in * ARRIVE.wait) - 1)
    expect(front().dataset['entering']).toBe('')
    vi.advanceTimersByTime(1)
    expect(front().dataset['entering']).toBeUndefined()
  })

  it('does not lean the page for a toast that was only passing through (gone inside LEAD)', async () => {
    await gathering()
    toast('Passing')
    vi.advanceTimersByTime(LEAD - 20)
    toast.dismiss()
    vi.advanceTimersByTime(5000)
    expect(effects.gatherPage).not.toHaveBeenCalled()
  })

  it('leans once for each arrival, and not again for the toasts already there', async () => {
    await gathering()
    toast('One')
    vi.advanceTimersByTime(LEAD)
    expect(effects.gatherPage).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(1000)
    toast('Two')
    vi.advanceTimersByTime(LEAD)
    expect(effects.gatherPage).toHaveBeenCalledTimes(2)
    vi.advanceTimersByTime(1000)
    toast('Three')
    vi.advanceTimersByTime(LEAD)
    expect(effects.gatherPage).toHaveBeenCalledTimes(3)
    vi.advanceTimersByTime(5000)
    expect(effects.gatherPage).toHaveBeenCalledTimes(3)
  })

  it('meets only the newest of toasts that arrive together', async () => {
    await gathering()
    toast('One')
    toast('Two')
    toast('Three')
    vi.advanceTimersByTime(5000)
    expect(effects.gatherPage).toHaveBeenCalledTimes(1)
    expect(standing()).toHaveLength(3)
    expect(standing().every((t) => t.dataset['entering'] === undefined)).toBe(true)
  })

  it('ends the lean when its toast goes before the lean has played', async () => {
    const end = vi.fn<() => void>()
    effects.gatherPage.mockReturnValue(end)
    await gathering()
    toast('Short')
    vi.advanceTimersByTime(LEAD)
    expect(effects.gatherPage).toHaveBeenCalledTimes(1)
    expect(end).not.toHaveBeenCalled()
    toast.dismiss()
    expect(end).toHaveBeenCalledTimes(1)
  })

  it('ends the lean when the toaster goes', async () => {
    const end = vi.fn<() => void>()
    effects.gatherPage.mockReturnValue(end)
    await gathering()
    toast('Short')
    vi.advanceTimersByTime(LEAD)
    root?.unmount()
    root = null
    await Promise.resolve()
    expect(end).toHaveBeenCalledTimes(1)
  })

  it('leaves the page still with gather={false}, and the toast comes up at once', async () => {
    await gathering({ gather: false })
    toast('Still')
    expect(front().dataset['entering']).toBeUndefined()
    vi.advanceTimersByTime(5000)
    expect(effects.gatherPage).not.toHaveBeenCalled()
    expect(effects.canGather).not.toHaveBeenCalled()
  })

  it('shows the toast at once where the page cannot lean (no WebGL2, a hidden page)', async () => {
    effects.canGather.mockReturnValue(false)
    await gathering()
    toast('Plain')
    expect(front().dataset['entering']).toBeUndefined()
    vi.advanceTimersByTime(5000)
    expect(effects.gatherPage).not.toHaveBeenCalled()
  })

  it('shows the toast at once under reduced motion', async () => {
    reduceMotion()
    await gathering()
    toast('Calm')
    expect(front().dataset['entering']).toBeUndefined()
    vi.advanceTimersByTime(5000)
    expect(effects.gatherPage).not.toHaveBeenCalled()
  })

  it('comes up as before while the page effects have not loaded (a toast shown first)', async () => {
    await mount(<Toaster />)
    // (Loaded already by an earlier toaster of this file: stand in for a module that is not in.)
    effects.canGather.mockReturnValue(false)
    toast('First')
    expect(front().dataset['entering']).toBeUndefined()
  })

  it('leans towards the bottom edge for a toast at the bottom', async () => {
    await gathering({ side: 'bottom', align: 'center' })
    toast('Down')
    vi.advanceTimersByTime(LEAD)
    const { point } = leanArgs()
    const box = region().getBoundingClientRect()
    expect(point.y).toBeCloseTo(box.bottom - front().offsetHeight / 2, 0)
    expect(point.x).toBeCloseTo(box.left + box.width / 2, 0)
  })
})
