import { createRawSnippet } from 'svelte'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vite-plus/test'
import { userEvent } from 'vite-plus/test/browser'

import ButtonGroup from './fixtures/ButtonGroup.svelte'
import ButtonGroups from './fixtures/ButtonGroups.svelte'
import { cleanup, frames, must, render, styled } from './helpers.ts'
import { reactive } from './reactive.svelte.ts'

beforeAll(async () => {
  await styled()
})
afterEach(cleanup)

const item = (value: string): HTMLButtonElement =>
  must(document.querySelector<HTMLButtonElement>(`button[value="${value}"]`))
const buttons = (): HTMLButtonElement[] => [
  ...document.querySelectorAll<HTMLButtonElement>('[data-glass-button-group] button'),
]
const marked = (name: string): string[] =>
  buttons()
    .filter((b) => b.getAttribute(name) === 'true')
    .map((b) => b.value)
const focused = (): string | null | undefined => document.activeElement?.getAttribute('value')
const word = (): number => must(document.querySelector<HTMLElement>('[data-glass-word]')).getBoundingClientRect().width
const show = async (props: Record<string, unknown> = {}): Promise<void> => {
  render(ButtonGroup, props)
  await frames()
}

describe('GlassButtonGroup', () => {
  it('has one tab stop, and the arrow keys, Home and End move between the buttons, not the text', async () => {
    await show({ tier: 'css' })
    expect(buttons().map((b) => b.tabIndex)).toEqual([0, -1, -1])
    item('a').focus()
    await userEvent.keyboard('{ArrowRight}')
    expect(focused()).toBe('b')
    await userEvent.keyboard('{End}{ArrowRight}')
    expect(focused()).toBe('a')
  })

  it('keeps its own choice with defaultValue: toggle buttons that add and take away', async () => {
    const changes = vi.fn<(value: string[]) => void>()
    await show({ tier: 'css', selection: 'multiple', defaultValue: ['b'], onValueChange: changes })
    expect(marked('aria-pressed')).toEqual(['b'])
    await userEvent.click(item('a'))
    await frames()
    expect(marked('aria-pressed')).toEqual(['a', 'b'])
    await userEvent.click(item('b'))
    await frames()
    expect(marked('aria-pressed')).toEqual(['a'])
    expect(changes.mock.calls).toEqual([[['b', 'a']], [['a']]])
  })

  it('is a radio group with selection single: a click and the arrow keys pick, and one stays picked', async () => {
    await show({ tier: 'css', selection: 'single', defaultValue: ['b'] })
    expect(item('b').tabIndex).toBe(0)
    await userEvent.click(item('a'))
    await userEvent.click(item('a'))
    await frames()
    expect(marked('aria-checked')).toEqual(['a'])
    await userEvent.keyboard('{ArrowRight}')
    await frames()
    expect(marked('aria-checked')).toEqual(['b'])
    expect(focused()).toBe('b')
  })

  it('bound, it writes its value and follows it', async () => {
    const props = reactive({ tier: 'css', selection: 'single', value: ['a'] })
    await show(props)
    await userEvent.click(item('b'))
    expect(props.value).toEqual(['b'])
    props.value = ['c']
    await frames()
    expect(marked('aria-checked')).toEqual(['c'])
    expect(item('c').dataset['state']).toBe('on')
  })

  it('bound to a function that refuses, it shows what its owner says, not what the click did', async () => {
    const asked: string[][] = []
    await show({
      tier: 'css',
      selection: 'single',
      get value() {
        return ['a']
      },
      set value(next: string[]) {
        asked.push(next)
      },
    })
    await userEvent.click(item('b'))
    await frames(2)
    expect(asked).toEqual([['b']])
    expect(marked('aria-checked')).toEqual(['a'])
    expect(item('b').dataset['state']).toBe('off')
  })

  it('takes no click while disabled, keeps its tab stop, and answers again when it is not', async () => {
    const clicked = vi.fn<() => void>()
    const props = reactive({ tier: 'css', disabled: true, item: { onclick: clicked } })
    await show(props)
    expect(item('a').getAttribute('aria-disabled')).toBe('true')
    item('a').focus()
    await userEvent.keyboard('{Enter}{ArrowRight}')
    expect(focused()).toBe('b')
    item('b').click()
    expect(clicked).not.toHaveBeenCalled()
    props.disabled = false
    await frames()
    expect(item('b').getAttribute('aria-disabled')).toBeNull()
    item('b').click()
    expect(clicked).toHaveBeenCalledTimes(1)
  })

  it('has a body of glass only where it holds buttons: a group of groups is a frame, one toolbar', async () => {
    render(ButtonGroups, { tier: 'css' })
    await frames()
    const groups = [...document.querySelectorAll<HTMLElement>('[data-glass-button-group]')]
    expect(groups.map((g) => 'glass' in g.dataset)).toEqual([false, true, true])
    expect(groups.map((g) => g.dataset['glassMaterial'])).toEqual([undefined, 'tinted', 'tinted'])
    expect(groups.map((g) => g.getAttribute('role'))).toEqual(['toolbar', 'group', 'group'])
    item('a').focus()
    await userEvent.keyboard('{ArrowRight}')
    expect(focused()).toBe('b')
  })

  it('draws its body as button glass on the webgl2 tier, tinted and with no backdrop', async () => {
    await show({ tier: 'webgl2', style: 'background-color: #3b82f6' })
    const group = must(document.querySelector<HTMLElement>('[data-glass-button-group]'))
    await expect.poll(() => group.dataset['glassTier'], { timeout: 15_000 }).toBe('webgl2')
    expect(group.querySelector(':scope > canvas')).not.toBeNull()
    await cleanup()
    expect(group.querySelector('canvas')).toBeNull()
  }, 20_000)

  it('opens an icon into its word under the pointer, and gives the word as its label', async () => {
    const children = createRawSnippet(() => ({ render: () => '<svg width="16" height="16"></svg>' }))
    await show({ tier: 'css', item: { reveal: 'Back', children } })
    expect(item('a').getAttribute('aria-label')).toBe('Back')
    await userEvent.hover(item('a'))
    await expect.poll(word).toBeGreaterThan(20)
    await userEvent.unhover(item('a'))
    await expect.poll(word).toBe(0)
  })
})
