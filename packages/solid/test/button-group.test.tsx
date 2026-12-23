import { createSignal, type JSX } from 'solid-js'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vite-plus/test'
import { userEvent } from 'vite-plus/test/browser'

import {
  GlassButtonGroup,
  GlassButtonGroupItem,
  GlassButtonGroupText,
  type GlassButtonGroupProps,
} from '../src/index.ts'
import { cleanup, loadGlassCss, mount, must } from './helpers.ts'

beforeAll(async () => {
  await loadGlassCss()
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

const Row = (props: GlassButtonGroupProps): JSX.Element => (
  <GlassButtonGroup tier="css" {...props}>
    <GlassButtonGroupItem value="a">A</GlassButtonGroupItem>
    <GlassButtonGroupItem value="b">B</GlassButtonGroupItem>
    <GlassButtonGroupText>3</GlassButtonGroupText>
    <GlassButtonGroupItem value="c">C</GlassButtonGroupItem>
  </GlassButtonGroup>
)

describe('GlassButtonGroup', () => {
  it('has one tab stop, and the arrow keys, Home and End move between the buttons, not the text', async () => {
    await mount(() => <Row />)
    expect(buttons().map((b) => b.tabIndex)).toEqual([0, -1, -1])
    item('a').focus()
    await userEvent.keyboard('{ArrowRight}')
    expect(focused()).toBe('b')
    await userEvent.keyboard('{End}{ArrowRight}')
    expect(focused()).toBe('a')
  })

  it('keeps its own choice with defaultValue: toggle buttons that add and take away', async () => {
    const changes = vi.fn<(value: string[]) => void>()
    await mount(() => <Row selection="multiple" defaultValue={['b']} onValueChange={changes} />)
    expect(marked('aria-pressed')).toEqual(['b'])
    await userEvent.click(item('a'))
    expect(marked('aria-pressed')).toEqual(['a', 'b'])
    await userEvent.click(item('b'))
    expect(marked('aria-pressed')).toEqual(['a'])
    expect(changes.mock.calls).toEqual([[['b', 'a']], [['a']]])
  })

  it('is a radio group with selection single: a click and the arrow keys pick, and one stays picked', async () => {
    await mount(() => <Row selection="single" defaultValue={['b']} />)
    expect(item('b').tabIndex).toBe(0)
    await userEvent.click(item('a'))
    await userEvent.click(item('a'))
    expect(marked('aria-checked')).toEqual(['a'])
    await userEvent.keyboard('{ArrowRight}')
    expect(marked('aria-checked')).toEqual(['b'])
    expect(focused()).toBe('b')
  })

  it('controlled: follows its owner', async () => {
    const [value, setValue] = createSignal(['a'])
    await mount(() => <Row selection="single" value={value()} onValueChange={(next) => void setValue(next)} />)
    await userEvent.click(item('b'))
    expect(value()).toEqual(['b'])
    expect(marked('aria-checked')).toEqual(['b'])
    setValue(['c'])
    expect(marked('aria-checked')).toEqual(['c'])
  })

  it('shows what its owner says when the owner refuses a change, not what the click did', async () => {
    const asked = vi.fn<(value: string[]) => void>()
    await mount(() => <Row selection="single" value={['a']} onValueChange={asked} />)
    item('b').click()
    item('b').click()
    expect(asked.mock.calls).toEqual([[['b']], [['b']]])
    expect(marked('aria-checked')).toEqual(['a'])
    expect(item('b').dataset['state']).toBe('off')
  })

  it('keeps nothing of a change its owner refused, for when the owner lets go of it', async () => {
    const [value, setValue] = createSignal<string[] | undefined>(['a'])
    await mount(() => <Row selection="single" value={value()} />)
    item('b').click()
    setValue(undefined)
    expect(marked('aria-checked')).toEqual([])
  })

  it('takes no click while disabled, keeps its tab stop, and answers again when it is not', async () => {
    const clicked = vi.fn<() => void>()
    const click = (): void => {
      clicked()
    }
    const [disabled, setDisabled] = createSignal(true)
    await mount(() => (
      <GlassButtonGroup tier="css" disabled={disabled()}>
        <GlassButtonGroupItem value="a" onClick={click}>
          A
        </GlassButtonGroupItem>
        <GlassButtonGroupItem value="b" onClick={click}>
          B
        </GlassButtonGroupItem>
      </GlassButtonGroup>
    ))
    expect(item('a').getAttribute('aria-disabled')).toBe('true')
    item('a').focus()
    await userEvent.keyboard('{Enter}{ArrowRight}')
    expect(focused()).toBe('b')
    item('b').click()
    expect(clicked).not.toHaveBeenCalled()
    setDisabled(false)
    expect(item('b').getAttribute('aria-disabled')).toBeNull()
    item('b').click()
    expect(clicked).toHaveBeenCalledTimes(1)
  })

  it('has a body of glass only where it holds buttons: a group of groups is a frame, one toolbar', async () => {
    await mount(() => (
      <GlassButtonGroup tier="css">
        <Row id="first" />
        <GlassButtonGroup tier="css">
          <GlassButtonGroupItem value="d">D</GlassButtonGroupItem>
        </GlassButtonGroup>
      </GlassButtonGroup>
    ))
    const groups = [...document.querySelectorAll<HTMLElement>('[data-glass-button-group]')]
    expect(groups.map((g) => 'glass' in g.dataset)).toEqual([false, true, true])
    expect(groups.map((g) => g.getAttribute('role'))).toEqual(['toolbar', 'group', 'group'])
    item('c').focus()
    await userEvent.keyboard('{ArrowRight}')
    expect(focused()).toBe('d')
  })

  it('draws its body as button glass on the webgl2 tier, tinted and with no backdrop', async () => {
    await mount(() => <Row tier="webgl2" style={{ 'background-color': '#3b82f6' }} />)
    const group = must(document.querySelector<HTMLElement>('[data-glass-button-group]'))
    await expect.poll(() => group.dataset['glassTier']).toBe('webgl2')
    expect(group.querySelector(':scope > canvas')).not.toBeNull()
  })

  it('opens an icon into its word under the pointer, and gives the word as its label', async () => {
    await mount(() => (
      <GlassButtonGroup tier="css">
        <GlassButtonGroupItem value="a" reveal="Back">
          <svg width="16" height="16" />
        </GlassButtonGroupItem>
        <GlassButtonGroupItem value="b">B</GlassButtonGroupItem>
      </GlassButtonGroup>
    ))
    expect(item('a').getAttribute('aria-label')).toBe('Back')
    await userEvent.hover(item('a'))
    await expect.poll(word).toBeGreaterThan(20)
    await userEvent.unhover(item('a'))
    await expect.poll(word).toBe(0)
  })
})
