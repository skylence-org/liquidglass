import { signal } from '@angular/core'
import {
  GlassAccordion,
  GlassAccordionClose,
  GlassAccordionContent,
  GlassAccordionItem,
  GlassAccordionList,
  GlassAccordionNext,
  GlassAccordionPrevious,
  GlassAccordionTrigger,
} from '@skylence-ai/liquidglass-angular'
import { beforeAll, describe, expect, it, vi } from 'vite-plus/test'

import { frames, loadGlassCss, must, onClock, render } from './helpers.ts'

beforeAll(loadGlassCss)

const imports = [
  GlassAccordion,
  GlassAccordionClose,
  GlassAccordionContent,
  GlassAccordionItem,
  GlassAccordionList,
  GlassAccordionNext,
  GlassAccordionPrevious,
  GlassAccordionTrigger,
]
const WORDS = ['One', 'Two', 'Three']

const trigger = (name: string): HTMLButtonElement =>
  must(
    [...document.querySelectorAll<HTMLButtonElement>('[data-glass-accordion-trigger]')].find(
      (el) => el.textContent.trim() === name,
    ),
  )
const item = (name: string): HTMLElement => must(trigger(name).closest<HTMLElement>('[data-glass-accordion-item]'))
const panelOf = (name: string): HTMLElement =>
  must(item(name).querySelector<HTMLElement>('[data-glass-accordion-panel]'))
const opened = (): string[] =>
  [...document.querySelectorAll('[data-glass-accordion-trigger][aria-expanded="true"]')].map((el) =>
    el.textContent.trim(),
  )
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

/** The three items, `off` disabled, and with no value of their own when `plain`. */
const items = ({ off = '', plain = false } = {}): string =>
  WORDS.map(
    (
      word,
    ) => `<div lgGlassAccordionItem ${plain ? '' : `value="${word.toLowerCase()}"`} ${word === off ? 'disabled' : ''}>
      <h3 lgGlassAccordionTrigger>${word}</h3>
      <div lgGlassAccordionContent><p>${word} content, wider than its label, on a few lines of its own.</p></div>
    </div>`,
  ).join('')
const pills = (inputs = '', of?: Parameters<typeof items>[0]): string => `<div style="width:600px">
    <div lgGlassAccordion ${inputs}>
      <span lgGlassAccordionPrevious></span>
      <span lgGlassAccordionNext></span>
      <div lgGlassAccordionList>${items(of)}</div>
      <span lgGlassAccordionClose></span>
    </div>
  </div>`

describe('GlassAccordion', () => {
  it('opens one at a time, and a press on the open one closes it', async () => {
    await render(pills(), imports)
    await press(trigger('One'))
    expect(opened()).toEqual(['One'])
    await press(trigger('Two'))
    expect(opened()).toEqual(['Two'])
    expect(item('Two').dataset['open']).toBe('')
    expect(item('One').dataset['closed']).toBe('')
    await press(trigger('Two'))
    expect(opened()).toEqual([])
  })

  it('keeps one open with collapsible false', async () => {
    await render(pills(`[collapsible]="false" [defaultValue]="['one']"`), imports)
    await press(trigger('One'))
    expect(opened()).toEqual(['One'])
  })

  it('opens several with multiple', async () => {
    await render(pills('multiple'), imports)
    await press(trigger('One'))
    await press(trigger('Three'))
    expect(opened()).toEqual(['One', 'Three'])
  })

  it('begins with defaultValue open and nothing moving', async () => {
    await render(`<div lgGlassAccordion variant="tiles" [defaultValue]="['two']">${items()}</div>`, imports)
    expect(opened()).toEqual(['Two'])
    expect(item('Two').style.cssText).toBe('')
    expect(panelOf('Two').style.height).toBe('')
  })

  it('controlled: asks, and opens only once its owner has answered', async () => {
    const value = signal<string[]>([])
    const asked = vi.fn<(value: string[]) => void>()
    const fixture = await render(pills('[value]="value()" (valueChange)="asked($event)"'), imports, { value, asked })
    await press(trigger('Two'))
    expect(asked.mock.calls).toEqual([[['two']]])
    expect(opened()).toEqual([])
    value.set(['three'])
    await fixture.whenStable()
    expect(opened()).toEqual(['Three'])
  })

  it('controlled: follows its owner, who keeps it with [(value)]', async () => {
    const value = signal(['one'])
    await render(pills('[(value)]="value"'), imports, { value })
    await press(trigger('Two'))
    expect(value()).toEqual(['two'])
    expect(opened()).toEqual(['Two'])
  })

  it('does not open a disabled item, and the arrow keys skip it and wrap', async () => {
    await render(pills('', { off: 'Two' }), imports)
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
    await render(pills(), imports)
    trigger('Two').focus()
    await press(trigger('Two'))
    expect(document.activeElement).toBe(panelOf('Two'))
    key(panelOf('Two'), 'Escape')
    await frames(2)
    expect(opened()).toEqual([])
    expect(document.activeElement).toBe(trigger('Two'))
  })

  it('steps from card to card, dims at the ends, and closes', async () => {
    await render(pills('', { off: 'Two' }), imports)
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
    await render(pills('', { plain: true }), imports)
    await press(trigger('One'))
    await press(control('Next'))
    expect(opened()).toEqual(['Two'])
  })

  it('runs your own click on a control, but not on a dimmed one, and shows its content for the icon', async () => {
    const clicked = vi.fn<() => void>()
    await render(
      `<div lgGlassAccordion [defaultValue]="['three']">
        <div lgGlassAccordionList>${items()}</div>
        <span lgGlassAccordionNext (click)="clicked()"></span>
        <span lgGlassAccordionPrevious (click)="clicked()"><i>up</i></span>
      </div>`,
      imports,
      { clicked },
    )
    expect(control('Previous').textContent.trim()).toBe('up')
    expect(control('Previous').querySelector('svg')).toBeNull()
    await press(control('Next'))
    expect(clicked).not.toHaveBeenCalled()
    await press(control('Previous'))
    expect(clicked).toHaveBeenCalledTimes(1)
    expect(opened()).toEqual(['Two'])
  })

  it('grows a pill into its card on the frame, writing its size until it rests', async () => {
    await render(pills(), imports)
    const pill = item('One')
    const closed = pill.getBoundingClientRect()
    const by = onClock()
    try {
      trigger('One').click()
      await by.until(() => pill.style.width.endsWith('px'), 6)
      expect(pill.getBoundingClientRect().width).toBeGreaterThan(closed.width)
      await by.until(() => pill.style.width === '')
      expect(pill.getBoundingClientRect().height).toBeGreaterThan(closed.height)
    } finally {
      by.stop()
    }
  })

  it('puts card glass on every item, and takes it off when it is destroyed', async () => {
    const fixture = await render(pills(), imports)
    const all = WORDS.map((word) => item(word))
    expect(all.map((el) => el.dataset['glassTier'])).toEqual(['css', 'css', 'css'])
    fixture.destroy()
    expect(all.map((el) => 'glass' in el.dataset)).toEqual([false, false, false])
  })
})
