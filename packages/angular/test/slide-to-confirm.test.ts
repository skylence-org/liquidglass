import { signal } from '@angular/core'
import { GlassSlideToConfirm } from '@skylence-ai/liquidglass-angular'
import { beforeAll, describe, expect, it, vi } from 'vite-plus/test'

import { loadGlassCss, must, render } from './helpers.ts'

beforeAll(loadGlassCss)

const slide = (): HTMLElement => must(document.querySelector<HTMLElement>('[data-glass-slide-confirm]'))
const input = (): HTMLInputElement => must(slide().querySelector('input'))
const part = (name: string): HTMLElement => must(slide().querySelector<HTMLElement>(`[data-glass-slide="${name}"]`))
const state = (): string | undefined => slide().dataset['state']
/** The thumb's spring runs on the page's own frames, which a loaded machine draws slowly. */
const PATIENT = { timeout: 10_000 }

/** A pointer on the thumb, moved past the end of the track in steps, and let go. */
function drag(): void {
  const box = slide().getBoundingClientRect()
  const at = (x: number): PointerEventInit => ({
    clientX: box.left + x,
    clientY: box.top + box.height / 2,
    pointerId: 7,
    pointerType: 'mouse',
    bubbles: true,
  })
  slide().dispatchEvent(new PointerEvent('pointerdown', { ...at(24), button: 0 }))
  for (let i = 1; i <= 6; i++) slide().dispatchEvent(new PointerEvent('pointermove', at(24 + (box.width * i) / 6)))
  slide().dispatchEvent(new PointerEvent('pointerup', at(24 + box.width)))
}

const ignore = (): void => {}
const sliding = (inputs = '', fields: Record<string, unknown> = {}): ReturnType<typeof render> =>
  render(
    `<ng-template #dollar><b>$</b></ng-template>
      <div style="width:300px">
        @if (there()) {<div lgGlassSlideToConfirm [hint]="false" ${inputs.includes('tier') ? '' : 'tier="css"'}
          ${inputs.includes('label]') ? '' : 'label="Slide to pay"'}
          ${inputs.includes('[confirm]') ? '' : '[confirm]="ignore"'} ${inputs}></div>}
      </div>`,
    [GlassSlideToConfirm],
    { ignore, there: signal(true), ...fields },
  )

describe('GlassSlideToConfirm', () => {
  it('runs confirm at the end of the track, pending until its promise settles', async () => {
    const settle = { done: ignore }
    const confirm = vi.fn<() => Promise<void>>(
      () =>
        new Promise((resolve) => {
          settle.done = resolve
        }),
    )
    await sliding('[confirm]="confirm" pendingLabel="Sending" successLabel="Sent"', { confirm })
    expect(input().getAttribute('aria-label')).toBe('Slide to pay')
    // How far along it is, which pullPage follows, is on the element.
    expect(slide().dataset['glassValue']).toBe('0')
    drag()
    await expect.poll(state, PATIENT).toBe('pending')
    expect(slide().dataset['glassValue']).toBe('100')
    expect(part('live').textContent).toBe('Sending')
    settle.done()
    await expect.poll(state, PATIENT).toBe('success')
    expect(part('live').textContent).toBe('Sent')
    expect(confirm).toHaveBeenCalledTimes(1)
  })

  it('calls the latest confirm, tells a failure, and is not made again for either', async () => {
    const seen: unknown[] = []
    const wrong = new Error('no')
    const failing = (now: number) => (): void => {
      seen.push(now)
      throw wrong
    }
    const confirm = signal(failing(1))
    const failed = (error: unknown): void => void seen.push(error)
    const fixture = await sliding('[confirm]="confirm()" (confirmError)="failed($event)"', { confirm, failed })
    const before = input()
    confirm.set(failing(2))
    await fixture.whenStable()
    expect(input()).toBe(before)
    drag()
    await expect.poll(() => seen, PATIENT).toEqual([2, wrong])
  })

  it('follows its instruction, disabled, colour and mirror, on the same glass', async () => {
    const color = signal<string | undefined>('#ff0000')
    const mirror = signal<boolean | undefined>(true)
    const disabled = signal(false)
    const label = signal('Slide to pay')
    const fixture = await sliding('[label]="label()" [color]="color()" [mirror]="mirror()" [disabled]="disabled()"', {
      label,
      color,
      mirror,
      disabled,
    })
    const before = input()
    expect(slide().style.getPropertyValue('--glass-slide-color')).toBe('#ff0000')
    expect(slide().dataset['mirror']).toBe('')
    color.set(undefined)
    mirror.set(undefined)
    disabled.set(true)
    label.set('Slide to send')
    await fixture.whenStable()
    expect(slide().style.getPropertyValue('--glass-slide-color')).toBe('')
    expect(slide().dataset['mirror']).toBeUndefined()
    expect(part('copy').textContent).toBe('Slide to send')
    expect([input().disabled, input().getAttribute('aria-label')]).toEqual([true, 'Slide to send'])
    expect(input()).toBe(before)
  })

  it('puts an icon of yours in the thumb, and keeps it when its glass is made again', async () => {
    const size = signal('md')
    const fixture = await sliding('[icon]="dollar" [size]="size()"', { size })
    expect(part('glyph').querySelector('b')?.textContent).toBe('$')
    expect(input().getAttribute('aria-label')).toBe('Slide to pay')
    size.set('lg')
    await fixture.whenStable()
    expect(slide().dataset['glassSize']).toBe('lg')
    expect(part('glyph').querySelector('b')?.textContent).toBe('$')
    expect(slide().querySelectorAll('input')).toHaveLength(1)
  })

  it('puts its element back as it was when it is destroyed', async () => {
    const there = signal(true)
    const fixture = await sliding('[icon]="dollar"', { there })
    expect(slide().querySelector('b')).not.toBeNull()
    const was = slide()
    expect(was.querySelector('input')).not.toBeNull()
    there.set(false)
    await fixture.whenStable()
    expect(was.querySelector('input')).toBeNull()
    expect(was.dataset['glassTier']).toBeUndefined()
    expect(document.querySelector('[data-glass-slide-confirm]')).toBeNull()
  })
})
