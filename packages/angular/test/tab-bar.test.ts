import { signal } from '@angular/core'
import { GlassTabBar, GlassTabBarPanel } from '@skylence-ai/liquidglass-angular'
import { beforeAll, describe, expect, it, vi } from 'vite-plus/test'
import { userEvent } from 'vite-plus/test/browser'

import { loadGlassCss, must, render } from './helpers.ts'

beforeAll(loadGlassCss)

/** The bar's items: `sun` is the template of their icon. */
const ITEMS = `[
  { value: 'home', label: 'Home', icon: sun },
  { value: 'search', label: 'Search', icon: sun, disabled: off },
  { value: 'inbox', label: 'Inbox', icon: sun },
]`
const tab = (value: string): HTMLElement =>
  must(document.querySelector<HTMLElement>(`[role=tab][data-value="${value}"]`))
const bar = (): HTMLElement => must(document.querySelector<HTMLElement>('[data-glass-tab-bar]'))
const selected = (): string | null =>
  document.querySelector<HTMLElement>('[role=tab][aria-selected=true]')?.dataset['value'] ?? null
const panel = (): HTMLElement => must(document.querySelector<HTMLElement>('[role=tabpanel]:not([hidden])'))

/** A bar of the three items, with these inputs too, and what stands before it. */
const page = (inputs: string, fields: Record<string, unknown> = {}, before = ''): ReturnType<typeof render> =>
  render(
    `<ng-template #sun><svg data-icon="sun"></svg></ng-template>${before}
      <div lgGlassTabBar #bar aria-label="Sections" [items]="${ITEMS}" ${inputs}></div>`,
    [GlassTabBar, GlassTabBarPanel],
    { off: false, ...fields },
  )

describe('GlassTabBar', () => {
  it('uncontrolled: a click selects and says so once; the panel before the bar follows', async () => {
    const heard = vi.fn<(value: string) => void>()
    const fixture = await page(
      '(valueChange)="heard($event)"',
      { heard },
      `<div lgGlassTabBarPanel [bar]="bar" value="home">Homes</div>
        <div lgGlassTabBarPanel [bar]="bar" value="inbox">Mail</div>`,
    )
    expect(selected()).toBe('home')
    expect(panel().textContent).toBe('Homes')
    expect(panel().compareDocumentPosition(bar())).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    tab('inbox').click()
    await fixture.whenStable()
    expect(selected()).toBe('inbox')
    expect(heard).toHaveBeenCalledExactlyOnceWith('inbox')
    expect(panel().textContent).toBe('Mail')
    expect(panel().getAttribute('aria-labelledby')).toBe(tab('inbox').id)
    expect(tab('inbox').getAttribute('aria-controls')).toBe(panel().id)
    expect(tab('inbox').querySelector('[data-glass-icon] > svg')).not.toBeNull()
  })

  it('moves with the arrow keys and Home, and skips a disabled tab', async () => {
    const fixture = await page('', { off: true })
    tab('home').focus()
    await userEvent.keyboard('{ArrowRight}')
    await fixture.whenStable()
    expect(selected()).toBe('inbox')
    expect(document.activeElement).toBe(tab('inbox'))
    await userEvent.keyboard('{Home}')
    await fixture.whenStable()
    expect(selected()).toBe('home')
  })

  it('controlled: a choice is reported and nothing moves until the value does, which is not reported', async () => {
    const heard = vi.fn<(value: string) => void>()
    const value = signal('home')
    const fixture = await page('[value]="value()" (valueChange)="heard($event)"', { value, heard })
    tab('search').click()
    await fixture.whenStable()
    expect(heard.mock.calls).toEqual([['search']])
    expect(selected()).toBe('home')
    value.set('inbox')
    await fixture.whenStable()
    expect(selected()).toBe('inbox')
    expect(heard).toHaveBeenCalledTimes(1)
  })

  it('over a backdrop it draws its glass, and takes it off when it is destroyed', async () => {
    const fixture = await page(
      '[backdrop]="canvas"',
      {},
      '<canvas #canvas width="400" height="200" style="position:absolute;left:0;top:0"></canvas>',
    )
    // (The first draw waits for the machine: a software GPU takes seconds over it.)
    await expect.poll(() => bar().dataset['glassTier'], { timeout: 15_000 }).toBe('webgl2')
    const list = bar()
    fixture.destroy()
    expect(list.dataset['glassTier']).toBeUndefined()
    expect(list.querySelector('canvas, [data-glass-pill]')).toBeNull()
  }, 20_000)
})
