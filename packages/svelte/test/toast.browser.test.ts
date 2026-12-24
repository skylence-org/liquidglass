import { afterEach, beforeAll, describe, expect, it, vi } from 'vite-plus/test'
import { userEvent } from 'vite-plus/test/browser'

import { GlassToaster, toast, type GlassToasterProps } from '../src/index.ts'
import { cleanup, frames, must, promised, render, scene, styled } from './helpers.ts'
import { reactive } from './reactive.svelte.ts'

beforeAll(async () => {
  await styled()
})
afterEach(async () => {
  vi.useRealTimers()
  // The real pointer stays where a click left it: put it back, or the next toaster starts out hovered (its timers wait).
  await userEvent.unhover(document.body)
  await cleanup()
})

const region = (): HTMLElement => must(document.querySelector<HTMLElement>('[data-glass-toaster]'))
const toasts = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('[data-glass-toast]')]
/** The toasts that are not on their way out. */
const standing = (): HTMLElement[] => toasts().filter((t) => t.dataset['ending'] === undefined)
const titles = (): (string | undefined)[] =>
  standing().map((t) => t.querySelector('[data-glass-toast-title]')?.textContent)
const front = (): HTMLElement => must(document.querySelector<HTMLElement>('[data-glass-toast][data-front]'))
/** A toaster whose toasts stay, with the page left still. */
const still = { duration: 60_000, gather: false }
const show = async (props: GlassToasterProps = still): Promise<HTMLElement> => {
  const page = render(GlassToaster, props)
  await frames()
  return page
}

describe('GlassToaster', () => {
  it('renders nothing in place and stands a region in the top layer of the document', async () => {
    const page = await show()
    expect(page.childElementCount).toBe(0)
    expect(region().matches(':popover-open')).toBe(true)
    expect(region().getAttribute('aria-label')).toBe('Notifications')
    expect([region().dataset['side'], region().dataset['align']]).toEqual(['top', 'end'])
  })

  it('shows toasts of every type from anywhere, updates one and dismisses it', async () => {
    await show({ ...still, maxVisible: 5 })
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
    await show({ ...still, expanded: true, labels: { less: 'Minder', clear: 'Alles weg' } })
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
    await show()
    const { promise, resolve } = promised<number>()
    const followed = toast.promise(promise, { loading: 'Saving', success: (n) => `Saved ${n}`, error: 'Failed' })
    await frames()
    expect(titles()).toEqual(['Saving'])
    resolve(3)
    await expect(followed).resolves.toBe(3)
    await expect.poll(titles).toEqual(['Saved 3'])
  })

  it('shows what was asked for before a toaster mounted, once one does', async () => {
    expect(toast('Early')).toBeUndefined()
    toast.success('Early success')
    await show()
    expect(titles()).toEqual(['Early', 'Early success'])
  })

  it('goes by itself after its time', async () => {
    await show({ duration: 5000, gather: false })
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
    toast('Short')
    toast.loading('Working')
    vi.advanceTimersByTime(4900)
    expect(titles()).toEqual(['Short', 'Working'])
    vi.advanceTimersByTime(200)
    expect(titles()).toEqual(['Working'])
  })

  it('keeps its toasts when its settings change, and says its words in the new language', async () => {
    const props = reactive<GlassToasterProps>({ ...still, labels: { close: 'Kapat' } })
    await show(props)
    toast('Stays')
    await frames()
    const el = front()
    const close = (): string | null | undefined =>
      el.querySelector('[data-glass-toast-close]')?.getAttribute('aria-label')
    expect(close()).toBe('Kapat')
    Object.assign(props, { side: 'bottom', align: 'center', offset: 24, labels: { close: 'Fermer' } })
    await frames()
    expect(front()).toBe(el)
    expect([region().dataset['side'], region().dataset['align']]).toEqual(['bottom', 'center'])
    expect(region().style.getPropertyValue('--glass-toaster-offset')).toBe('24px')
    expect(close()).toBe('Fermer')
  })

  it('goes back to the default of a setting that is no longer given', async () => {
    const props = reactive<GlassToasterProps>({ ...still, side: 'bottom', align: 'center' })
    await show(props)
    expect([region().dataset['side'], region().dataset['align']]).toEqual(['bottom', 'center'])
    Object.assign(props, { side: undefined, align: undefined })
    await frames()
    expect([region().dataset['side'], region().dataset['align']]).toEqual(['top', 'end'])
  })

  it('opens into a list when it is pressed, or starts open with defaultExpanded', async () => {
    const heard = vi.fn<(open: boolean) => void>()
    await show({ ...still, onExpandedChange: heard })
    toast('One')
    toast('Two')
    await frames(2)
    await userEvent.click(front())
    await frames()
    expect(region().dataset['open']).toBe('')
    expect(heard).toHaveBeenCalledExactlyOnceWith(true)
    await cleanup()
    await show({ ...still, defaultExpanded: true })
    toast('One')
    toast('Two')
    await frames(2)
    expect(region().dataset['open']).toBe('')
  })

  it('bound, it writes expanded and follows it; bound to a function that refuses, it stays', async () => {
    const props = reactive<GlassToasterProps>({ ...still, expanded: false })
    await show(props)
    toast('One')
    toast('Two')
    await frames(2)
    await userEvent.click(front())
    await frames()
    expect([props.expanded, region().dataset['open']]).toEqual([true, ''])
    props.expanded = false
    await frames()
    expect(region().dataset['open']).toBeUndefined()
    await cleanup()
    const asked: (boolean | undefined)[] = []
    await show({
      ...still,
      get expanded() {
        return false
      },
      set expanded(next: boolean | undefined) {
        asked.push(next)
      },
    })
    toast('One')
    toast('Two')
    await frames(2)
    await userEvent.click(front())
    await frames(2)
    expect(asked).toContain(true)
    expect(region().dataset['open']).toBeUndefined()
  })

  it('stands in the container it is given, and moves to another', async () => {
    const [first, second] = [document.createElement('section'), document.createElement('section')]
    document.body.append(first, second)
    const props = reactive<GlassToasterProps>({ ...still, container: first })
    await show(props)
    expect(region().parentElement).toBe(first)
    props.container = second
    await frames()
    expect(region().parentElement).toBe(second)
    expect(document.querySelectorAll('[data-glass-toaster]')).toHaveLength(1)
    await cleanup()
    first.remove()
    second.remove()
  })

  it('draws on the css tier over the page, and on webgl2 only where a backdrop is passed', async () => {
    const props = reactive<GlassToasterProps>({ ...still })
    await show(props)
    toast('Over the page')
    await frames(2)
    expect(front().dataset['glassTier']).toBe('css')
    const picture = scene('#3b82f6')
    picture.style.width = '100vw'
    picture.style.height = '100vh'
    props.backdrop = picture
    await frames()
    toast('Over a picture')
    await expect.poll(() => front().dataset['glassTier'], { timeout: 15_000 }).toBe('webgl2')
  }, 20_000)

  it('takes everything away as it unmounts', async () => {
    await show()
    toast('Going')
    await frames()
    await cleanup()
    expect(document.querySelector('[data-glass-toaster], [data-glass-toast]')).toBeNull()
  })
})
