import { signal } from '@angular/core'
import { GlassButtonGroup, GlassButtonGroupItem } from '@skylence-ai/liquidglass-angular'
import { beforeAll, describe, expect, it, vi } from 'vite-plus/test'
import { userEvent } from 'vite-plus/test/browser'

import { loadGlassCss, must, render } from './helpers.ts'

beforeAll(loadGlassCss)

const imports = [GlassButtonGroup, GlassButtonGroupItem]
const item = (value: string): HTMLButtonElement =>
  must(document.querySelector<HTMLButtonElement>(`button[value="${value}"]`))
const buttons = (): HTMLButtonElement[] => [
  ...document.querySelectorAll<HTMLButtonElement>('[data-glass-button-group] button'),
]
const marked = (name: string): string[] =>
  buttons()
    .filter((b) => b.getAttribute(name) === 'true')
    .map((b) => b.value)
const groups = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('[data-glass-button-group]')]
const focused = (): string | null | undefined => document.activeElement?.getAttribute('value')
const word = (): number => must(document.querySelector<HTMLElement>('[data-glass-word]')).getBoundingClientRect().width

const row = (inputs = 'tier="css"'): string => `<div lgGlassButtonGroup aria-label="Align" ${inputs}>
    <button lgGlassButtonGroupItem value="a">A</button>
    <button lgGlassButtonGroupItem value="b">B</button>
    <button lgGlassButtonGroupItem value="c">C</button>
  </div>`

describe('GlassButtonGroup', () => {
  it('is a toolbar with one tab stop, and the arrow keys, Home and End move between its items', async () => {
    await render(row(), imports)
    expect(buttons().map((b) => b.tabIndex)).toEqual([0, -1, -1])
    item('a').focus()
    await userEvent.keyboard('{ArrowRight}')
    expect(focused()).toBe('b')
    await userEvent.keyboard('{End}{ArrowRight}')
    expect(focused()).toBe('a')
  })

  it('keeps its own choice with defaultValue: toggle buttons that add and take away', async () => {
    const changes = vi.fn<(value: string[]) => void>()
    const fixture = await render(
      row(`tier="css" selection="multiple" [defaultValue]="['b']" (valueChange)="changes($event)"`),
      imports,
      { changes },
    )
    expect(marked('aria-pressed')).toEqual(['b'])
    await userEvent.click(item('a'))
    await fixture.whenStable()
    expect(marked('aria-pressed')).toEqual(['a', 'b'])
    await userEvent.click(item('b'))
    await fixture.whenStable()
    expect(marked('aria-pressed')).toEqual(['a'])
    expect(changes.mock.calls).toEqual([[['b', 'a']], [['a']]])
  })

  it('is a radio group with selection single: a click and the arrow keys pick, and one stays picked', async () => {
    const fixture = await render(row(`tier="css" selection="single" [defaultValue]="['b']"`), imports)
    expect(item('b').tabIndex).toBe(0)
    await userEvent.click(item('a'))
    await userEvent.click(item('a'))
    await fixture.whenStable()
    expect(marked('aria-checked')).toEqual(['a'])
    await userEvent.keyboard('{ArrowRight}')
    await fixture.whenStable()
    expect(marked('aria-checked')).toEqual(['b'])
    expect(focused()).toBe('b')
  })

  it('controlled: follows its owner, who keeps it with [(value)]', async () => {
    const value = signal(['a'])
    const fixture = await render(row('tier="css" selection="single" [(value)]="value"'), imports, { value })
    await userEvent.click(item('b'))
    await fixture.whenStable()
    expect(value()).toEqual(['b'])
    expect(marked('aria-checked')).toEqual(['b'])
    value.set(['c'])
    await fixture.whenStable()
    expect(marked('aria-checked')).toEqual(['c'])
  })

  it('shows what its owner says when the owner refuses a change, not what the click did', async () => {
    const asked = vi.fn<(value: string[]) => void>()
    const fixture = await render(
      row(`tier="css" selection="single" [value]="['a']" (valueChange)="asked($event)"`),
      imports,
      { asked },
    )
    item('b').click()
    item('b').click()
    await fixture.whenStable()
    expect(asked.mock.calls).toEqual([[['b']], [['b']]])
    expect(marked('aria-checked')).toEqual(['a'])
    expect(item('b').dataset['state']).toBe('off')
  })

  it('takes no click while disabled, keeps its tab stop, and answers again when it is not', async () => {
    const clicked = vi.fn<() => void>()
    const disabled = signal(true)
    const fixture = await render(
      `<div lgGlassButtonGroup tier="css" [disabled]="disabled()">
        <button lgGlassButtonGroupItem value="a" (click)="clicked()">A</button>
        <button lgGlassButtonGroupItem value="b" (click)="clicked()">B</button>
      </div>`,
      imports,
      { clicked, disabled },
    )
    expect(item('a').getAttribute('aria-disabled')).toBe('true')
    item('a').focus()
    await userEvent.keyboard('{Enter}{ArrowRight}')
    expect(focused()).toBe('b')
    item('b').click()
    expect(clicked).not.toHaveBeenCalled()
    disabled.set(false)
    await fixture.whenStable()
    expect(item('b').getAttribute('aria-disabled')).toBeNull()
    item('b').click()
    expect(clicked).toHaveBeenCalledTimes(1)
  })

  it('has a body of glass only where it holds buttons: a group of groups is a frame, one toolbar', async () => {
    const more = signal(true)
    const fixture = await render(
      `<div lgGlassButtonGroup tier="css">
        @if (more()) {
          ${row()}
          <div lgGlassButtonGroup tier="css"><button lgGlassButtonGroupItem value="d">D</button></div>
        }
      </div>`,
      imports,
      { more },
    )
    expect(groups().map((g) => 'glass' in g.dataset)).toEqual([false, true, true])
    expect(groups().map((g) => g.getAttribute('role'))).toEqual(['toolbar', 'group', 'group'])
    item('c').focus()
    await userEvent.keyboard('{ArrowRight}')
    expect(focused()).toBe('d')
    // With no groups left in it, it is a body again.
    more.set(false)
    await fixture.whenStable()
    expect(groups().map((g) => 'glass' in g.dataset)).toEqual([true])
  })

  it('draws its body as button glass on the webgl2 tier, tinted and with no backdrop', async () => {
    await render(row('style="background-color:#3b82f6"'), imports)
    const group = must(document.querySelector<HTMLElement>('[data-glass-button-group]'))
    await expect.poll(() => group.dataset['glassTier']).toBe('webgl2')
    expect(group.querySelector(':scope > canvas')).not.toBeNull()
  })

  it('opens an icon into its word under the pointer, and gives the word as its label', async () => {
    await render(
      `<div lgGlassButtonGroup tier="css">
        <button lgGlassButtonGroupItem value="a" reveal="Back"><svg width="16" height="16"></svg></button>
        <button lgGlassButtonGroupItem value="b">B</button>
      </div>`,
      imports,
    )
    expect(item('a').getAttribute('aria-label')).toBe('Back')
    await userEvent.hover(item('a'))
    await expect.poll(word).toBeGreaterThan(20)
    await userEvent.unhover(item('a'))
    await expect.poll(word).toBe(0)
  })
})
