import { createSignal, type JSX } from 'solid-js'
import { createStore } from 'solid-js/store'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vite-plus/test'
import { userEvent } from 'vite-plus/test/browser'

import { GlassToaster, toast, type GlassToasterProps } from '../src/index.ts'
import { cleanup, frames, loadGlassCss, mount, must, scene, unmount } from './helpers.ts'

beforeAll(async () => {
  await loadGlassCss()
})
afterEach(async () => {
  vi.useRealTimers()
  // The real pointer stays where a click left it: put it back, or the next toaster starts out hovered (its timers wait).
  await userEvent.unhover(document.body)
  cleanup()
})

const region = (): HTMLElement => must(document.querySelector<HTMLElement>('[data-glass-toaster]'))
const toasts = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('[data-glass-toast]')]
/** The toasts that are not on their way out. */
const standing = (): HTMLElement[] => toasts().filter((t) => t.dataset['ending'] === undefined)
const titles = (): (string | undefined)[] =>
  standing().map((t) => t.querySelector('[data-glass-toast-title]')?.textContent)
const front = (): HTMLElement => must(document.querySelector<HTMLElement>('[data-glass-toast][data-front]'))

/** A toaster whose toasts stay, with the page left still. */
const Still = (props: GlassToasterProps): JSX.Element => <GlassToaster duration={60_000} gather={false} {...props} />

