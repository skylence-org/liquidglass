import { h, shallowRef } from 'vue'
import { afterEach, beforeAll, describe, expect, it } from 'vite-plus/test'

import {
  GlassDialog,
  GlassDialogClose,
  GlassDialogContent,
  GlassDialogFooter,
  GlassDialogTitle,
  GlassDialogTrigger,
  type GlassDialogChange,
} from '../src/index.ts'
import { cleanup, frames, mount, must, styled, unmount } from './support.ts'

beforeAll(async () => {
  await styled()
})
afterEach(cleanup)

const pane = (): HTMLDialogElement => must(document.querySelector<HTMLDialogElement>('dialog[data-glass-dialog]'))
/** The id its trigger names. */
const controls = (): string | null => must(document.querySelector('#t')).getAttribute('aria-controls')
/** Presses something, and lets what follows from it reach the page. */
const press = async (selector: string): Promise<void> => {
  must(document.querySelector<HTMLElement>(selector)).click()
  await frames(2)
}

type Props = Record<string, unknown>
const rename = (root: Props = {}, content: Props = {}) =>
  h(GlassDialog, root, () => [
    h(GlassDialogTrigger, { id: 't' }, () => 'Rename'),
    h(GlassDialogContent, content, () => [
      h(GlassDialogTitle, () => 'Rename Board'),
      h(GlassDialogFooter, () => [
        h(GlassDialogClose, { value: 'cancel' }, () => 'Cancel'),
        h(GlassDialogClose, { variant: 'solid', value: 'save' }, () => 'Save'),
      ]),
    ]),
  ])

/** What openChange was told. */
const listen = () => {
  const seen: [boolean, GlassDialogChange][] = []
  return {
    seen,
    onOpenChange: (open: boolean, details: GlassDialogChange) => {
      seen.push([open, details])
    },
  }
}

