import { afterEach, beforeAll, describe, expect, it } from 'vite-plus/test'

import type { GlassDialogChange } from '../src/index.ts'
import Dialog from './fixtures/Dialog.svelte'
import { cleanup, frames, must, promised, render, styled } from './helpers.ts'
import { reactive } from './reactive.svelte.ts'

beforeAll(async () => {
  await styled()
})
afterEach(cleanup)

const pane = (): HTMLDialogElement => must(document.querySelector<HTMLDialogElement>('dialog[data-glass-dialog]'))
const trigger = (): HTMLElement => must(document.querySelector<HTMLElement>('#t'))
/** Presses something, and lets what follows from it reach the page. */
const press = async (selector: string): Promise<void> => {
  must(document.querySelector<HTMLElement>(selector)).click()
  await frames(2)
}
const show = async (props: Record<string, unknown> = {}): Promise<HTMLElement> => {
  const page = render(Dialog, props)
  await frames(2)
  return page
}
const prevent = (event: Event): void => {
  event.preventDefault()
}
/** What onOpenChange was told. */
const listen = (): {
  seen: [boolean, GlassDialogChange][]
  onOpenChange: (o: boolean, d: GlassDialogChange) => void
} => {
  const seen: [boolean, GlassDialogChange][] = []
  return { seen, onOpenChange: (open, details) => void seen.push([open, details]) }
}
const reasons = (seen: [boolean, GlassDialogChange][]): [boolean, string][] =>
  seen.map(([open, { reason }]) => [open, reason])

describe('GlassDialog', () => {
  it('is closed to start with, opens from its trigger over the page, and is named by its title', async () => {
    await show()
    expect(pane().open).toBe(false)
    expect(trigger().getAttribute('aria-controls')).toBe(pane().id)
    await press('#t')
    expect(pane().matches(':modal')).toBe(true)
    expect(trigger().getAttribute('aria-expanded')).toBe('true')
    expect(pane().getAttribute('aria-labelledby')).toBe(pane().querySelector('[data-glass-dialog-title]')?.id)
  })

  it('is named by its trigger under an id of its own too', async () => {
    const props = reactive<Record<string, unknown>>({ content: { id: 'mine' } })
    await show(props)
    expect([pane().id, trigger().getAttribute('aria-controls')]).toEqual(['mine', 'mine'])
    props['content'] = { id: 'other' }
    await frames(2)
    expect([pane().id, trigger().getAttribute('aria-controls')]).toEqual(['other', 'other'])
  })

  it('starts open with defaultOpen, and closes on a close part, telling its value', async () => {
    const { seen, onOpenChange } = listen()
    await show({ defaultOpen: true, onOpenChange })
    expect(pane().open).toBe(true)
    await press('[value=save]')
    expect(seen).toEqual([[false, { reason: 'close', returnValue: 'save' }]])
    expect(pane().open).toBe(false)
  })

  it('closes on Escape, and sends focus back to its trigger', async () => {
    const { seen, onOpenChange } = listen()
    await show({ onOpenChange })
    trigger().focus()
    await press('#t')
    pane().dispatchEvent(new Event('cancel', { cancelable: true }))
    await frames(2)
    expect(reasons(seen)).toEqual([
      [true, 'trigger'],
      [false, 'escape'],
    ])
    expect(pane().open).toBe(false)
    expect(document.activeElement).toBe(trigger())
  })

  it('bound to a function that refuses, a request to close changes nothing', async () => {
    const asked: boolean[] = []
    await show({
      get open() {
        return true
      },
      set open(next: boolean) {
        asked.push(next)
      },
    })
    await press('[value=cancel]')
    expect(asked).toEqual([false])
    expect(pane().open).toBe(true)
  })

  it('bound, it writes open and follows it', async () => {
    const props = reactive({ open: false })
    await show(props)
    await press('#t')
    expect([props.open, pane().open]).toEqual([true, true])
    await press('[value=cancel]')
    expect([props.open, pane().open]).toEqual([false, false])
    props.open = true
    await frames(2)
    expect(pane().open).toBe(true)
  })

  it('is an alertdialog with alert, with the focus on its first answer', async () => {
    await show({ alert: true, defaultOpen: true, field: true })
    expect(pane().getAttribute('role')).toBe('alertdialog')
    expect(document.activeElement?.getAttribute('value')).toBe('cancel')
  })

  it('focuses the first field and selects its text', async () => {
    await show({ defaultOpen: true, field: true })
    const field = must(document.querySelector<HTMLInputElement>('#field'))
    expect(document.activeElement).toBe(field)
    expect([field.selectionStart, field.selectionEnd]).toEqual([0, 7])
  })

  it('beside the page it stands in the body, and a press on its own trigger is no press outside', async () => {
    const { seen, onOpenChange } = listen()
    const page = await show({ modal: false, own: true, onOpenChange })
    expect(page.contains(pane())).toBe(false)
    expect(pane().parentElement).toBe(document.body)
    await press('#t')
    expect(pane().open).toBe(true)
    // A press on the trigger, as the browser sends it: pointerdown, then the click a frame later.
    trigger().dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    await frames()
    await press('#t')
    expect(reasons(seen)).toEqual([
      [true, 'trigger'],
      [false, 'trigger'],
    ])
    await press('#t')
    await press('[value=save]')
    expect(pane().open).toBe(false)
    await cleanup()
    expect(document.querySelector('dialog')).toBeNull()
  })

  it('stays open while the action of a close part runs, and after one that fails', async () => {
    let settle = promised()
    await show({ defaultOpen: true, save: { action: () => settle.promise } })
    const save = must(document.querySelector<HTMLElement>('[value=save]'))
    await press('[value=save]')
    expect([pane().open, save.dataset['pending']]).toEqual([true, ''])
    settle.reject(new Error('no'))
    await frames(2)
    expect([pane().open, save.dataset['pending']]).toEqual([true, undefined])
    settle = promised()
    await press('[value=save]')
    settle.resolve()
    await frames(2)
    expect(pane().open).toBe(false)
  })

  it('keeps open when a click of yours prevents it', async () => {
    await show({ defaultOpen: true, save: { onclick: prevent } })
    await press('[value=save]')
    expect(pane().open).toBe(true)
  })

  it('stays open as a look prop makes it again, and takes its glass and marks off as it unmounts', async () => {
    const props = reactive({ defaultOpen: true, content: { tint: 0.5 } })
    await show(props)
    props.content.tint = 0.2
    await frames(2)
    const was = pane()
    expect(was.open).toBe(true)
    expect(was.dataset['glassTier']).toBe('css')
    await cleanup()
    expect(was.dataset['glassTier']).toBeUndefined()
    expect(getComputedStyle(document.documentElement).overflow).not.toBe('hidden')
  })
})
