import { createSignal, type JSX } from 'solid-js'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vite-plus/test'

import { loadSweep } from '../../core/src/action-sweep.ts'
import { GlassActionButton, type GlassActionButtonProps } from '../src/index.ts'
import { cleanup, frames, loadGlassCss, mount, must, unmount } from './helpers.ts'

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
  await loadGlassCss()
})
afterEach(cleanup)

const button = (): HTMLButtonElement => must(document.querySelector<HTMLButtonElement>('#b'))
const shown = (name: string): string => must(button().querySelector<HTMLElement>(`[data-glass-${name}]`)).textContent
const labels = { pendingLabel: 'Deploying', successLabel: 'Deployed', errorLabel: 'Failed, try again' }
const Deploy = (props: Omit<GlassActionButtonProps, 'children'> & { says?: string }): JSX.Element => (
  <GlassActionButton id="b" tier="css" {...props}>
    {props.says ?? 'Deploy'}
  </GlassActionButton>
)

const nothing = (): void => {}

/** An action the test settles itself. */
const pending = (): { work: () => Promise<void>; calls: () => number; resolve: () => void } => {
  let resolve = nothing
  const promise = new Promise<void>((done) => {
    resolve = done
  })
  const work = vi.fn<() => Promise<void>>(() => promise)
  return {
    work,
    calls: () => work.mock.calls.length,
    resolve: () => {
      resolve()
    },
  }
}

describe('GlassActionButton', () => {
  it('runs the action on a press: pending, then success', async () => {
    const action = pending()
    await mount(() => <Deploy onAction={action.work} {...labels} />)
    const b = button()
    b.click()
    b.click()
    expect(action.calls()).toBe(1)
    expect(b.dataset['state']).toBe('pending')
    expect(b.getAttribute('aria-busy')).toBe('true')
    expect(shown('text')).toBe('Deploying')
    expect(shown('name')).toBe('Deploy')
    action.resolve()
    await expect.poll(() => b.dataset['state']).toBe('success')
    expect(shown('text')).toBe('Deployed')
    expect(shown('status')).toBe('Deployed')
  })

  it('goes back to idle on a failure, says errorLabel, and calls onActionError', async () => {
    const errors: unknown[] = []
    const wrong = new Error('no')
    await mount(() => (
      <Deploy
        onAction={() => {
          throw wrong
        }}
        onActionError={(error) => void errors.push(error)}
        {...labels}
      />
    ))
    button().click()
    await expect.poll(() => errors).toEqual([wrong])
    expect(button().dataset['state']).toBe('idle')
    expect(shown('text')).toBe('Failed, try again')
  })

  it('keeps its state as its owner changes its labels, and says them', async () => {
    const action = pending()
    const [label, setLabel] = createSignal('Deploy')
    const [waiting, setWaiting] = createSignal('Deploying')
    await mount(() => <Deploy onAction={action.work} {...labels} pendingLabel={waiting()} says={label()} />)
    button().click()
    setWaiting('Still deploying')
    setLabel('Ship')
    expect(button().dataset['state']).toBe('pending')
    expect(button().dataset['glassDroplet']).toBe('merged')
    expect(shown('text')).toBe('Still deploying')
    expect(shown('name')).toBe('Ship')
  })

  it('takes a label in parts, and keeps what it says when its glass is made again', async () => {
    const [count, setCount] = createSignal(2)
    const [size, setSize] = createSignal<'sm' | 'lg'>('sm')
    await mount(() => (
      <GlassActionButton id="b" tier="css" size={size()} onAction={nothing}>
        Send {count()} files
      </GlassActionButton>
    ))
    expect(shown('text')).toBe('Send 2 files')
    setCount(3)
    expect(shown('text')).toBe('Send 3 files')
    setSize('lg')
    expect(button().dataset['glassSize']).toBe('lg')
    expect([shown('text'), shown('name')]).toEqual(['Send 3 files', 'Send 3 files'])
  })

  it('runs the action it was given last', async () => {
    const first = vi.fn<() => void>()
    const last = vi.fn<() => void>()
    const [action, setAction] = createSignal(first)
    await mount(() => <Deploy onAction={action()} />)
    setAction(() => last)
    button().click()
    expect(first).not.toHaveBeenCalled()
    expect(last).toHaveBeenCalledTimes(1)
  })

  it('drops the result of an action that a new resetKey has cut off', async () => {
    const action = pending()
    const [key, setKey] = createSignal(0)
    await mount(() => <Deploy onAction={action.work} resetKey={key()} {...labels} />)
    button().click()
    expect(button().dataset['state']).toBe('pending')
    setKey(1)
    expect(button().dataset['state']).toBe('idle')
    action.resolve()
    await frames(5)
    expect(button().dataset['state']).toBe('idle')
    expect(shown('text')).toBe('Deploy')
  })

  it('goes back to idle by itself after a success with resetAfter', async () => {
    await mount(() => <Deploy onAction={nothing} resetAfter={150} {...labels} />)
    button().click()
    await expect.poll(() => button().dataset['state']).toBe('success')
    await expect.poll(() => button().dataset['state']).toBe('idle')
  })

  it('does nothing while disabled, nor for a result that comes after it unmounted', async () => {
    const action = pending()
    const [disabled, setDisabled] = createSignal(true)
    await mount(() => <Deploy onAction={action.work} disabled={disabled()} />)
    const b = button()
    b.click()
    expect(action.calls()).toBe(0)
    setDisabled(false)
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

  it('has the new page on the page by the time its change returns', async () => {
    const [page, setPage] = createSignal('old')
    const action = pending()
    const change = (): void => {
      setPage('new')
    }
    await mount(() => (
      <>
        <Deploy onAction={action.work} sweep={{ change }} />
        <p id="page">{page()}</p>
      </>
    ))
    button().click()
    await expect.poll(() => effects.sweepPage.mock.calls.length).toBe(1)
    action.resolve()
    await frames()
    expect(button().dataset['state']).toBe('pending')
    const { change: turn } = must(effects.sweepPage.mock.lastCall)[0]
    const turned = turn()
    expect(document.querySelector('#page')?.textContent).toBe('new')
    await turned
    expect(button().dataset['state']).toBe('success')
  })

  it('is the band alone with a bare true, and asks for no page effect without it', async () => {
    const [sweep, setSweep] = createSignal(false)
    await mount(() => <Deploy onAction={nothing} sweep={sweep()} resetAfter={1} />)
    button().click()
    await expect.poll(() => button().dataset['state']).toBe('success')
    expect(effects.sweepPage).not.toHaveBeenCalled()
    await expect.poll(() => button().dataset['state']).toBe('idle')
    setSweep(true)
    button().click()
    await expect.poll(() => effects.sweepPage.mock.calls.length).toBe(1)
  })
})
