import { h, nextTick, shallowRef } from 'vue'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vite-plus/test'

import { loadSweep } from '../../core/src/action-sweep.ts'
import { GlassActionButton } from '../src/index.ts'
import { cleanup, frames, mount, must, styled, unmount } from './support.ts'

// The page effects, stood in for: whether a sweep can play, and what it is given, is the test's to say.
type SweepGiven = { work: Promise<unknown>; change: () => unknown }
const effects = vi.hoisted(() => ({
  sweepFrom: vi.fn<(el: Element, from?: string) => Record<string, unknown>>(),
  sweepPage: vi.fn<(options: SweepGiven) => boolean>(),
  pressPage: vi.fn<(control: Element, turn: { from: string; tune: unknown }) => () => void>(() => () => {}),
  LANDING_TURN: { from: 'center', beat: 380 },
}))
vi.mock('../../core/src/page-effects/index.ts', () => effects)

beforeAll(async () => {
  await styled()
})
afterEach(cleanup)

const button = (): HTMLButtonElement => must(document.querySelector<HTMLButtonElement>('#b'))
const shown = (name: string): string => must(button().querySelector<HTMLElement>(`[data-glass-${name}]`)).textContent
const labels = { pendingLabel: 'Deploying', successLabel: 'Deployed', errorLabel: 'Failed, try again' }
const make = (props: Record<string, unknown> & { onAction: () => unknown }, label = 'Deploy') =>
  h(GlassActionButton, { id: 'b', tier: 'css', ...props }, () => label)

/** An action the test settles itself. */
const pending = () => {
  const settle = { resolve: (): void => {} }
  const promise = new Promise<void>((resolve) => {
    settle.resolve = resolve
  })
  return {
    work: vi.fn<() => Promise<void>>(() => promise),
    resolve: () => {
      settle.resolve()
    },
  }
}

describe('GlassActionButton', () => {
  it('runs the action on a press: pending, then success', async () => {
    const action = pending()
    await mount(() => make({ onAction: action.work, ...labels }))
    const b = button()
    b.click()
    b.click()
    expect(action.work).toHaveBeenCalledTimes(1)
    expect(b.dataset['state']).toBe('pending')
    expect(b.getAttribute('aria-busy')).toBe('true')
    expect(shown('text')).toBe('Deploying')
    expect(shown('name')).toBe('Deploy')
    action.resolve()
    await expect.poll(() => b.dataset['state']).toBe('success')
    expect(shown('text')).toBe('Deployed')
    expect(shown('status')).toBe('Deployed')
  })

  it('goes back to idle on a failure, says errorLabel, and emits actionError', async () => {
    const errors: unknown[] = []
    const wrong = new Error('no')
    await mount(() =>
      make({
        onAction: () => {
          throw wrong
        },
        onActionError: (error: unknown) => {
          errors.push(error)
        },
        ...labels,
      }),
    )
    button().click()
    await expect.poll(() => errors).toEqual([wrong])
    expect(button().dataset['state']).toBe('idle')
    expect(shown('text')).toBe('Failed, try again')
  })

  it('keeps its state through a render of its owner, and says a label its owner changed', async () => {
    const action = pending()
    const label = shallowRef('Deploy')
    const waiting = shallowRef('Deploying')
    await mount(() => make({ onAction: action.work, ...labels, pendingLabel: waiting.value }, label.value))
    button().click()
    waiting.value = 'Still deploying'
    label.value = 'Ship'
    await frames(2)
    expect(button().dataset['state']).toBe('pending')
    expect(button().dataset['glassDroplet']).toBe('merged')
    expect(shown('text')).toBe('Still deploying')
    expect(shown('name')).toBe('Ship')
  })

  it('runs the action it was given last', async () => {
    const first = vi.fn<() => void>()
    const last = vi.fn<() => void>()
    const action = shallowRef(first)
    await mount(() => make({ onAction: action.value }))
    action.value = last
    await nextTick()
    button().click()
    expect(first).not.toHaveBeenCalled()
    expect(last).toHaveBeenCalledTimes(1)
  })

  it('drops the result of an action that a new resetKey has cut off', async () => {
    const action = pending()
    const key = shallowRef(0)
    await mount(() => make({ onAction: action.work, resetKey: key.value, ...labels }))
    button().click()
    expect(button().dataset['state']).toBe('pending')
    key.value = 1
    await expect.poll(() => button().dataset['state']).toBe('idle')
    action.resolve()
    await frames(5)
    expect(button().dataset['state']).toBe('idle')
    expect(shown('text')).toBe('Deploy')
  })

  it('goes back to idle by itself after a success with resetAfter', async () => {
    await mount(() => make({ onAction: () => {}, resetAfter: 150, ...labels }))
    button().click()
    await expect.poll(() => button().dataset['state']).toBe('success')
    await expect.poll(() => button().dataset['state']).toBe('idle')
  })

  it('does nothing while disabled, nor for a result that comes after it unmounted', async () => {
    const action = pending()
    const disabled = shallowRef(true)
    await mount(() => make({ onAction: action.work, disabled: disabled.value }))
    const b = button()
    b.click()
    expect(action.work).not.toHaveBeenCalled()
    disabled.value = false
    await nextTick()
    b.click()
    unmount()
    action.resolve()
    await frames(3)
    expect(b.dataset['state']).not.toBe('success')
  })
})

describe('sweep', () => {
  beforeEach(async () => {
    // A press before the page effects are in plays no sweep: they are in before the first one.
    await loadSweep()
    effects.sweepFrom.mockReset()
    effects.sweepFrom.mockImplementation((el, from = 'top') => ({
      at: { x: 1, y: 2 },
      keep: el,
      under: el,
      span: 100,
      above: 0,
      from,
    }))
    effects.sweepPage.mockReset()
    effects.sweepPage.mockReturnValue(true)
  })

  it('has the new page on the page by the time its change resolves', async () => {
    const page = shallowRef('old')
    const action = pending()
    const change = (): void => {
      page.value = 'new'
    }
    await mount(() => [make({ onAction: action.work, sweep: { change } }), h('p', { id: 'page' }, page.value)])
    button().click()
    await expect.poll(() => effects.sweepPage.mock.calls.length).toBe(1)
    action.resolve()
    await frames()
    expect(button().dataset['state']).toBe('pending')
    const { change: turn } = must(effects.sweepPage.mock.lastCall)[0]
    await turn()
    expect(document.querySelector('#page')?.textContent).toBe('new')
    expect(button().dataset['state']).toBe('success')
  })

  it('is the band alone with a bare true, and asks for no page effect without it', async () => {
    const sweep = shallowRef(false)
    await mount(() => make({ onAction: () => {}, sweep: sweep.value, resetAfter: 1 }))
    button().click()
    await expect.poll(() => button().dataset['state']).toBe('success')
    expect(effects.sweepPage).not.toHaveBeenCalled()
    await expect.poll(() => button().dataset['state']).toBe('idle')
    sweep.value = true
    await nextTick()
    button().click()
    await expect.poll(() => effects.sweepPage.mock.calls.length).toBe(1)
  })
})
