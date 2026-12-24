import { createSignal, Show, type JSX } from 'solid-js'
import { afterEach, describe, expect, it } from 'vite-plus/test'

import { GlassButton, GlassButtonGroup, GlassButtonGroupItem, GlassSwap } from '../src/index.ts'
import { cleanup, mount, unmount } from './helpers.ts'

/** A label in a glass button, in an item of a group and on its own; in the button it can be an element. */
const Page = (props: { label: string; whole: boolean }): JSX.Element => (
  <>
    <GlassButton id="b" tier="css" icon={<svg />}>
      <Show when={props.whole} fallback={props.label}>
        <b>{props.label}</b>
      </Show>
    </GlassButton>
    <GlassButtonGroup tier="css">
      <GlassButtonGroupItem id="i">{props.label}</GlassButtonGroupItem>
    </GlassButtonGroup>
    <GlassSwap id="s">{props.label}</GlassSwap>
  </>
)

/** The letters coming in, in the element with this id; null where none are. */
const letters = (id: string): string | null =>
  document.querySelector(`#${id} glass-letters`)?.shadowRoot?.textContent ?? null
const all = (): (string | null)[] => ['b', 'i', 's'].map((id) => letters(id))
const text = (id: string): string | null | undefined => document.querySelector(`#${id}`)?.textContent

afterEach(cleanup)

describe('a label that changes', () => {
  it('comes in letter by letter over the text Solid wrote, which Solid goes on writing', async () => {
    const [now, set] = createSignal({ label: 'Share', whole: false })
    const show = async (label: string, whole = false): Promise<void> => {
      set({ label, whole })
      await Promise.resolve()
    }
    const box = await mount(() => <Page {...now()} />)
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
  })
})
