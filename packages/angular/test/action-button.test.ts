import { signal } from '@angular/core'
import { GlassActionButton } from '@skylence-ai/liquidglass-angular'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vite-plus/test'

import { loadSweep } from '../../core/src/action-sweep.ts'
import { frames, loadGlassCss, must, render } from './helpers.ts'

// The page effects, stood in for: whether a sweep can play, and what it is given, is the test's to say.
type SweepGiven = { work: Promise<unknown>; change: () => unknown }
const effects = vi.hoisted(() => ({
  sweepFrom: vi.fn<(el: Element, from?: string) => Record<string, unknown>>(),
  sweepPage: vi.fn<(options: SweepGiven) => boolean>(),
  pressPage: vi.fn<(control: Element, turn: { from: string; tune: unknown }) => () => void>(() => () => {}),
  LANDING_TURN: { from: 'center', beat: 380 },
}))
vi.mock('../../core/src/page-effects/index.ts', () => effects)

beforeAll(loadGlassCss)

const button = (): HTMLButtonElement => must(document.querySelector<HTMLButtonElement>('#b'))
const shown = (name: string): string => must(button().querySelector<HTMLElement>(`[data-glass-${name}]`)).textContent
const labels = 'pendingLabel="Deploying" successLabel="Deployed" errorLabel="Failed, try again"'
/** The button, with these inputs too. */
const deploy = (inputs: string, fields: Record<string, unknown>, beside = ''): ReturnType<typeof render> =>
  render(
    `<button lgGlassActionButton id="b" tier="css" ${inputs.includes('label]') ? '' : 'label="Deploy"'} ${inputs}></button>${beside}`,
    [GlassActionButton],
    fields,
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
    await deploy(`[action]="work" ${labels}`, { work: action.work })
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

  it('goes back to idle on a failure, says errorLabel, and gives the error to actionError', async () => {
    const failed = vi.fn<(error: unknown) => void>()
    const wrong = new Error('no')
    const fail = (): never => {
      throw wrong
    }
    await deploy(`[action]="fail" (actionError)="failed($event)" ${labels}`, { fail, failed })
    button().click()
    await expect.poll(() => failed.mock.calls).toEqual([[wrong]])
    expect(button().dataset['state']).toBe('idle')
    expect(shown('text')).toBe('Failed, try again')
  })

  it('keeps its state as its owner changes its labels, and says them', async () => {
    const action = pending()
    const label = signal('Deploy')
    const waiting = signal('Deploying')
    const fixture = await deploy('[label]="label()" [action]="work" [pendingLabel]="waiting()"', {
      work: action.work,
      label,
      waiting,
    })
    button().click()
    waiting.set('Still deploying')
    label.set('Ship')
    await fixture.whenStable()
    expect(button().dataset['state']).toBe('pending')
    expect(button().dataset['glassDroplet']).toBe('merged')
    expect(shown('text')).toBe('Still deploying')
    expect(shown('name')).toBe('Ship')
  })

  it('keeps what it says when its glass is made again', async () => {
    const label = signal('Send 2 files')
    const size = signal('sm')
    const fixture = await deploy('[label]="label()" [size]="size()" [action]="nothing"', { nothing, label, size })
    label.set('Send 3 files')
    await fixture.whenStable()
    expect(shown('text')).toBe('Send 3 files')
    size.set('lg')
    await fixture.whenStable()
    expect(button().dataset['glassSize']).toBe('lg')
    expect([shown('text'), shown('name')]).toEqual(['Send 3 files', 'Send 3 files'])
  })

  it('runs the action it was given last', async () => {
    const first = vi.fn<() => void>()
    const last = vi.fn<() => void>()
    const action = signal(first)
    const fixture = await deploy('[action]="action()"', { action })
    action.set(last)
    await fixture.whenStable()
    button().click()
    expect(first).not.toHaveBeenCalled()
    expect(last).toHaveBeenCalledTimes(1)
  })

  it('drops the result of an action that a new resetKey has cut off', async () => {
    const action = pending()
    const key = signal(0)
    const fixture = await deploy(`[action]="work" [resetKey]="key()" ${labels}`, { work: action.work, key })
    button().click()
    expect(button().dataset['state']).toBe('pending')
    key.set(1)
    await fixture.whenStable()
    expect(button().dataset['state']).toBe('idle')
    action.resolve()
    await frames(5)
    expect(button().dataset['state']).toBe('idle')
    expect(shown('text')).toBe('Deploy')
  })

  it('goes back to idle by itself after a success with resetAfter', async () => {
    await deploy(`[action]="nothing" resetAfter="150" ${labels}`, { nothing })
    button().click()
    await expect.poll(() => button().dataset['state']).toBe('success')
    await expect.poll(() => button().dataset['state']).toBe('idle')
  })

  it('does nothing while disabled, nor for a result that comes after it was destroyed', async () => {
    const action = pending()
    const disabled = signal(true)
    const fixture = await deploy('[action]="work" [disabled]="disabled()"', { work: action.work, disabled })
    const b = button()
    b.click()
    expect(action.calls()).toBe(0)
    disabled.set(false)
    await fixture.whenStable()
    b.click()
    fixture.destroy()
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

  it('has the new page on the page by the time its change returns, and again once its promise settles', async () => {
    const page = signal('old')
    const action = pending()
    const change = async (): Promise<void> => {
      page.set('new')
      await Promise.resolve()
      page.set('newer')
    }
    await deploy(
      '[action]="work" [sweep]="{ change }"',
      { work: action.work, page, change },
      '<p id="page">{{ page() }}</p>',
    )
    button().click()
    await expect.poll(() => effects.sweepPage.mock.calls.length).toBe(1)
    action.resolve()
    await frames()
    expect(button().dataset['state']).toBe('pending')
    const { change: turn } = must(effects.sweepPage.mock.lastCall)[0]
    const turned = turn()
    expect(document.querySelector('#page')?.textContent).toBe('new')
    await turned
    expect(document.querySelector('#page')?.textContent).toBe('newer')
    expect(button().dataset['state']).toBe('success')
  })

  it('is the band alone with a bare sweep, and asks for no page effect without it', async () => {
    const sweep = signal<boolean | ''>(false)
    const fixture = await deploy('[action]="nothing" [sweep]="sweep()" resetAfter="1"', { nothing, sweep })
    button().click()
    await expect.poll(() => button().dataset['state']).toBe('success')
    expect(effects.sweepPage).not.toHaveBeenCalled()
    await expect.poll(() => button().dataset['state']).toBe('idle')
    sweep.set('')
    await fixture.whenStable()
    button().click()
    await expect.poll(() => effects.sweepPage.mock.calls.length).toBe(1)
  })
})
