import { afterEach, beforeAll, describe, expect, it, vi } from 'vite-plus/test'

import { createRawSnippet, type Snippet } from 'svelte'

import { GlassSlideToConfirm, type GlassSlideToConfirmProps } from '../src/index.ts'
import { cleanup, frames, must, promised, render, styled } from './helpers.ts'
import { reactive } from './reactive.svelte.ts'

beforeAll(async () => {
  await styled()
})
afterEach(cleanup)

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
const iconOf = (mark: string): Snippet => createRawSnippet(() => ({ render: () => `<b>${mark}</b>` }))
const base: GlassSlideToConfirmProps = { hint: false, tier: 'css', label: 'Slide to pay', onConfirm: ignore }
const show = async (props: GlassSlideToConfirmProps): Promise<void> => {
  render(GlassSlideToConfirm, props).style.width = '300px'
  await frames(2)
}

describe('GlassSlideToConfirm', () => {
  it('runs onConfirm at the end of the track, pending until its promise settles', async () => {
    const { promise, resolve } = promised()
    const onConfirm = vi.fn<() => Promise<void>>(() => promise)
    await show({ ...base, onConfirm, pendingLabel: 'Sending', successLabel: 'Sent' })
    expect(input().getAttribute('aria-label')).toBe('Slide to pay')
    // How far along it is, which pullPage follows, is on the element.
    expect(slide().dataset['glassValue']).toBe('0')
    drag()
    await expect.poll(state, PATIENT).toBe('pending')
    expect(slide().dataset['glassValue']).toBe('100')
    expect(part('live').textContent).toBe('Sending')
    resolve()
    await expect.poll(state, PATIENT).toBe('success')
    expect(part('live').textContent).toBe('Sent')
    expect(onConfirm).toHaveBeenCalledTimes(1)
  }, 25_000)

  it('calls the latest onConfirm, tells a failure, and is not made again for either', async () => {
    const seen: string[] = []
    const props = reactive<GlassSlideToConfirmProps>({ ...base, onConfirm: () => seen.push('confirm 1') })
    await show(props)
    const before = input()
    props.onConfirm = () => {
      seen.push('confirm 2')
      throw new Error('no')
    }
    props.onConfirmError = () => {
      seen.push('error 2')
    }
    await frames(2)
    expect(input()).toBe(before)
    drag()
    await expect.poll(() => seen, PATIENT).toEqual(['confirm 2', 'error 2'])
  }, 15_000)

  it('follows its label, disabled, colour and mirror, on the same glass', async () => {
    const props = reactive<GlassSlideToConfirmProps>({ ...base, color: '#ff0000', mirror: true, style: 'margin: 3px' })
    await show(props)
    const before = input()
    expect(slide().style.getPropertyValue('--glass-slide-color')).toBe('#ff0000')
    expect(slide().dataset['mirror']).toBe('')
    Object.assign(props, { color: undefined, mirror: undefined, disabled: true, label: 'Slide to send' })
    await frames(2)
    expect(slide().style.getPropertyValue('--glass-slide-color')).toBe('')
    expect(slide().style.margin).toBe('3px')
    expect(slide().dataset['mirror']).toBeUndefined()
    expect(part('copy').textContent).toBe('Slide to send')
    expect([input().disabled, input().getAttribute('aria-label')]).toEqual([true, 'Slide to send'])
    expect(input()).toBe(before)
  })

  it('is made again for another size, still saying its label', async () => {
    const props = reactive<GlassSlideToConfirmProps>({ ...base, size: 'sm' })
    await show(props)
    props.size = 'xl'
    await frames(2)
    expect(slide().dataset['glassSize']).toBe('xl')
    expect(slide().querySelectorAll('input')).toHaveLength(1)
    expect(part('copy').textContent).toBe('Slide to pay')
  })

  it('puts an icon of yours in the thumb, and takes it on and off while mounted', async () => {
    const props = reactive<GlassSlideToConfirmProps>({ ...base, icon: undefined })
    await show(props)
    expect(slide().querySelector('[data-glass-slide="glyph"] b')).toBeNull()
    props.icon = iconOf('$')
    await frames(2)
    expect(part('glyph').querySelector('b')?.textContent).toBe('$')
    expect(input().getAttribute('aria-label')).toBe('Slide to pay')
    props.icon = iconOf('€')
    await frames(2)
    expect(part('glyph').querySelector('b')?.textContent).toBe('€')
    props.icon = undefined
    await frames(2)
    expect(document.querySelectorAll('[data-glass-slide-confirm]')).toHaveLength(1)
    expect(slide().querySelector('b')).toBeNull()
  })

  it('puts its element back as it was when it is unmounted', async () => {
    await show(base)
    const was = slide()
    expect(was.querySelector('input')).not.toBeNull()
    await cleanup()
    expect(was.querySelector('input')).toBeNull()
    expect(was.dataset['glassTier']).toBeUndefined()
    expect(document.querySelector('[data-glass-slide-confirm]')).toBeNull()
  })
})
