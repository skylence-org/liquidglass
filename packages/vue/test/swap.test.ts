import { createSSRApp, h, nextTick, shallowRef, type VNode } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'

import { GlassButton, GlassButtonGroup, GlassButtonGroupItem, GlassSwap } from '../src/index.ts'
import { cleanup, frames, mount, unmount } from './support.ts'

/** A label in a glass button, in an item of a group and on its own; in the button it can be an element. */
const page = (label: string, whole = false): VNode[] => [
  h(GlassButton, { id: 'b', tier: 'css' }, { default: () => (whole ? h('b', label) : label), icon: () => h('svg') }),
  h(GlassButtonGroup, { tier: 'css' }, () => h(GlassButtonGroupItem, { id: 'i' }, () => label)),
  h(GlassSwap, { id: 's' }, () => label),
]

/** The letters coming in, in the element with this id; null where none are. */
const letters = (id: string): string | null =>
  document.querySelector(`#${id} glass-letters`)?.shadowRoot?.textContent ?? null
const all = (): (string | null)[] => ['b', 'i', 's'].map((id) => letters(id))
const text = (id: string): string | null | undefined => document.querySelector(`#${id}`)?.textContent

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('a label that changes', () => {
  it('comes in letter by letter over the text Vue wrote, which Vue goes on writing', async () => {
    const warned = vi.spyOn(console, 'warn')
    const now = shallowRef<[string, boolean?]>(['Share'])
    const show = async (...label: [string, boolean?]): Promise<void> => {
      now.value = label
      await nextTick()
      await Promise.resolve()
    }
    const box = await mount(() => page(...now.value))
    expect(all()).toEqual([null, null, null])
    await show('Link copied')
    expect(all()).toEqual(['Linkcopied', 'Linkcopied', 'Linkcopied'])
    expect(['b', 'i', 's'].map((id) => text(id))).toEqual(['Link copied', 'Link copied', 'Link copied'])
    // An element in its place rises as one piece, and a text after it comes in by its letters again.
    await show('Done', true)
    expect(all()).toEqual([null, 'Done', 'Done'])
    await show('Share')
    expect(all()).toEqual(['Share', 'Share', 'Share'])
    await expect.poll(all).toEqual([null, null, null])
    expect(text('b')).toBe('Share')
    // Unmounted on the way.
    await show('Go')
    unmount()
    expect(box.innerHTML).toBe('')
    expect(warned).not.toHaveBeenCalled()
  })

  it('is hydrated without a word, and nothing plays for it', async () => {
    const warned = vi.spyOn(console, 'warn')
    const failed = vi.spyOn(console, 'error')
    const box = document.createElement('div')
    box.innerHTML = await renderToString(createSSRApp({ render: () => page('Share') }))
    document.body.append(box)
    const app = createSSRApp({ render: () => page('Share') })
    app.mount(box)
    await frames()
    expect(all()).toEqual([null, null, null])
    expect(warned).not.toHaveBeenCalled()
    expect(failed).not.toHaveBeenCalled()
    app.unmount()
    box.remove()
  })
})
