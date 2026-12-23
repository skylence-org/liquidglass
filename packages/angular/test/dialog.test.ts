import { signal } from '@angular/core'
import {
  GlassButton,
  GlassDialog,
  GlassDialogClose,
  GlassDialogContent,
  GlassDialogFooter,
  GlassDialogTitle,
  GlassDialogTrigger,
  type GlassDialogChange,
} from '@skylence-ai/liquidglass-angular'
import { beforeAll, describe, expect, it, vi } from 'vite-plus/test'

import { frames, loadGlassCss, must, render } from './helpers.ts'

beforeAll(loadGlassCss)

const imports = [
  GlassButton,
  GlassDialog,
  GlassDialogClose,
  GlassDialogContent,
  GlassDialogFooter,
  GlassDialogTitle,
  GlassDialogTrigger,
]
const pane = (): HTMLDialogElement => must(document.querySelector<HTMLDialogElement>('dialog[data-glass-dialog]'))
/** Presses something, and lets what follows from it reach the page. */
const press = async (selector: string): Promise<void> => {
  must(document.querySelector<HTMLElement>(selector)).click()
  await frames(2)
}

const rename = (inputs = ''): string => `<ng-container lgGlassDialog ${inputs}>
    <button lgGlassButton lgGlassDialogTrigger id="t">Rename</button>
    <dialog lgGlassDialogContent>
      <h2 lgGlassDialogTitle>Rename Board</h2>
      <div lgGlassDialogFooter>
        <button lgGlassDialogClose value="cancel">Cancel</button>
        <button lgGlassDialogClose variant="solid" value="save">Save</button>
      </div>
    </dialog>
  </ng-container>`

const heard = (): ReturnType<typeof vi.fn<(change: GlassDialogChange) => void>> =>
  vi.fn<(change: GlassDialogChange) => void>()

