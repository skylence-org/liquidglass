import { StrictMode, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { createRoot, type Root } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeAll, describe, expect, it } from 'vite-plus/test'

import { GlassButton } from './button.tsx'
import {
  GlassDialog,
  GlassDialogClose,
  GlassDialogDescription,
  GlassDialogFooter,
  GlassDialogTitle,
  GlassDialogTrigger,
} from './dialog.tsx'
import { GlassDialogContent } from './dialog-content.tsx'
import { frames } from './test-helpers.ts'

// The material and the dialog's look, as a page that imports glass.css has them.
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
  root = createRoot(host)
  flushSync(() => {
    root?.render(node)
  })
  await frames()
}

afterEach(() => {
  root?.unmount()
  host?.remove()
  root = null
  host = null
})

const pane = (): HTMLDialogElement => {
  const found = document.querySelector<HTMLDialogElement>('dialog[data-glass-dialog]')
  if (found === null) throw new Error('no dialog')
  return found
}
const press = (selector: string): void => {
  document.querySelector<HTMLElement>(selector)?.click()
}

function Rename(props: {
  open?: boolean
  defaultOpen?: boolean
  onOpenChange?: (open: boolean, details: { reason: string; returnValue: string }) => void
  alert?: boolean
  dim?: number
  className?: string
}): ReactNode {
  return (
    <GlassDialog
      {...(props.open === undefined ? {} : { open: props.open })}
      {...(props.defaultOpen === undefined ? {} : { defaultOpen: props.defaultOpen })}
      {...(props.onOpenChange === undefined ? {} : { onOpenChange: props.onOpenChange })}
      {...(props.alert === undefined ? {} : { alert: props.alert })}
    >
      <GlassDialogTrigger id="t">Rename</GlassDialogTrigger>
      <GlassDialogContent
        {...(props.dim === undefined ? {} : { dim: props.dim })}
        {...(props.className === undefined ? {} : { className: props.className })}
      >
        <GlassDialogTitle>Rename Board</GlassDialogTitle>
        <GlassDialogDescription>Everyone on the team will see the new name.</GlassDialogDescription>
        <GlassDialogFooter>
          <GlassDialogClose value="cancel">Cancel</GlassDialogClose>
          <GlassDialogClose variant="solid" value="save">
            Save
          </GlassDialogClose>
        </GlassDialogFooter>
      </GlassDialogContent>
    </GlassDialog>
  )
}

/** A dialog whose content has an id of its own, or none. */
const Named = ({ id }: { id?: string }): ReactNode => (
  <GlassDialog>
    <GlassDialogTrigger id="t">Rename</GlassDialogTrigger>
    <GlassDialogContent id={id}>Board</GlassDialogContent>
  </GlassDialog>
)
const controls = (): string | null | undefined => document.querySelector('#t')?.getAttribute('aria-controls')

describe('GlassDialog (React), uncontrolled', () => {
  it('is named by its trigger under an id of its own too, and under the one it is given without', async () => {
    await render(<Named id="mine" />)
    expect([pane().id, controls()]).toEqual(['mine', 'mine'])
    flushSync(() => {
      root?.render(<Named />)
    })
    expect(pane().id).not.toBe('')
    expect(controls()).toBe(pane().id)
  })

  it('is closed to start with, opens from its trigger, and is named by its title', async () => {
    await render(<Rename />)
    expect(pane().open).toBe(false)
    expect(document.querySelector('#t')?.getAttribute('aria-expanded')).toBe('false')
    press('#t')
    await frames()
    expect(pane().open).toBe(true)
    expect(pane().matches(':modal')).toBe(true)
    expect(document.querySelector('#t')?.getAttribute('aria-expanded')).toBe('true')
    const title = pane().querySelector('[data-glass-dialog-title]')
    expect(pane().getAttribute('aria-labelledby')).toBe(title?.id)
  })

  it('starts open with defaultOpen, and closes on a close part, telling its value', async () => {
    const seen: unknown[] = []
    await render(
      <Rename
        defaultOpen
        onOpenChange={(open, details) => {
          seen.push([open, details])
        }}
      />,
    )
    expect(pane().open).toBe(true)
    press('[value=save]')
    await frames()
    expect(seen).toEqual([[false, { reason: 'close', returnValue: 'save' }]])
    expect(pane().open).toBe(false)
    expect(pane().dataset['state']).toBe('closed')
  })

  it('closes on Escape, and sends focus back to its trigger', async () => {
    const seen: unknown[] = []
    await render(
      <Rename
        onOpenChange={(open, details) => {
          seen.push([open, details.reason])
        }}
      />,
    )
    document.querySelector<HTMLElement>('#t')?.focus()
    press('#t')
    await frames()
    pane().dispatchEvent(new Event('cancel', { cancelable: true }))
    await frames()
    expect(seen).toEqual([
      [true, 'trigger'],
      [false, 'escape'],
    ])
    expect(pane().open).toBe(false)
    expect(document.activeElement?.id).toBe('t')
  })
})

