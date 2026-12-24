import { signal } from '@angular/core'
import { GlassButton, GlassButtonGroup, GlassButtonGroupItem, GlassSwap } from '@skylence-ai/liquidglass-angular'
import { describe, expect, it } from 'vite-plus/test'

import { render } from './helpers.ts'

/** The letters coming in, in the element with this id; null where none are. */
const letters = (id: string): string | null =>
  document.querySelector(`#${id} glass-letters`)?.shadowRoot?.textContent ?? null
const all = (): (string | null)[] => ['b', 'i', 's'].map((id) => letters(id))
const text = (id: string): string | null | undefined => document.querySelector(`#${id}`)?.textContent

describe('a label that changes', () => {
  it('comes in letter by letter over the text Angular wrote, which Angular goes on writing', async () => {
    const label = signal('Share')
    const whole = signal(false)
    const fixture = await render(
      `<button lgGlassButton id="b" tier="css"><svg lgIcon></svg>@if (whole()) {<b>{{ label() }}</b>} @else {{{ label() }}}</button>
      <div lgGlassButtonGroup tier="css"><button lgGlassButtonGroupItem id="i">{{ label() }}</button></div>
      <span lgGlassSwap id="s">{{ label() }}</span>`,
      [GlassButton, GlassButtonGroup, GlassButtonGroupItem, GlassSwap],
      { label, whole },
    )
    const show = async (next: string, element = false): Promise<void> => {
      label.set(next)
      whole.set(element)
      fixture.detectChanges()
      await Promise.resolve()
    }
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
    fixture.destroy()
    await expect.poll(() => document.querySelector('glass-letters')).toBeNull()
  })
})
