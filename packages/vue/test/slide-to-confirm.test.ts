import { h, shallowRef } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vite-plus/test'

import { GlassSlideToConfirm } from '../src/index.ts'
import { cleanup, frames, mount, must, styled, unmount } from './support.ts'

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
/** The icon slot with this in it, or no slot. */
const iconOf = (mark: string): (() => unknown) | undefined => (mark === '' ? undefined : () => h('b', mark))
const sliding = (props: Record<string, unknown> = {}, text = 'Slide to pay', icon?: () => unknown) =>
  h('div', { style: 'width:300px' }, [
    h(
      GlassSlideToConfirm,
      { hint: false, tier: 'css', onConfirm: ignore, ...props },
      { default: () => text, ...(icon === undefined ? {} : { icon }) },
    ),
  ])

describe('GlassSlideToConfirm', () => {
  it('is its instruction as plain text on the server', async () => {
    const html = await renderToString(sliding())
    expect(html).toContain('Slide to pay')
    expect(html).not.toContain('<input')
  })

  it('runs confirm at the end of the track, pending until its promise settles', async () => {
    const settle = { done: ignore }
    const onConfirm = vi.fn<() => Promise<void>>(
      () =>
        new Promise((resolve) => {
          settle.done = resolve
        }),
    )
    await mount(() => sliding({ onConfirm, pendingLabel: 'Sending', successLabel: 'Sent' }))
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
    expect(onConfirm).toHaveBeenCalledTimes(1)
  })

  it('calls the latest confirm, tells a failure, and is not made again for either', async () => {
    const round = shallowRef(1)
    const seen: string[] = []
    await mount(() => {
      const now = round.value
      return sliding({
        onConfirm: () => {
          seen.push(`confirm ${now}`)
          throw new Error('no')
        },
        onConfirmError: () => {
          seen.push(`error ${now}`)
        },
      })
    })
    const before = input()
    round.value = 2
    await frames(2)
    expect(input()).toBe(before)
    drag()
    await expect.poll(() => seen, PATIENT).toEqual(['confirm 2', 'error 2'])
  })

  it('follows its instruction, disabled, colour and mirror, on the same glass', async () => {
    const props = shallowRef<Record<string, unknown>>({ color: '#ff0000', mirror: true })
    const text = shallowRef('Slide to pay')
    await mount(() => sliding(props.value, text.value))
    const before = input()
    expect(slide().style.getPropertyValue('--glass-slide-color')).toBe('#ff0000')
    expect(slide().dataset['mirror']).toBe('')
    props.value = { disabled: true }
    text.value = 'Slide to send'
    await frames(2)
    expect(slide().style.getPropertyValue('--glass-slide-color')).toBe('')
    expect(slide().dataset['mirror']).toBeUndefined()
    expect(part('copy').textContent).toBe('Slide to send')
    expect([input().disabled, input().getAttribute('aria-label')]).toEqual([true, 'Slide to send'])
    expect(input()).toBe(before)
  })

  it('puts an icon of yours in the thumb, and takes it on and off while mounted', async () => {
    const mark = shallowRef('')
    await mount(() => sliding({}, 'Slide', iconOf(mark.value)))
    expect(slide().querySelector('[data-glass-slide="glyph"] b')).toBeNull()
    mark.value = '$'
    await frames(2)
    expect(part('glyph').querySelector('b')?.textContent).toBe('$')
    expect(input().getAttribute('aria-label')).toBe('Slide')
    mark.value = '€'
    await frames(2)
    expect(part('glyph').querySelector('b')?.textContent).toBe('€')
    mark.value = ''
    await frames(2)
    expect(document.querySelectorAll('[data-glass-slide-confirm]')).toHaveLength(1)
    expect(slide().querySelector('b')).toBeNull()
  })

  it('puts its element back as it was when it is unmounted', async () => {
    await mount(() => sliding())
    const was = slide()
    expect(was.querySelector('input')).not.toBeNull()
    unmount()
    expect(was.querySelector('input')).toBeNull()
    expect(was.dataset['glassTier']).toBeUndefined()
    expect(document.querySelector('[data-glass-slide-confirm]')).toBeNull()
  })
})