describe('GlassDialog (React), controlled', () => {
  it('stays as its owner says: a request to close changes nothing until open does', async () => {
    const seen: boolean[] = []
    function Owner(): ReactNode {
      const [open, setOpen] = useState(true)
      return (
        <>
          <button
            id="owner"
            type="button"
            onClick={() => {
              setOpen(false)
            }}
          />
          <Rename
            open={open}
            onOpenChange={(next) => {
              seen.push(next)
            }}
          />
        </>
      )
    }
    await render(<Owner />)
    expect(pane().open).toBe(true)
    press('[value=cancel]')
    await frames()
    expect(seen).toEqual([false])
    expect(pane().open).toBe(true)
    press('#owner')
    await frames()
    expect(pane().open).toBe(false)
  })
})

describe('GlassDialog (React), the review of Liquid Glass UI', () => {
  it('lets a className width win over the default, which theirs lost', async () => {
    await render(<Rename defaultOpen className="w-96" />)
    const style = document.createElement('style')
    style.textContent = '.w-96{width:24rem}'
    document.head.append(style)
    await frames()
    await Promise.all(document.getAnimations().map((a) => a.finished.catch(() => null)))
    expect(pane().getBoundingClientRect().width).toBeCloseTo(384, 0)
    style.remove()
  })

  it('takes the dim as a number, 0 to 1', async () => {
    await render(<Rename defaultOpen dim={0.5} />)
    expect(pane().style.getPropertyValue('--glass-dialog-dim')).toBe('50%')
  })
})

describe('GlassDialog (React), alert', () => {
  it('is an alertdialog that a press outside does not close, focus on its first answer', async () => {
    await render(<Rename alert defaultOpen />)
    expect(pane().getAttribute('role')).toBe('alertdialog')
    expect(document.activeElement?.getAttribute('value')).toBe('cancel')
  })
})

describe('GlassDialog (React), on the server', () => {
  it('renders the closed pane with its parts, and no state of the browser', () => {
    const html = renderToString(<Rename />)
    expect(html).toContain('<dialog')
    expect(html).toContain('data-glass-dialog=""')
    expect(html).toContain('data-glass-dialog-title=""')
    expect(html).not.toContain(' open')
  })
})

describe('GlassDialog (React), beside the page', () => {
  it('takes a press on its own trigger (asChild) as the trigger, not as a press outside', async () => {
    const seen: unknown[] = []
    await render(
      <GlassDialog
        modal={false}
        onOpenChange={(open, details) => {
          seen.push([open, details.reason])
        }}
      >
        <GlassDialogTrigger asChild>
          <button id="own" type="button">
            Rename
          </button>
        </GlassDialogTrigger>
        <GlassDialogContent>
          <GlassDialogTitle>Rename Board</GlassDialogTitle>
        </GlassDialogContent>
      </GlassDialog>,
    )
    const own = document.querySelector<HTMLElement>('#own')
    press('#own')
    await frames()
    expect(pane().open).toBe(true)
    // A press on the trigger, as the browser sends it: pointerdown, then the click a frame later.
    own?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    await frames()
    own?.click()
    await frames()
    expect(seen).toEqual([
      [true, 'trigger'],
      [false, 'trigger'],
    ])
    expect(pane().open).toBe(false)
  })
})

function Fields(props: {
  alert?: boolean
  second?: boolean
  none?: boolean
  bare?: boolean
  before?: 'button' | 'untabbable'
}): ReactNode {
  return (
    <GlassDialog defaultOpen {...(props.alert === true ? { alert: true } : {})}>
      <GlassDialogContent>
        <GlassDialogTitle>Rename Board</GlassDialogTitle>
        {props.before === 'button' ? (
          <button id="paste" type="button">
            Paste
          </button>
        ) : null}
        {props.before === 'untabbable' ? <input id="skipped" tabIndex={-1} defaultValue="Skip" /> : null}
        {props.none === true ? null : <input id="first" defaultValue="Roadmap" />}
        {props.second === true ? (
          // (React does not write `autofocus` for autoFocus, so a page that wants the second field says so itself.)
          <input
            id="second"
            defaultValue="Plan"
            ref={(node) => {
              node?.setAttribute('autofocus', '')
            }}
          />
        ) : null}
        {props.bare === true ? null : (
          <GlassDialogFooter>
            <GlassDialogClose value="cancel">Cancel</GlassDialogClose>
          </GlassDialogFooter>
        )}
      </GlassDialogContent>
    </GlassDialog>
  )
}