describe('GlassDialog', () => {
  it('is closed to start with, opens from its trigger over the page, and is named by its title', async () => {
    await render(rename(), imports)
    expect(pane().open).toBe(false)
    expect(document.querySelector('#t')?.getAttribute('aria-controls')).toBe(pane().id)
    await press('#t')
    expect(pane().matches(':modal')).toBe(true)
    expect(document.querySelector('#t')?.getAttribute('aria-expanded')).toBe('true')
    expect(pane().getAttribute('aria-labelledby')).toBe(pane().querySelector('[data-glass-dialog-title]')?.id)
  })

  it('is named by its trigger under an id of its own too', async () => {
    const id = signal<string | undefined>('mine')
    const fixture = await render(
      `<ng-container lgGlassDialog>
        <button lgGlassDialogTrigger id="t">Rename</button><dialog lgGlassDialogContent [id]="id()">Board</dialog>
      </ng-container>`,
      imports,
      { id },
    )
    const ids = (): (string | null | undefined)[] => [
      pane().id,
      document.querySelector('#t')?.getAttribute('aria-controls'),
    ]
    expect(ids()).toEqual(['mine', 'mine'])
    id.set(undefined)
    await fixture.whenStable()
    expect(pane().id).toMatch(/^glass-dialog-/u)
    expect(ids()[1]).toBe(pane().id)
  })

  it('starts open with defaultOpen, and closes on a close part, telling its value', async () => {
    const said = heard()
    await render(rename('defaultOpen (openChangeDetails)="said($event)"'), imports, { said })
    expect(pane().open).toBe(true)
    await press('[value=save]')
    expect(said.mock.calls).toEqual([[{ open: false, reason: 'close', returnValue: 'save' }]])
    expect(pane().open).toBe(false)
  })

  it('closes on Escape, and sends focus back to its trigger', async () => {
    const said = heard()
    await render(rename('(openChangeDetails)="said($event)"'), imports, { said })
    document.querySelector<HTMLElement>('#t')?.focus()
    await press('#t')
    pane().dispatchEvent(new Event('cancel', { cancelable: true }))
    await frames(2)
    expect(said.mock.calls.map(([{ open, reason }]) => [open, reason])).toEqual([
      [true, 'trigger'],
      [false, 'escape'],
    ])
    expect(pane().open).toBe(false)
    expect(document.activeElement?.id).toBe('t')
  })

  it('controlled: a request to close changes nothing until open does', async () => {
    const asked = vi.fn<(open: boolean) => void>()
    const open = signal(true)
    const fixture = await render(rename('[open]="open()" (openChange)="asked($event)"'), imports, { open, asked })
    await press('[value=cancel]')
    expect(asked.mock.calls).toEqual([[false]])
    expect(pane().open).toBe(true)
    open.set(false)
    await fixture.whenStable()
    expect(pane().open).toBe(false)
  })

  it('controlled: follows its owner, who keeps it with [(open)]', async () => {
    const open = signal(false)
    await render(rename('[(open)]="open"'), imports, { open })
    await press('#t')
    expect([open(), pane().open]).toEqual([true, true])
    await press('[value=cancel]')
    expect([open(), pane().open]).toEqual([false, false])
  })

  it('is an alertdialog with alert, with the focus on its first answer', async () => {
    await render(rename('alert defaultOpen'), imports)
    expect(pane().getAttribute('role')).toBe('alertdialog')
    expect(document.activeElement?.getAttribute('value')).toBe('cancel')
  })

  it('focuses the first field and selects its text', async () => {
    await render(
      `<ng-container lgGlassDialog defaultOpen>
        <dialog lgGlassDialogContent>
          <input id="first" value="Roadmap" />
          <button lgGlassDialogClose>Done</button>
        </dialog>
      </ng-container>`,
      imports,
    )
    const field = must(document.querySelector<HTMLInputElement>('#first'))
    expect(document.activeElement).toBe(field)
    expect([field.selectionStart, field.selectionEnd]).toEqual([0, 7])
  })

  it('beside the page it is open in the body, and a press on its own trigger is no press outside', async () => {
    const said = heard()
    const there = signal(true)
    const fixture = await render(
      `@if (there()) {
        <ng-container lgGlassDialog [modal]="false" (openChangeDetails)="said($event)">
          <button lgGlassDialogTrigger type="button" id="own">Rename</button>
          <dialog lgGlassDialogContent><h2 lgGlassDialogTitle>Rename Board</h2></dialog>
        </ng-container>
      }`,
      imports,
      { said, there },
    )
    expect(document.querySelector<HTMLElement>('#own')?.dataset['glass']).toBeUndefined()
    await press('#own')
    expect(pane().open).toBe(true)
    expect(pane().parentElement).toBe(document.body)
    // A press on the trigger, as the browser sends it: pointerdown, then the click a frame later.
    document.querySelector('#own')?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    await frames()
    await press('#own')
    expect(said.mock.calls.map(([{ open, reason }]) => [open, reason])).toEqual([
      [true, 'trigger'],
      [false, 'trigger'],
    ])
    await press('#own')
    expect(pane().open).toBe(true)
    // Taken away while it is open: nothing of it stays, in the body or where it stood.
    there.set(false)
    await fixture.whenStable()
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
    await render(
      `<ng-container lgGlassDialog defaultOpen>
        <dialog lgGlassDialogContent><button lgGlassDialogClose id="c" [action]="action">Save</button></dialog>
      </ng-container>`,
      imports,
      { action },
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
    await render(
      `<ng-container lgGlassDialog defaultOpen>
        <dialog lgGlassDialogContent>
          <button lgGlassDialogClose id="c" (click)="$event.preventDefault()">Save</button>
        </dialog>
      </ng-container>`,
      imports,
    )
    await press('#c')
    expect(pane().open).toBe(true)
  })

  it('takes its glass and its marks off the page as it is destroyed open', async () => {
    const fixture = await render(rename('defaultOpen'), imports)
    const was = pane()
    expect(was.dataset['glassTier']).toBe('css')
    fixture.destroy()
    expect(was.dataset['glassTier']).toBeUndefined()
    expect(getComputedStyle(document.documentElement).overflow).not.toBe('hidden')
  })
})
