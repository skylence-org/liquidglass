import { createSignal, type JSX } from 'solid-js'
import { afterEach, beforeAll, describe, expect, it } from 'vite-plus/test'

import {
  GlassDialog,
  GlassDialogClose,
  GlassDialogContent,
  GlassDialogFooter,
  GlassDialogTitle,
  GlassDialogTrigger,
  type GlassDialogChange,
  type GlassDialogProps,
} from '../src/index.ts'
import { cleanup, frames, loadGlassCss, mount, must, unmount } from './helpers.ts'

beforeAll(async () => {
  await loadGlassCss()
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

const Rename = (props: GlassDialogProps): JSX.Element => (
  <GlassDialog {...props}>
    <GlassDialogTrigger id="t">Rename</GlassDialogTrigger>
    <GlassDialogContent>
      <GlassDialogTitle>Rename Board</GlassDialogTitle>
      <GlassDialogFooter>
        <GlassDialogClose value="cancel">Cancel</GlassDialogClose>
        <GlassDialogClose variant="solid" value="save">
          Save
        </GlassDialogClose>
      </GlassDialogFooter>
    </GlassDialogContent>
  </GlassDialog>
)

/** What onOpenChange was told. */
const listen = (): {
  seen: [boolean, GlassDialogChange][]
  onOpenChange: (open: boolean, details: GlassDialogChange) => void
} => {
  const seen: [boolean, GlassDialogChange][] = []
  return {
    seen,
    onOpenChange: (open, details) => {
      seen.push([open, details])
    },
  }
}

describe('GlassDialog', () => {
  it('is named by its trigger under an id of its own too', async () => {
    const [id, setId] = createSignal('mine')
    await mount(() => (
      <GlassDialog>
        <GlassDialogTrigger id="t">Rename</GlassDialogTrigger>
        <GlassDialogContent id={id()}>Board</GlassDialogContent>
      </GlassDialog>
    ))
    expect([pane().id, controls()]).toEqual(['mine', 'mine'])
    setId('other')
    expect([pane().id, controls()]).toEqual(['other', 'other'])
  })

  it('is closed to start with, opens from its trigger over the page, and is named by its title', async () => {
    await mount(() => <Rename />)
    expect(pane().open).toBe(false)
    expect(document.querySelector('#t')?.getAttribute('aria-controls')).toBe(pane().id)
    await press('#t')
    expect(pane().matches(':modal')).toBe(true)
    expect(document.querySelector('#t')?.getAttribute('aria-expanded')).toBe('true')
    expect(pane().getAttribute('aria-labelledby')).toBe(pane().querySelector('[data-glass-dialog-title]')?.id)
  })

  it('starts open with defaultOpen, and closes on a close part, telling its value', async () => {
    const { seen, onOpenChange } = listen()
    await mount(() => <Rename defaultOpen onOpenChange={onOpenChange} />)
    expect(pane().open).toBe(true)
    await press('[value=save]')
    expect(seen).toEqual([[false, { reason: 'close', returnValue: 'save' }]])
    expect(pane().open).toBe(false)
  })

  it('closes on Escape, and sends focus back to its trigger', async () => {
    const { seen, onOpenChange } = listen()
    await mount(() => <Rename onOpenChange={onOpenChange} />)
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
    const [open, setOpen] = createSignal(true)
    await mount(() => <Rename open={open()} onOpenChange={onOpenChange} />)
    await press('[value=cancel]')
    expect(seen.map(([next]) => next)).toEqual([false])
    expect(pane().open).toBe(true)
    setOpen(false)
    expect(pane().open).toBe(false)
  })

  it('controlled: follows its owner', async () => {
    const [open, setOpen] = createSignal(false)
    await mount(() => <Rename open={open()} onOpenChange={(next) => void setOpen(next)} />)
    await press('#t')
    expect([open(), pane().open]).toEqual([true, true])
    await press('[value=cancel]')
    expect([open(), pane().open]).toEqual([false, false])
  })

  it('is an alertdialog with alert, with the focus on its first answer', async () => {
    await mount(() => <Rename alert defaultOpen />)
    expect(pane().getAttribute('role')).toBe('alertdialog')
    expect(document.activeElement?.getAttribute('value')).toBe('cancel')
  })

  it('focuses the first field and selects its text', async () => {
    await mount(() => (
      <GlassDialog defaultOpen>
        <GlassDialogContent>
          <input id="first" value="Roadmap" />
          <GlassDialogClose>Done</GlassDialogClose>
        </GlassDialogContent>
      </GlassDialog>
    ))
    const field = must(document.querySelector<HTMLInputElement>('#first'))
    expect(document.activeElement).toBe(field)
    expect([field.selectionStart, field.selectionEnd]).toEqual([0, 7])
  })

  it('beside the page it stands in the body, and a press on its own trigger (as) is no press outside', async () => {
    const { seen, onOpenChange } = listen()
    const host = await mount(() => (
      <GlassDialog modal={false} onOpenChange={onOpenChange}>
        <GlassDialogTrigger as="button" type="button" id="own">
          Rename
        </GlassDialogTrigger>
        <GlassDialogContent>
          <GlassDialogTitle>Rename Board</GlassDialogTitle>
        </GlassDialogContent>
      </GlassDialog>
    ))
    expect(document.querySelector<HTMLElement>('#own')?.dataset['glass']).toBeUndefined()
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
    await mount(() => (
      <GlassDialog defaultOpen>
        <GlassDialogContent>
          <GlassDialogClose id="c" action={action}>
            Save
          </GlassDialogClose>
        </GlassDialogContent>
      </GlassDialog>
    ))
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
    await mount(() => (
      <GlassDialog defaultOpen>
        <GlassDialogContent>
          <GlassDialogClose
            id="c"
            onClick={(event) => {
              event.preventDefault()
            }}
          >
            Save
          </GlassDialogClose>
        </GlassDialogContent>
      </GlassDialog>
    ))
    await press('#c')
    expect(pane().open).toBe(true)
  })

  it('says which part has no dialog around it', async () => {
    await expect(mount(() => <GlassDialogClose>Done</GlassDialogClose>)).rejects.toThrow(
      'A GlassDialog part must be inside a GlassDialog.',
    )
  })

  it('takes its glass and its marks off the page as it unmounts open', async () => {
    await mount(() => <Rename defaultOpen />)
    const was = pane()
    expect(was.dataset['glassTier']).toBe('css')
    unmount()
    expect(was.dataset['glassTier']).toBeUndefined()
    expect(getComputedStyle(document.documentElement).overflow).not.toBe('hidden')
  })
})
