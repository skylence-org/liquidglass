import { createSignal, For, type JSX } from 'solid-js'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vite-plus/test'

import {
  GlassAccordion,
  GlassAccordionClose,
  GlassAccordionContent,
  GlassAccordionItem,
  GlassAccordionList,
  GlassAccordionNext,
  GlassAccordionPrevious,
  GlassAccordionTrigger,
  type GlassAccordionProps,
} from '../src/index.ts'
import { cleanup, frames, loadGlassCss, mount, must, onClock, unmount } from './helpers.ts'

beforeAll(async () => {
  await loadGlassCss()
})
afterEach(cleanup)

const WORDS = ['One', 'Two', 'Three']

const trigger = (name: string): HTMLButtonElement =>
  must(
    [...document.querySelectorAll<HTMLButtonElement>('[data-glass-accordion-trigger]')].find(
      (el) => el.textContent === name,
    ),
  )
const item = (name: string): HTMLElement => must(trigger(name).closest<HTMLElement>('[data-glass-accordion-item]'))
const panelOf = (name: string): HTMLElement =>
  must(item(name).querySelector<HTMLElement>('[data-glass-accordion-panel]'))
const opened = (): string[] =>
  [...document.querySelectorAll('[data-glass-accordion-trigger][aria-expanded="true"]')].map((el) => el.textContent)
const control = (label: string): HTMLButtonElement =>
  must(document.querySelector<HTMLButtonElement>(`[data-glass-accordion-control] [aria-label="${label}"]`))
const key = (to: HTMLElement, name: string): void => {
  to.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }))
}
/** Presses something, and lets what follows from it reach the page. */
const press = async (el: HTMLElement): Promise<void> => {
  el.click()
  await frames(2)
}

const Items = (props: { disabled?: string; plain?: boolean }): JSX.Element => (
  <For each={WORDS}>
    {(word) => (
      <GlassAccordionItem
        disabled={word === props.disabled}
        value={props.plain === true ? undefined : word.toLowerCase()}
      >
        <GlassAccordionTrigger>{word}</GlassAccordionTrigger>
        <GlassAccordionContent>
          <p>{word} content, wider than its label, on a few lines of its own.</p>
        </GlassAccordionContent>
      </GlassAccordionItem>
    )}
  </For>
)
const Pills = (props: GlassAccordionProps & { off?: string; plain?: boolean }): JSX.Element => (
  <div style={{ width: '600px' }}>
    <GlassAccordion {...props}>
      <GlassAccordionPrevious />
      <GlassAccordionNext />
      <GlassAccordionList>
        <Items {...(props.off === undefined ? {} : { disabled: props.off })} plain={props.plain === true} />
      </GlassAccordionList>
      <GlassAccordionClose />
    </GlassAccordion>
  </div>
)

