import type { ReactElement } from 'react'
import { flushSync } from 'react-dom'
import { createRoot, hydrateRoot, type Root } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'

import { GlassButtonGroup, GlassButtonGroupItem } from './button-group.tsx'
import { GlassButton } from './button.tsx'
import { GlassSwap } from './swap.tsx'
import { frames } from './test-helpers.ts'

/** A label in a glass button, in an item of a group and on its own; in the button it can be an element. */
const page = (label: string, whole = false): ReactElement => (
  <>
    <GlassButton id="b" tier="css" icon={<svg />}>
      {whole ? <b>{label}</b> : label}
    </GlassButton>
    <GlassButtonGroup tier="css">
      <GlassButtonGroupItem id="i">{label}</GlassButtonGroupItem>
    </GlassButtonGroup>
    <GlassSwap id="s">{label}</GlassSwap>
  </>
)

/** The letters coming in, in the element with this id; null where none are. */
const letters = (id: string): string | null =>
  document.querySelector(`#${id} glass-letters`)?.shadowRoot?.textContent ?? null
const all = (): (string | null)[] => ['b', 'i', 's'].map((id) => letters(id))
const text = (id: string): string | null | undefined => document.querySelector(`#${id}`)?.textContent

let root: Root | null = null
const box = document.createElement('div')

/** Renders it, and lets what watches the page see it. */
async function show(node: ReactElement): Promise<void> {
  flushSync(() => root?.render(node))
  await Promise.resolve()
}

afterEach(() => {
  root?.unmount()
  root = null
  box.remove()
  vi.restoreAllMocks()
})

describe('a label that changes', () => {
  it('comes in letter by letter over the text React wrote, which React goes on writing', async () => {
    const failed = vi.spyOn(console, 'error')
    document.body.append(box)
    root = createRoot(box)
    await show(page('Share'))
    await frames()
    expect(all()).toEqual([null, null, null])
    await show(page('Link copied'))
    expect(all()).toEqual(['Linkcopied', 'Linkcopied', 'Linkcopied'])
    expect(['b', 'i', 's'].map((id) => text(id))).toEqual(['Link copied', 'Link copied', 'Link copied'])
    // An element in its place rises as one piece, and a text after it comes in by its letters again.
    await show(page('Done', true))
    expect(all()).toEqual([null, 'Done', 'Done'])
    await show(page('Share'))
    expect(all()).toEqual(['Share', 'Share', 'Share'])
    await expect.poll(all).toEqual([null, null, null])
    expect(document.querySelector('#b')?.innerHTML).toBe('Share<svg></svg>')
    // Unmounted on the way.
    await show(page('Go'))
    root.unmount()
    root = null
    expect(box.innerHTML).toBe('')
    expect(failed).not.toHaveBeenCalled()
  })

  it('is hydrated without a word, and nothing plays for it', async () => {
    const failed = vi.spyOn(console, 'error')
    box.innerHTML = renderToString(page('Share'))
    document.body.append(box)
    root = hydrateRoot(box, page('Share'))
    await expect.poll(() => document.querySelector<HTMLElement>('#b')?.dataset['glassTier']).toBe('css')
    expect(all()).toEqual([null, null, null])
    expect(failed).not.toHaveBeenCalled()
  })
})