describe('GlassToaster', () => {
  it('renders nothing in place and stands a region in the top layer of the document', async () => {
    const host = await mount(() => <Still />)
    expect(host.childElementCount).toBe(0)
    expect(region().matches(':popover-open')).toBe(true)
    expect(region().getAttribute('aria-label')).toBe('Notifications')
    expect([region().dataset['side'], region().dataset['align']]).toEqual(['top', 'end'])
  })

  it('shows toasts of every type from anywhere, updates one and dismisses it', async () => {
    await mount(() => <Still maxVisible={5} />)
    const id = toast({ title: 'Saved', description: 'Friday' })
    toast.error('Could not save')
    toast.success('Done')
    await frames()
    expect(titles()).toEqual(['Saved', 'Could not save', 'Done'])
    expect(standing().map((t) => t.getAttribute('role'))).toEqual(['status', 'alert', 'status'])
    toast.update(must(id), { title: 'Saved again' })
    expect(titles()[0]).toBe('Saved again')
    toast.dismiss(id)
    await expect.poll(titles).toEqual(['Could not save', 'Done'])
    toast.dismiss()
    await expect.poll(toasts).toHaveLength(0)
  })

  it('gives the two buttons of the open list their names, and opens the cross into its word', async () => {
    await mount(() => <Still expanded labels={{ less: 'Minder', clear: 'Alles weg' }} />)
    toast('One')
    toast('Two')
    await frames()
    const [less, clear] = ['less', 'clear'].map((name) =>
      must(region().querySelector<HTMLElement>(`[data-glass-toaster-${name}]`)),
    )
    expect([less, clear].map((button) => button?.getAttribute('aria-label'))).toEqual(['Minder', 'Alles weg'])
    expect([less, clear].map((button) => button?.textContent)).toEqual(['Minder', 'Alles weg'])
    await expect.poll(() => clear?.offsetWidth).toBe(32)
    await userEvent.hover(must(clear))
    await expect.poll(() => less?.offsetWidth).toBe(32)
    expect(clear?.offsetWidth).toBeGreaterThan(50)
  })

  it('follows a promise, and hands it back', async () => {
    await mount(() => <Still />)
    const answer = new EventTarget()
    const promise = new Promise<number>((done) => {
      answer.addEventListener('given', () => {
        done(3)
      })
    })
    const followed = toast.promise(promise, { loading: 'Saving', success: (n) => `Saved ${n}`, error: 'Failed' })
    await frames()
    expect(titles()).toEqual(['Saving'])
    answer.dispatchEvent(new Event('given'))
    await expect(followed).resolves.toBe(3)
    await expect.poll(titles).toEqual(['Saved 3'])
  })

  it('shows what was asked for before a toaster mounted, once one does', async () => {
    expect(toast('Early')).toBeUndefined()
    toast.success('Early success')
    await mount(() => <Still />)
    await frames()
    expect(titles()).toEqual(['Early', 'Early success'])
  })

  it('goes by itself after its time', async () => {
    await mount(() => <Still duration={5000} />)
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
    toast('Short')
    toast.loading('Working')
    vi.advanceTimersByTime(4900)
    expect(titles()).toEqual(['Short', 'Working'])
    vi.advanceTimersByTime(200)
    expect(titles()).toEqual(['Working'])
  })

  it('keeps its toasts when its settings change, and says its words in the new language', async () => {
    const [props, setProps] = createStore<GlassToasterProps>({ labels: { close: 'Kapat' } })
    await mount(() => <Still {...props} />)
    toast('Stays')
    await frames()
    const el = front()
    const close = (): string | null | undefined =>
      el.querySelector('[data-glass-toast-close]')?.getAttribute('aria-label')
    expect(close()).toBe('Kapat')
    setProps({ side: 'bottom', align: 'center', offset: 24, labels: { close: 'Fermer' } })
    expect(region().dataset['side']).toBe('bottom')
    expect(front()).toBe(el)
    expect(region().dataset['align']).toBe('center')
    expect(region().style.getPropertyValue('--glass-toaster-offset')).toBe('24px')
    expect(close()).toBe('Fermer')
  })

  it('goes back to the default of a setting that is no longer given', async () => {
    const [props, setProps] = createStore<GlassToasterProps>({ side: 'bottom', align: 'center' })
    await mount(() => <Still {...props} />)
    expect([region().dataset['side'], region().dataset['align']]).toEqual(['bottom', 'center'])
    setProps({ side: undefined, align: undefined })
    expect([region().dataset['side'], region().dataset['align']]).toEqual(['top', 'end'])
  })

  it('opens into a list when it is pressed, or starts open with defaultExpanded', async () => {
    await mount(() => <Still />)
    toast('One')
    toast('Two')
    await frames(2)
    await userEvent.click(front())
    expect(region().dataset['open']).toBe('')
    cleanup()
    await mount(() => <Still defaultExpanded />)
    toast('One')
    toast('Two')
    await frames(2)
    expect(region().dataset['open']).toBe('')
  })

  it('is the list its owner says (controlled): it asks and waits', async () => {
    const [expanded, setExpanded] = createSignal(false)
    const asked = vi.fn<(open: boolean) => void>()
    await mount(() => <Still expanded={expanded()} onExpandedChange={asked} />)
    toast('One')
    toast('Two')
    await frames(2)
    await userEvent.click(front())
    expect(asked).toHaveBeenCalledWith(true)
    expect(region().dataset['open']).toBeUndefined()
    setExpanded(true)
    expect(region().dataset['open']).toBe('')
    setExpanded(false)
    await expect.poll(() => region().dataset['open']).toBeUndefined()
  })

  it('stands in the container it is given, and moves to another', async () => {
    const [first, second] = [document.createElement('section'), document.createElement('section')]
    document.body.append(first, second)
    const [container, setContainer] = createSignal(first)
    await mount(() => <Still container={container()} />)
    expect(region().parentElement).toBe(first)
    setContainer(second)
    expect(region().parentElement).toBe(second)
    expect(document.querySelectorAll('[data-glass-toaster]')).toHaveLength(1)
    unmount()
    first.remove()
    second.remove()
  })

  it('draws on the css tier over the page, and on webgl2 only where a backdrop is passed', async () => {
    const [picture, setPicture] = createSignal<HTMLCanvasElement>()
    await mount(() => <Still backdrop={picture} />)
    toast('Over the page')
    await frames(2)
    expect(front().dataset['glassTier']).toBe('css')
    setPicture(scene('#3b82f6', window.innerWidth, window.innerHeight))
    toast('Over a picture')
    await expect.poll(() => front().dataset['glassTier']).toBe('webgl2')
  })

  it('takes everything away as it unmounts', async () => {
    await mount(() => <Still />)
    toast('Going')
    await frames()
    unmount()
    expect(document.querySelector('[data-glass-toaster], [data-glass-toast]')).toBeNull()
  })
})
