import { h, shallowRef } from 'vue'
import { afterEach, beforeAll, describe, expect, it } from 'vite-plus/test'

import {
  GlassAccordion,
  GlassAccordionClose,
  GlassAccordionContent,
  GlassAccordionItem,
  GlassAccordionList,
  GlassAccordionNext,
  GlassAccordionPrevious,
  GlassAccordionTrigger,
} from '../src/index.ts'
import { cleanup, frames, mount, must, onClock, styled, unmount } from './support.ts'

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

type Props = Record<string, unknown>
const items = (disabled: string | null = null, plain = false) =>
  WORDS.map((word) =>
    h(
      GlassAccordionItem,
      { key: word, disabled: word === disabled, ...(plain ? {} : { value: word.toLowerCase() }) },
      () => [
        h(GlassAccordionTrigger, () => word),
        h(GlassAccordionContent, () => h('p', `${word} content, wider than its label, on a few lines of its own.`)),
      ],
    ),
  )
const pills = (props: Props = {}, disabled: string | null = null, plain = false) =>
  h('div', { style: { width: '600px' } }, [
    h(GlassAccordion, props, () => [
      h(GlassAccordionPrevious),
      h(GlassAccordionNext),
      h(GlassAccordionList, () => items(disabled, plain)),
      h(GlassAccordionClose),
    ]),
  ])

describe('GlassAccordion', () => {
  it('opens one at a time, and a press on the open one closes it', async () => {
    await mount(() => pills())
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
    await mount(() => pills({ collapsible: false, defaultValue: ['one'] }))
    await press(trigger('One'))
    expect(opened()).toEqual(['One'])
    cleanup()
    await mount(() => pills({ multiple: true }))
    await press(trigger('One'))
    await press(trigger('Three'))
    expect(opened()).toEqual(['One', 'Three'])
  })

  it('begins with defaultValue open and nothing moving', async () => {
    await mount(() => h(GlassAccordion, { variant: 'tiles', defaultValue: ['two'] }, () => items()))
    expect(opened()).toEqual(['Two'])
    expect(item('Two').style.cssText).toBe('')
    expect(panelOf('Two').style.height).toBe('')
  })

  it('controlled: asks, and opens only once its owner has answered', async () => {
    const value = shallowRef<string[]>([])
    const asked: string[][] = []
    await mount(() =>
      pills({
        value: value.value,
        onValueChange: (next: string[]) => {
          asked.push(next)
        },
      }),
    )
    await press(trigger('Two'))
    expect(asked).toEqual([['two']])
    expect(opened()).toEqual([])
    value.value = ['three']
    await frames(2)
    expect(opened()).toEqual(['Three'])
  })

  it('takes v-model:value', async () => {
    const value = shallowRef<string[]>(['one'])
    await mount(() =>
      pills({
        value: value.value,
        'onUpdate:value': (next: string[]) => {
          value.value = next
        },
      }),
    )
    await press(trigger('Two'))
    expect(value.value).toEqual(['two'])
    expect(opened()).toEqual(['Two'])
  })

  it('does not open a disabled item, and the arrow keys skip it and wrap', async () => {
    await mount(() => pills({}, 'Two'))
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
    await mount(() => pills())
    trigger('Two').focus()
    await press(trigger('Two'))
    expect(document.activeElement).toBe(panelOf('Two'))
    key(panelOf('Two'), 'Escape')
    await frames(2)
    expect(opened()).toEqual([])
    expect(document.activeElement).toBe(trigger('Two'))
  })

  it('steps from card to card, dims at the ends, and closes', async () => {
    await mount(() => pills({}, 'Two'))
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
    await mount(() => pills({}, null, true))
    await press(trigger('One'))
    await press(control('Next'))
    expect(opened()).toEqual(['Two'])
  })

  it('runs your own click on a control, but not on a dimmed one', async () => {
    let clicks = 0
    await mount(() =>
      h(GlassAccordion, { defaultValue: ['three'] }, () => [
        h(GlassAccordionList, () => items()),
        h(GlassAccordionNext, { onClick: () => clicks++ }),
        h(GlassAccordionPrevious, { onClick: () => clicks++ }),
      ]),
    )
    await press(control('Next'))
    expect(clicks).toBe(0)
    await press(control('Previous'))
    expect(clicks).toBe(1)
    expect(opened()).toEqual(['Two'])
  })

  it('grows a pill into its card on the frame, writing its size until it rests', async () => {
    await mount(() => pills())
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
    await mount(() => pills())
    const all = WORDS.map((word) => item(word))
    expect(all.map((el) => el.dataset['glassTier'])).toEqual(['css', 'css', 'css'])
    unmount()
    expect(all.map((el) => 'glass' in el.dataset)).toEqual([false, false, false])
  })
})
