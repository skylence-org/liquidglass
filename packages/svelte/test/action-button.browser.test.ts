import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vite-plus/test'

import { loadSweep } from '../../core/src/action-sweep.ts'
import { GlassActionButton, type GlassActionButtonProps } from '../src/index.ts'
import Sweep from './fixtures/Sweep.svelte'
import { cleanup, frames, must, promised, render, styled } from './helpers.ts'
import { reactive } from './reactive.svelte.ts'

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
const show = async (props: Partial<GlassActionButtonProps>): Promise<void> => {
  render(GlassActionButton, props as GlassActionButtonProps)
  await frames()
}
const base = { id: 'b', tier: 'css', label: 'Deploy' } as const

/** An action the test settles itself. */
const pending = (): { work: ReturnType<typeof vi.fn<() => Promise<void>>>; resolve: () => void } => {
  const { promise, resolve } = promised()
  return { work: vi.fn<() => Promise<void>>(() => promise), resolve }
}

describe('GlassActionButton', () => {
  it('runs the action on a press: pending, then success', async () => {
    const action = pending()
    await show({ ...base, ...labels, onAction: action.work })
    button().click()
    button().click()
    expect(action.work).toHaveBeenCalledTimes(1)
    expect(button().dataset['state']).toBe('pending')
    expect(button().getAttribute('aria-busy')).toBe('true')
    expect(shown('text')).toBe('Deploying')
    expect(shown('name')).toBe('Deploy')
    action.resolve()
    await expect.poll(() => button().dataset['state']).toBe('success')
    expect(shown('text')).toBe('Deployed')
    expect(shown('status')).toBe('Deployed')
  })

  it('goes back to idle on a failure, says errorLabel, and calls onActionError', async () => {
    const wrong = new Error('no')
    const failed = vi.fn<(error: unknown) => void>()
    await show({
      ...base,
      ...labels,
      onAction: () => {
        throw wrong
      },
      onActionError: failed,
    })
    button().click()
    await expect.poll(() => failed.mock.calls).toEqual([[wrong]])
    expect(button().dataset['state']).toBe('idle')
    expect(shown('text')).toBe('Failed, try again')
  })

  it('keeps its state while its words change, and runs the action it was given last', async () => {
    const first = pending()
    const last = pending()
    const props = reactive<GlassActionButtonProps>({ ...base, ...labels, onAction: first.work })
    await show(props)
    props.onAction = last.work
    button().click()
    expect([first.work.mock.calls.length, last.work.mock.calls.length]).toEqual([0, 1])
    props.pendingLabel = 'Still deploying'
    props.label = 'Ship'
    await frames(2)
    expect(button().dataset['state']).toBe('pending')
    expect(button().dataset['glassDroplet']).toBe('merged')
    expect(shown('text')).toBe('Still deploying')
    expect(shown('name')).toBe('Ship')
  })

  it('drops the result of an action that a new resetKey has cut off', async () => {
    const action = pending()
    const props = reactive<GlassActionButtonProps>({ ...base, ...labels, onAction: action.work, resetKey: 0 })
    await show(props)
    button().click()
    props.resetKey = 1
    await expect.poll(() => button().dataset['state']).toBe('idle')
    action.resolve()
    await frames(5)
    expect(button().dataset['state']).toBe('idle')
    expect(shown('text')).toBe('Deploy')
  })

  it('goes back to idle by itself after a success with resetAfter', async () => {
    // The states it leaves, written down as they go: none of them waits for the test.
    const left: (string | null)[] = []
    await show({ ...base, onAction: () => {}, resetAfter: 1 })
    const watch = new MutationObserver((records) => {
      left.push(...records.map((record) => record.oldValue))
    })
    watch.observe(button(), { attributeFilter: ['data-state'], attributeOldValue: true })
    button().click()
    await expect.poll(() => left).toEqual(['idle', 'pending', 'success'])
    expect(button().dataset['state']).toBe('idle')
    watch.disconnect()
  })

  it('does nothing while disabled, nor for a result that comes after it unmounted', async () => {
    const action = pending()
    const props = reactive<GlassActionButtonProps>({ ...base, onAction: action.work, disabled: true })
    await show(props)
    const b = button()
    b.click()
    expect(action.work).not.toHaveBeenCalled()
    props.disabled = false
    await frames()
    b.click()
    expect(action.work).toHaveBeenCalledTimes(1)
    await cleanup()
    action.resolve()
    await frames(3)
    expect(b.dataset['state']).not.toBe('success')
  })

  it('is made again for another size, and says its label still', async () => {
    const props = reactive<GlassActionButtonProps>({ ...base, onAction: () => {}, size: 'sm' })
    await show(props)
    props.size = 'lg'
    await frames(2)
    expect(button().dataset['glassSize']).toBe('lg')
    expect(button().dataset['state']).toBe('idle')
    expect([shown('text'), shown('sizer'), shown('name')]).toEqual(['Deploy', 'Deploy', 'Deploy'])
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

  it('has the new page on the page by the time its change returns', async () => {
    const action = pending()
    render(Sweep, { work: action.work })
    await frames()
    button().click()
    await expect.poll(() => effects.sweepPage.mock.calls.length).toBe(1)
    action.resolve()
    await frames()
    expect(button().dataset['state']).toBe('pending')
    const { change } = must(effects.sweepPage.mock.lastCall)[0]
    void change()
    expect(document.querySelector('#page')?.textContent).toBe('new')
    await expect.poll(() => button().dataset['state']).toBe('success')
  })

  it('is the band alone with a bare true, and asks for no page effect without it', async () => {
    const props = reactive<GlassActionButtonProps>({ ...base, onAction: () => {}, resetKey: 0 })
    await show(props)
    button().click()
    await expect.poll(() => button().dataset['state']).toBe('success')
    expect(effects.sweepPage).not.toHaveBeenCalled()
    props.resetKey = 1
    props.sweep = true
    await expect.poll(() => button().dataset['state']).toBe('idle')
    button().click()
    await expect.poll(() => effects.sweepPage.mock.calls.length).toBe(1)
  })
})
