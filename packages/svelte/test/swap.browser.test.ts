import { flushSync } from 'svelte'
import { afterEach, describe, expect, it } from 'vite-plus/test'

import Swap from './fixtures/Swap.svelte'
import { cleanup, frames, render } from './helpers.ts'
import { reactive } from './reactive.svelte.ts'

/** The letters coming in, in the element with this id; null where none are. */
const letters = (id: string): string | null =>
  document.querySelector(`#${id} glass-letters`)?.shadowRoot?.textContent ?? null
const all = (): (string | null)[] => ['b', 'i', 's'].map((id) => letters(id))
const text = (id: string): string | null | undefined => document.querySelector(`#${id}`)?.textContent

afterEach(cleanup)

describe('a label that changes', () => {
  it('comes in letter by letter over the text Svelte wrote, which Svelte goes on writing', async () => {
    const props = reactive({ label: 'Share', whole: false })
    const show = async (label: string, whole = false): Promise<void> => {
      Object.assign(props, { label, whole })
      flushSync()
      await Promise.resolve()
    }
    render(Swap, props)
    await frames(2)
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
    await cleanup()
    expect(document.querySelector('#b, #s, glass-letters')).toBeNull()
  })
})
