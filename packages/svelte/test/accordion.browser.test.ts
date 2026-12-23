import { afterEach, beforeAll, describe, expect, it } from 'vite-plus/test'

import Accordion from './fixtures/Accordion.svelte'
import { cleanup, frames, must, onClock, render, styled } from './helpers.ts'
import { reactive } from './reactive.svelte.ts'

beforeAll(async () => {
  await styled()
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
const panel = (name: string): HTMLElement => must(item(name).querySelector<HTMLElement>('[data-glass-accordion-panel]'))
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
const show = async (props: Parameters<typeof render<Record<string, unknown>>>[1] = {}): Promise<HTMLElement> => {
  const page = render(Accordion, props)
  page.style.width = '600px'
  await frames()
  return page
}

describe('GlassAccordion', () => {
  it('opens one at a time, and a press on the open one closes it', async () => {
    await show()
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
    await show({ collapsible: false, defaultValue: ['one'] })
    await press(trigger('One'))
    expect(opened()).toEqual(['One'])
    await cleanup()
    await show({ multiple: true })
    await press(trigger('One'))
    await press(trigger('Three'))
    expect(opened()).toEqual(['One', 'Three'])
  })

  it('begins with defaultValue open and nothing moving', async () => {
    await show({ variant: 'tiles', defaultValue: ['two'] })
    expect(opened()).toEqual(['Two'])
    expect(item('Two').style.height).toBe('')
    expect(panel('Two').style.height).toBe('')
  })

  it('bound to a function that refuses, it asks and nothing opens', async () => {
    const asked: string[][] = []
    await show({
      get value() {
        return []
      },
      set value(next: string[]) {
        asked.push(next)
      },
    })
    await press(trigger('Two'))
    expect(asked).toEqual([['two']])
    expect(opened()).toEqual([])
  })

  it('bound, it writes its value and follows it, and says so once', async () => {
    const heard: string[][] = []
    const props = reactive({ value: ['one'], onValueChange: (next: string[]) => heard.push(next) })
    await show(props)
    await press(trigger('Two'))
    expect(props.value).toEqual(['two'])
    expect(heard).toEqual([['two']])
    props.value = ['three']
    await frames(2)
    expect(opened()).toEqual(['Three'])
  })

  it('does not open a disabled item, and the arrow keys skip it and wrap', async () => {
    await show({ off: 'Two' })
    expect(trigger('Two').disabled).toBe(true)
    await press(trigger('Two'))
    expect(opened()).toEqual([])
    trigger('One').focus()
    key(trigger('One'), 'ArrowDown')
    expect(document.activeElement).toBe(trigger('Three'))
    key(trigger('Three'), 'ArrowDown')
    expect(document.activeElement).toBe(trigger('One'))
  })

  it('gives a card the focus as it opens, and Escape closes it and gives focus back to its pill', async () => {
    await show()
    trigger('Two').focus()
    await press(trigger('Two'))
    expect(document.activeElement).toBe(panel('Two'))
    key(panel('Two'), 'Escape')
    await frames(2)
    expect(opened()).toEqual([])
    expect(document.activeElement).toBe(trigger('Two'))
  })

  it('steps from card to card, dims at the ends, and closes; a click of yours runs, not on a dimmed one', async () => {
    let clicks = 0
    await show({ off: 'Two', next: { onclick: () => clicks++ } })
    await press(trigger('One'))
    expect(control('Previous').getAttribute('aria-disabled')).toBe('true')
    expect(control('Next').getAttribute('aria-disabled')).toBeNull()
    await press(control('Next'))
    expect(opened()).toEqual(['Three'])
    expect(control('Next').getAttribute('aria-disabled')).toBe('true')
    await press(control('Next'))
    expect(clicks).toBe(1)
    await press(control('Close'))
    expect(opened()).toEqual([])
  })

  it('steps through items that were given no value', async () => {
    await show({ plain: true })
    await press(trigger('One'))
    await press(control('Next'))
    expect(opened()).toEqual(['Two'])
  })

  it('grows a pill into its card on the frame, writing its size until it rests', async () => {
    await show()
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

  it('keeps what is open when a look prop makes it again, and takes its glass off when it unmounts', async () => {
    const props = reactive({ tint: 0.5 })
    await show(props)
    await press(trigger('Two'))
    props.tint = 0.2
    await frames(2)
    expect(opened()).toEqual(['Two'])
    const items = WORDS.map((word) => item(word))
    expect(items.map((el) => el.dataset['glassTier'])).toEqual(['css', 'css', 'css'])
    await cleanup()
    expect(items.map((el) => el.dataset['glassTier'])).toEqual([undefined, undefined, undefined])
  })
})