describe('GlassDialog', () => {
  it('is closed to start with, opens from its trigger over the page, and is named by its title', async () => {
    await mount(() => rename())
    expect(pane().open).toBe(false)
    expect(document.querySelector('#t')?.getAttribute('aria-controls')).toBe(pane().id)
    await press('#t')
    expect(pane().matches(':modal')).toBe(true)
    expect(document.querySelector('#t')?.getAttribute('aria-expanded')).toBe('true')
    expect(pane().getAttribute('aria-labelledby')).toBe(pane().querySelector('[data-glass-dialog-title]')?.id)
  })

  it('is named by its trigger under an id of its own too', async () => {
    const id = shallowRef<string | undefined>('mine')
    await mount(() => rename({}, { id: id.value }))
    expect([pane().id, controls()]).toEqual(['mine', 'mine'])
    id.value = 'other'
    await frames(2)
    expect([pane().id, controls()]).toEqual(['other', 'other'])
  })

  it('starts open with defaultOpen, and closes on a close part, telling its value', async () => {
    const { seen, onOpenChange } = listen()
    await mount(() => rename({ defaultOpen: true, onOpenChange }))
    expect(pane().open).toBe(true)
    await press('[value=save]')
    expect(seen).toEqual([[false, { reason: 'close', returnValue: 'save' }]])
    expect(pane().open).toBe(false)
  })

  it('closes on Escape, and sends focus back to its trigger', async () => {
    const { seen, onOpenChange } = listen()
    await mount(() => rename({ onOpenChange }))
    document.querySelector<HTMLElement>('#t')?.focus()
    await press('#t')
    pane().dispatchEvent(new Event('cancel', { cancelable: true }))
    await frames(2)
    expect(seen.map(([open, { reason }]) => [open, reason])).toEqual([
      [true, 'trigger'],
      [false, 'escape'],
    ])
    expect(pane().open).toBe(false)
    expect(document.activeElement?.id).toBe('t')
  })

  it('controlled: a request to close changes nothing until open does', async () => {
    const { seen, onOpenChange } = listen()
    const open = shallowRef(true)
    await mount(() => rename({ open: open.value, onOpenChange }))
    await press('[value=cancel]')
    expect(seen.map(([next]) => next)).toEqual([false])
    expect(pane().open).toBe(true)
    open.value = false
    await frames(2)
    expect(pane().open).toBe(false)
  })

  it('takes v-model:open', async () => {
    const open = shallowRef(false)
    await mount(() =>
      rename({
        open: open.value,
        'onUpdate:open': (next: boolean) => {
          open.value = next
        },
      }),
    )
    await press('#t')
    expect([open.value, pane().open]).toEqual([true, true])
    await press('[value=cancel]')
    expect([open.value, pane().open]).toEqual([false, false])
  })

  it('is an alertdialog with alert, with the focus on its first answer', async () => {
    await mount(() => rename({ alert: true, defaultOpen: true }))
    expect(pane().getAttribute('role')).toBe('alertdialog')
    expect(document.activeElement?.getAttribute('value')).toBe('cancel')
  })

  it('focuses the first field and selects its text', async () => {
    await mount(() =>
      h(GlassDialog, { defaultOpen: true }, () =>
        h(GlassDialogContent, () => [h('input', { id: 'first', value: 'Roadmap' }), h(GlassDialogClose, () => 'Done')]),
      ),
    )
    const field = must(document.querySelector<HTMLInputElement>('#first'))
    expect(document.activeElement).toBe(field)
    expect([field.selectionStart, field.selectionEnd]).toEqual([0, 7])
  })

  it('beside the page it stands in the body, and a press on its own trigger (asChild) is no press outside', async () => {
    const { seen, onOpenChange } = listen()
    const host = await mount(() =>
      h(GlassDialog, { modal: false, onOpenChange }, () => [
        h(GlassDialogTrigger, { asChild: true }, () => h('button', { id: 'own', type: 'button' }, 'Rename')),
        h(GlassDialogContent, () => h(GlassDialogTitle, () => 'Rename Board')),
      ]),
    )
    expect(host.contains(pane())).toBe(false)
    expect(pane().parentElement).toBe(document.body)
    await press('#own')
    expect(pane().open).toBe(true)
    // A press on the trigger, as the browser sends it: pointerdown, then the click a frame later.
    document.querySelector('#own')?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    await frames()
    await press('#own')
    expect(seen.map(([open, { reason }]) => [open, reason])).toEqual([
      [true, 'trigger'],
      [false, 'trigger'],
    ])
    unmount()
    expect(document.querySelector('dialog')).toBeNull()
  })

  it('stays open while the action of a close part runs, and after one that fails', async () => {
    const settle = { yes: (): void => {}, no: (): void => {} }
    const action = (): Promise<void> =>
      new Promise((resolve, reject) => {
        settle.yes = resolve
        settle.no = () => {
          reject(new Error('no'))
        }
      })
    await mount(() =>
      h(GlassDialog, { defaultOpen: true }, () =>
        h(GlassDialogContent, () => h(GlassDialogClose, { id: 'c', action }, () => 'Save')),
      ),
    )
    const close = must(document.querySelector<HTMLElement>('#c'))
    await press('#c')
    expect([pane().open, close.dataset['pending']]).toEqual([true, ''])
    settle.no()
    await frames(2)
    expect([pane().open, close.dataset['pending']]).toEqual([true, undefined])
    await press('#c')
    settle.yes()
    await frames(2)
    expect(pane().open).toBe(false)
  })

  it('keeps open when a click of yours prevents it', async () => {
    await mount(() =>
      h(GlassDialog, { defaultOpen: true }, () =>
        h(GlassDialogContent, () =>
          h(
            GlassDialogClose,
            {
              id: 'c',
              onClick: (event: MouseEvent) => {
                event.preventDefault()
              },
            },
            () => 'Save',
          ),
        ),
      ),
    )
    await press('#c')
    expect(pane().open).toBe(true)
  })

  it('takes its glass and its marks off the page as it unmounts open', async () => {
    await mount(() => rename({ defaultOpen: true }))
    const was = pane()
    expect(was.dataset['glassTier']).toBe('css')
    unmount()
    expect(was.dataset['glassTier']).toBeUndefined()
    expect(getComputedStyle(document.documentElement).overflow).not.toBe('hidden')
  })
})