/** A dialog whose footer holds one glass button, and the same button in a row of its own on the page. */
function Footed({ scene }: { scene: HTMLCanvasElement }): ReactNode {
  return (
    <>
      <GlassButton id="alone" backdrop={scene}>
        Done
      </GlassButton>
      <GlassDialog>
        <GlassDialogTrigger id="t">Open</GlassDialogTrigger>
        <GlassDialogContent backdrop={scene}>
          <GlassDialogTitle>Board saved</GlassDialogTitle>
          <GlassDialogFooter>
            <GlassButton id="done" backdrop={scene}>
              Done
            </GlassButton>
          </GlassDialogFooter>
        </GlassDialogContent>
      </GlassDialog>
    </>
  )
}

const footed = (id: string): HTMLElement => {
  const found = document.querySelector<HTMLElement>(`#${id}`)
  if (found === null) throw new Error(`no ${id}`)
  return found
}
const canvasOf = (id: string): HTMLCanvasElement | null =>
  footed(id).querySelector<HTMLCanvasElement>('canvas[data-glass-canvas]')
/** The canvas's width less the button's as laid out: the room glass keeps round it, whatever its width. */
const room = (id: string): number => {
  const canvas = canvasOf(id)
  return canvas === null ? Number.NaN : Math.round(canvas.offsetWidth - footed(id).offsetWidth)
}
/** The brightest channel in the middle of what the button's canvas shows. */
const middle = (id: string): number => {
  const canvas = canvasOf(id)
  if (canvas === null) return 0
  const seen = canvas.getContext('2d')?.getImageData(canvas.width / 2, canvas.height / 2, 1, 1).data
  return Math.max(...(seen ?? [0]).slice(0, 3))
}
/** A yellow canvas as large as the window, for the glass to draw from. */
function yellow(): HTMLCanvasElement {
  const scene = document.createElement('canvas')
  scene.width = innerWidth
  scene.height = innerHeight
  scene.style.cssText = 'position:fixed;left:0;top:0'
  const ctx = scene.getContext('2d')
  if (ctx === null) throw new Error('no 2d context')
  ctx.fillStyle = '#f5d142'
  ctx.fillRect(0, 0, scene.width, scene.height)
  document.body.append(scene)
  return scene
}

describe('GlassDialog (React), a glass button in the footer (their #156)', () => {
  it('fills the row, and its canvas is as wide as it is and shows the backdrop, not black', async () => {
    const scene = yellow()
    try {
      await render(<Footed scene={scene} />)
      await expect.poll(() => footed('alone').dataset['glassTier']).toBe('webgl2')
      press('#t')
      await expect.poll(() => footed('done').dataset['glassTier']).toBe('webgl2')
      expect(footed('done').offsetWidth).toBe(footed('done').parentElement?.clientWidth)
      await expect.poll(() => room('done')).toBe(room('alone'))
      await expect.poll(() => middle('done')).toBeGreaterThan(150)
    } finally {
      scene.remove()
    }
  })
})

describe('GlassDialog (React), focus on open', () => {
  it('focuses the first field and selects its text, as the original does', async () => {
    await render(<Fields />)
    const field = document.querySelector<HTMLInputElement>('#first')
    expect(document.activeElement).toBe(field)
    expect([field?.selectionStart, field?.selectionEnd]).toEqual([0, 7])
  })

  it('lets an autoFocus field win over the first one', async () => {
    await render(<Fields second />)
    expect(document.activeElement?.id).toBe('second')
  })

  it('starts on what Tab reaches first, as the original does: a button before the field wins', async () => {
    await render(<Fields before="button" />)
    expect(document.activeElement?.id).toBe('paste')
  })

  it('passes over a field that Tab does not reach', async () => {
    await render(<Fields before="untabbable" />)
    expect(document.activeElement?.id).toBe('first')
  })

  it('starts on its first answer when it holds no field, as the original does', async () => {
    await render(<Fields none />)
    expect(document.activeElement?.getAttribute('value')).toBe('cancel')
  })

  it('keeps focus on the dialog itself when nothing in it takes focus', async () => {
    await render(<Fields none bare />)
    expect(document.activeElement).toBe(pane())
  })

  it('focuses and selects the field under StrictMode, which opens it twice', async () => {
    await render(
      <StrictMode>
        <Fields />
      </StrictMode>,
    )
    const field = document.querySelector<HTMLInputElement>('#first')
    expect(document.activeElement).toBe(field)
    expect([field?.selectionStart, field?.selectionEnd]).toEqual([0, 7])
  })

  it('keeps an alert on its first answer even when it holds a field', async () => {
    await render(<Fields alert />)
    expect(document.activeElement?.getAttribute('value')).toBe('cancel')
  })
})