describe('GlassAccordion', () => {
  it('opens one at a time, and a press on the open one closes it', async () => {
    await mount(() => <Pills />)
    await press(trigger('One'))
    expect(opened()).toEqual(['One'])
    await press(trigger('Two'))
    expect(opened()).toEqual(['Two'])
    expect(item('Two').dataset['open']).toBe('')
    expect(item('One').dataset['closed']).toBe('')
    await press(trigger('Two'))
    expect(opened()).toEqual([])
  })

  it('keeps one open with collapsible false, and opens several with multiple', async () => {
    await mount(() => <Pills collapsible={false} defaultValue={['one']} />)
    await press(trigger('One'))
    expect(opened()).toEqual(['One'])
    cleanup()
    await mount(() => <Pills multiple />)
    await press(trigger('One'))
    await press(trigger('Three'))
    expect(opened()).toEqual(['One', 'Three'])
  })

  it('begins with defaultValue open and nothing moving', async () => {
    await mount(() => (
      <GlassAccordion variant="tiles" defaultValue={['two']}>
        <Items />
      </GlassAccordion>
    ))
    expect(opened()).toEqual(['Two'])
    expect(item('Two').style.cssText).toBe('')
    expect(panelOf('Two').style.height).toBe('')
  })

  it('controlled: asks, and opens only once its owner has answered', async () => {
    const [value, setValue] = createSignal<string[]>([])
    const asked: string[][] = []
    await mount(() => <Pills value={value()} onValueChange={(next) => void asked.push(next)} />)
    await press(trigger('Two'))
    expect(asked).toEqual([['two']])
    expect(opened()).toEqual([])
    setValue(['three'])
    expect(opened()).toEqual(['Three'])
  })

  it('controlled: follows its owner', async () => {
    const [value, setValue] = createSignal(['one'])
    await mount(() => <Pills value={value()} onValueChange={(next) => void setValue(next)} />)
    await press(trigger('Two'))
    expect(value()).toEqual(['two'])
    expect(opened()).toEqual(['Two'])
  })

  it('does not open a disabled item, and the arrow keys skip it and wrap', async () => {
    await mount(() => <Pills off="Two" />)
    expect(trigger('Two').disabled).toBe(true)
    await press(trigger('Two'))
    expect(opened()).toEqual([])
    trigger('One').focus()
    key(trigger('One'), 'ArrowDown')
    expect(document.activeElement).toBe(trigger('Three'))
    key(trigger('Three'), 'ArrowDown')
    expect(document.activeElement).toBe(trigger('One'))
    key(trigger('One'), 'End')
    expect(document.activeElement).toBe(trigger('Three'))
  })

  it('gives a card the focus as it opens, and Escape closes it and gives focus back to its pill', async () => {
    await mount(() => <Pills />)
    trigger('Two').focus()
    await press(trigger('Two'))
    expect(document.activeElement).toBe(panelOf('Two'))
    key(panelOf('Two'), 'Escape')
    await frames(2)
    expect(opened()).toEqual([])
    expect(document.activeElement).toBe(trigger('Two'))
  })

  it('steps from card to card, dims at the ends, and closes', async () => {
    await mount(() => <Pills off="Two" />)
    await press(trigger('One'))
    expect(control('Previous').getAttribute('aria-disabled')).toBe('true')
    expect(control('Next').getAttribute('aria-disabled')).toBeNull()
    await press(control('Previous'))
    expect(opened()).toEqual(['One'])
    await press(control('Next'))
    expect(opened()).toEqual(['Three'])
    expect(control('Next').getAttribute('aria-disabled')).toBe('true')
    await press(control('Close'))
    expect(opened()).toEqual([])
  })

  it('steps through items that were given no value', async () => {
    await mount(() => <Pills plain />)
    await press(trigger('One'))
    await press(control('Next'))
    expect(opened()).toEqual(['Two'])
  })

  it('runs your own click on a control, but not on a dimmed one, and makes its content once', async () => {
    const clicked = vi.fn<() => void>()
    const made = vi.fn<() => void>()
    const Icon = (): JSX.Element => {
      made()
      return <i>up</i>
    }
    await mount(() => (
      <GlassAccordion defaultValue={['three']}>
        <GlassAccordionList>
          <Items />
        </GlassAccordionList>
        <GlassAccordionNext
          onClick={() => {
            clicked()
          }}
        />
        <GlassAccordionPrevious
          onClick={() => {
            clicked()
          }}
        >
          <Icon />
        </GlassAccordionPrevious>
      </GlassAccordion>
    ))
    expect(control('Previous').textContent).toBe('up')
    expect(made).toHaveBeenCalledTimes(1)
    await press(control('Next'))
    expect(clicked).not.toHaveBeenCalled()
    await press(control('Previous'))
    expect(clicked).toHaveBeenCalledTimes(1)
    expect(opened()).toEqual(['Two'])
  })

  it('grows a pill into its card on the frame, writing its size until it rests', async () => {
    await mount(() => <Pills />)
    const pill = item('One')
    const closed = pill.getBoundingClientRect()
    const by = onClock()
    try {
      trigger('One').click()
      await by.until(() => pill.style.width.endsWith('px'), 3)
      expect(pill.getBoundingClientRect().width).toBeGreaterThan(closed.width)
      await by.until(() => pill.style.width === '')
      expect(pill.getBoundingClientRect().height).toBeGreaterThan(closed.height)
    } finally {
      by.stop()
    }
  })

  it('puts card glass on every item, and takes it off when it unmounts', async () => {
    await mount(() => <Pills />)
    const all = WORDS.map((word) => item(word))
    expect(all.map((el) => el.dataset['glassTier'])).toEqual(['css', 'css', 'css'])
    unmount()
    expect(all.map((el) => 'glass' in el.dataset)).toEqual([false, false, false])
  })
})
