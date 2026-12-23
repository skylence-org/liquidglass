import { createSignal, type JSX } from 'solid-js'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vite-plus/test'
import { userEvent } from 'vite-plus/test/browser'

import {
  GlassPopover,
  GlassPopoverClose,
  GlassPopoverContent,
  GlassPopoverTitle,
  GlassPopoverTrigger,
  type GlassPopoverChange,
  type GlassPopoverContentProps,
  type GlassPopoverProps,
} from '../src/index.ts'
import { cleanup, frames, loadGlassCss, mount, must, unmount } from './helpers.ts'

beforeAll(async () => {
  await loadGlassCss()
})
afterEach(cleanup)

const get = (selector: string): HTMLElement => must(document.querySelector<HTMLElement>(selector))
const trigger = (): HTMLElement => get('[aria-haspopup="dialog"]')
const content = (): HTMLElement => get('[data-glass-popup]')
const shown = (): boolean => content().matches(':popover-open')
const press = async (element: HTMLElement): Promise<void> => {
  element.click()
  await frames(2)
}
const escape = async (): Promise<void> => {
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
  await frames(2)
}
type Told = (open: boolean, details: GlassPopoverChange) => void

const Remind = (
  props: Omit<GlassPopoverProps, 'children'> & { pane?: GlassPopoverContentProps; onHour?: (event: Event) => void },
): JSX.Element => (
  <GlassPopover {...props}>
    <GlassPopoverTrigger tier="css">Remind me</GlassPopoverTrigger>
    <GlassPopoverContent tier="css" {...props.pane}>
      <GlassPopoverTitle>Remind me</GlassPopoverTitle>
      <GlassPopoverClose id="hour" onClick={(event) => props.onHour?.(event)}>
        In an hour
      </GlassPopoverClose>
      <GlassPopoverClose id="last">Tomorrow</GlassPopoverClose>
    </GlassPopoverContent>
  </GlassPopover>
)
/** The popover between two controls of the page, to move focus and presses to. */
const Between = (props: { pane?: GlassPopoverContentProps }): JSX.Element => (
  <>
    <Remind {...props} />
    <button type="button" id="after" style="position:fixed;bottom:20px;left:20px">
      after
    </button>
    <p id="blank" style="position:fixed;bottom:80px;left:20px;margin:0;padding:20px">
      nothing here
    </p>
  </>
)

