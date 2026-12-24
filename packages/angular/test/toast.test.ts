import { signal } from '@angular/core'
import { GlassToaster, toast } from '@skylence-ai/liquidglass-angular'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vite-plus/test'
import { userEvent } from 'vite-plus/test/browser'

import { backdrop, frames, loadGlassCss, must, removeBackdrops, render } from './helpers.ts'

beforeAll(loadGlassCss)
afterEach(async () => {
  vi.useRealTimers()
  removeBackdrops()
  // The real pointer stays where a click left it: put it back, or the next toaster starts out hovered (its timers wait).
  await userEvent.unhover(document.body)
})

const region = (): HTMLElement => must(document.querySelector<HTMLElement>('[data-glass-toaster]'))
const toasts = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('[data-glass-toast]')]
/** The toasts that are not on their way out. */
const standing = (): HTMLElement[] => toasts().filter((t) => t.dataset['ending'] === undefined)
const titles = (): (string | undefined)[] =>
  standing().map((t) => t.querySelector('[data-glass-toast-title]')?.textContent)
const front = (): HTMLElement => must(document.querySelector<HTMLElement>('[data-glass-toast][data-front]'))

/** A toaster whose toasts stay, with the page left still. */
const still = (inputs = '', fields: Record<string, unknown> = {}): ReturnType<typeof render> =>
  render(
    `<ng-container lgGlassToaster ${inputs.includes('duration') ? '' : 'duration="60000"'} [gather]="false" ${inputs} />`,
    [GlassToaster],
    fields,
  )

describe('GlassToaster', () => {
  it('renders nothing in place and stands a region in the top layer of the document', async () => {
    const fixture = await still()
    expect(fixture.nativeElement).toHaveProperty('childElementCount', 0)
    expect(region().matches(':popover-open')).toBe(true)
    expect(region().getAttribute('aria-label')).toBe('Notifications')
    expect([region().dataset['side'], region().dataset['align']]).toEqual(['top', 'end'])
  })

  it('shows toasts of every type from anywhere, updates one and dismisses it', async () => {
    await still('maxVisible="5"')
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
    await still('[expanded]="true" [labels]="labels"', { labels: { less: 'Minder', clear: 'Alles weg' } })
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
    await still()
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

  it('shows what was asked for before there was a toaster, once there is one', async () => {
    expect(toast('Early')).toBeUndefined()
    toast.success('Early success')
    await still()
    await frames()
    expect(titles()).toEqual(['Early', 'Early success'])
  })

  it('goes by itself after its time', async () => {
    await still('duration="5000"')
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
    toast('Short')
    toast.loading('Working')
    vi.advanceTimersByTime(4900)
    expect(titles()).toEqual(['Short', 'Working'])
    vi.advanceTimersByTime(200)
    expect(titles()).toEqual(['Working'])
  })

  it('keeps its toasts when its settings change, and says its words in the new language', async () => {
    const side = signal('top')
    const labels = signal({ close: 'Kapat' })
    const fixture = await still('[side]="side()" align="center" [labels]="labels()"', { side, labels })
    toast('Stays')
    await frames()
    const el = front()
    const close = (): string | null | undefined =>
      el.querySelector('[data-glass-toast-close]')?.getAttribute('aria-label')
    expect(close()).toBe('Kapat')
    side.set('bottom')
    labels.set({ close: 'Fermer' })
    await fixture.whenStable()
    expect([region().dataset['side'], region().dataset['align']]).toEqual(['bottom', 'center'])
    expect(front()).toBe(el)
    expect(close()).toBe('Fermer')
  })

  it('goes back to the default of a setting that is no longer given', async () => {
    const side = signal<string | undefined>('bottom')
    const fixture = await still('[side]="side()"', { side })
    expect(region().dataset['side']).toBe('bottom')
    side.set(undefined)
    await fixture.whenStable()
    expect(region().dataset['side']).toBe('top')
  })

  it('opens into a list when it is pressed', async () => {
    await still()
    toast('One')
    toast('Two')
    await frames(2)
    await userEvent.click(front())
    expect(region().dataset['open']).toBe('')
  })

  it('starts open with defaultExpanded', async () => {
    await still('defaultExpanded')
    toast('One')
    toast('Two')
    await frames(2)
    expect(region().dataset['open']).toBe('')
  })

  it('is the list its owner says (controlled): it asks and waits', async () => {
    const expanded = signal(false)
    const asked = vi.fn<(open: boolean) => void>()
    const fixture = await still('[expanded]="expanded()" (expandedChange)="asked($event)"', { expanded, asked })
    toast('One')
    toast('Two')
    await frames(2)
    await userEvent.click(front())
    expect(asked).toHaveBeenCalledWith(true)
    expect(region().dataset['open']).toBeUndefined()
    expanded.set(true)
    await fixture.whenStable()
    expect(region().dataset['open']).toBe('')
    expanded.set(false)
    await expect.poll(() => region().dataset['open']).toBeUndefined()
  })

  it('stands in the container it is given, and moves to another', async () => {
    const [first, second] = [document.createElement('section'), document.createElement('section')]
    document.body.append(first, second)
    const container = signal(first)
    const fixture = await still('[container]="container()"', { container })
    expect(region().parentElement).toBe(first)
    container.set(second)
    await fixture.whenStable()
    expect(region().parentElement).toBe(second)
    expect(document.querySelectorAll('[data-glass-toaster]')).toHaveLength(1)
    fixture.destroy()
    first.remove()
    second.remove()
  })

  it('draws on the css tier over the page, and on webgl2 only where a backdrop is passed', async () => {
    const picture = signal<HTMLCanvasElement | null>(null)
    const fixture = await still('[backdrop]="picture()"', { picture })
    toast('Over the page')
    await frames(2)
    expect(front().dataset['glassTier']).toBe('css')
    const canvas = backdrop('#3b82f6')
    canvas.style.width = '100vw'
    canvas.style.height = '100vh'
    picture.set(canvas)
    await fixture.whenStable()
    toast('Over a picture')
    await expect.poll(() => front().dataset['glassTier']).toBe('webgl2')
  })

  it('takes everything away as it is destroyed', async () => {
    const fixture = await still()
    toast('Going')
    await frames()
    fixture.destroy()
    expect(document.querySelector('[data-glass-toaster], [data-glass-toast]')).toBeNull()
  })
})