describe('GlassPopover', () => {
  it('is rendered shut, opens on a press of the trigger and shuts on Escape', async () => {
    await mount(() => <Remind />)
    expect(shown()).toBe(false)
    expect(trigger().getAttribute('aria-expanded')).toBe('false')
    await press(trigger())
    expect(shown()).toBe(true)
    expect(trigger().getAttribute('aria-expanded')).toBe('true')
    expect(trigger().getAttribute('aria-controls')).toBe(content().id)
    expect(content().getAttribute('aria-labelledby')).toBe(get('h2').id)
    await escape()
    expect(shown()).toBe(false)
    expect(trigger().getAttribute('aria-expanded')).toBe('false')
  })

  it('starts open with defaultOpen, and a second press of the trigger is one change', async () => {
    const told = vi.fn<Told>()
    await mount(() => <Remind defaultOpen onOpenChange={told} />)
    expect(shown()).toBe(true)
    await press(trigger())
    expect(shown()).toBe(false)
    expect(told.mock.calls).toEqual([[false, { reason: 'trigger' }]])
  })

  it('a close part runs its click, then closes', async () => {
    const order: string[] = []
    await mount(() => (
      <Remind
        defaultOpen
        onOpenChange={(open, { reason }) => void order.push(`${String(open)} ${reason}`)}
        onHour={() => void order.push('hour')}
      />
    ))
    await press(get('#hour'))
    expect(shown()).toBe(false)
    expect(order).toEqual(['hour', 'false close'])
  })

  it('a close part whose click is prevented keeps it open', async () => {
    await mount(() => (
      <Remind
        defaultOpen
        onHour={(event) => {
          event.preventDefault()
        }}
      />
    ))
    await press(get('#hour'))
    expect(shown()).toBe(true)
  })

  it('only asks when its owner keeps open: the owner opens and closes it', async () => {
    const [open, setOpen] = createSignal(false)
    const told = vi.fn<Told>()
    await mount(() => <Remind open={open()} onOpenChange={told} />)
    await press(trigger())
    expect(told).toHaveBeenLastCalledWith(true, { reason: 'trigger' })
    expect(shown()).toBe(false)
    setOpen(true)
    expect(shown()).toBe(true)
    await escape()
    expect(told).toHaveBeenLastCalledWith(false, { reason: 'escape' })
    expect(shown()).toBe(true)
    setOpen(false)
    expect(shown()).toBe(false)
  })

  it('controlled: follows its owner', async () => {
    const [open, setOpen] = createSignal(false)
    await mount(() => <Remind open={open()} onOpenChange={(next) => void setOpen(next)} />)
    await press(trigger())
    expect([open(), shown()]).toEqual([true, true])
    await escape()
    expect([open(), shown()]).toEqual([false, false])
  })

  it('keeps focus on the control that had it, and stays open, when its look changes', async () => {
    const [tint, setTint] = createSignal(0.5)
    await mount(() => <Remind pane={{ tint: tint(), style: 'margin:3px' }} />)
    await press(trigger())
    get('#last').focus()
    setTint(0.7)
    expect(shown()).toBe(true)
    expect(document.activeElement).toBe(get('#last'))
    await escape()
    setTint(0.6)
    expect([content().style.margin, content().style.position]).toEqual(['3px', ''])
  })

  it('puts the trigger on an element of yours with as: a press on it is the trigger, not outside', async () => {
    const told = vi.fn<Told>()
    await mount(() => (
      <GlassPopover onOpenChange={told}>
        <GlassPopoverTrigger as="button" type="button" id="mine">
          mine
        </GlassPopoverTrigger>
        <GlassPopoverContent tier="css">
          <GlassPopoverTitle>Title</GlassPopoverTitle>
        </GlassPopoverContent>
      </GlassPopover>
    ))
    await press(get('#mine'))
    expect(shown()).toBe(true)
    expect(get('#mine').getAttribute('aria-expanded')).toBe('true')
    await press(get('#mine'))
    expect(shown()).toBe(false)
    expect(told.mock.calls.map(([open]) => open)).toEqual([true, false])
  })

  it('takes its marks off as it is unmounted open', async () => {
    await mount(() => <Remind defaultOpen />)
    const was = content()
    expect(was.dataset['state']).toBe('open')
    unmount()
    expect(was.dataset['state']).toBeUndefined()
    expect(document.querySelector('[data-glass-popup]')).toBeNull()
  })

  it('says so when a part is outside a GlassPopover', async () => {
    await expect(mount(() => <GlassPopoverContent />)).rejects.toThrow('inside a GlassPopover')
  })
})

describe('GlassPopover and the rest of the page', () => {
  it('closes when focus goes on, on a press outside, and when Tab leaves its last control', async () => {
    await mount(() => <Between />)
    await press(trigger())
    get('#after').focus()
    await frames(2)
    expect(shown()).toBe(false)
    await press(trigger())
    await userEvent.click(get('#blank'))
    await frames(2)
    expect(shown()).toBe(false)
    await press(trigger())
    get('#last').focus()
    await userEvent.keyboard('{Tab}')
    await frames(2)
    expect(document.activeElement).toBe(get('#after'))
    expect(shown()).toBe(false)
  })

  it('stays open through all three with closeOnOutsidePress false, and still closes on Escape', async () => {
    await mount(() => <Between pane={{ closeOnOutsidePress: false }} />)
    await press(trigger())
    await userEvent.click(get('#blank'))
    await userEvent.click(get('#after'))
    get('#last').focus()
    await userEvent.keyboard('{Tab}')
    await frames(2)
    expect(shown()).toBe(true)
    await escape()
    expect(shown()).toBe(false)
  })
})
