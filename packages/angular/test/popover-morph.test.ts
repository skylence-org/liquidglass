import { signal } from '@angular/core'
import {
  GlassButton,
  GlassButtonGroup,
  GlassButtonGroupItem,
  GlassPopover,
  GlassPopoverContent,
  GlassPopoverClose,
  GlassPopoverTitle,
  GlassPopoverTrigger,
} from '@skylence-ai/liquidglass-angular'
import { afterEach, beforeAll, describe, expect, it, onTestFinished } from 'vite-plus/test'

import { backdrop, byHand, frames, loadGlassCss, must, removeBackdrops, render, skipDraws } from './helpers.ts'

beforeAll(async () => {
  skipDraws()
  await loadGlassCss()
})
afterEach(removeBackdrops)

const get = (selector: string): HTMLElement => must(document.querySelector<HTMLElement>(selector))
/** The glass `selector` names has drawn: from here on the frames are the test's. */
const drawn = async (selector: string): Promise<ReturnType<typeof byHand>> => {
  await expect.poll(() => get(selector).dataset['glassTier']).toBe('webgl2')
  // (A frame the page has been asked for already is its own: it runs first.)
  const own = frames()
  const hand = byHand()
  onTestFinished(() => {
    hand.stop()
  })
  await own
  return hand
}
const growing = (): boolean => 'glassGrowing' in get('[data-glass-popup]').dataset
const covered = (selector: string): boolean => 'glassCovered' in get(selector).dataset

const imports = [
  GlassButton,
  GlassButtonGroup,
  GlassButtonGroupItem,
  GlassPopover,
  GlassPopoverContent,
  GlassPopoverClose,
  GlassPopoverTitle,
  GlassPopoverTrigger,
]
const rows =
  '<div lgGlassPopoverContent over="center"><h2 lgGlassPopoverTitle>Edit</h2><button lgGlassPopoverClose>Close</button></div>'
const button =
  '<button lgGlassButton lgGlassPopoverTrigger [id]="name" [backdrop]="scene" style="position:absolute;left:20px;top:20px;width:120px;height:40px">Edit</button>'

describe('GlassPopover over a button with drawn glass', () => {
  it("is the button's glass, opened, and the button again once it is shut", async () => {
    await render(`<ng-container lgGlassPopover>${button}${rows}</ng-container>`, imports, {
      scene: backdrop(),
      name: 'b',
    })
    const hand = await drawn('#b')
    get('#b').click()
    await expect.poll(growing).toBe(true)
    expect(covered('#b')).toBe(false)
    hand.step()
    expect(growing()).toBe(false)
    expect(get('[data-glass-popup]').dataset['glassTier']).toBe('webgl2')
    expect(covered('#b')).toBe(true)
    get('#b').click()
    await expect.poll(growing).toBe(true)
    hand.step()
    expect(covered('#b')).toBe(false)
    await expect.poll(() => getComputedStyle(get('[data-glass-popup]')).display).toBe('none')
  })

  it('comes out of the whole group from an item of it, opened by its owner', async () => {
    const open = signal(false)
    await render(
      `<div lgGlassButtonGroup id="g" [backdrop]="scene" style="position:absolute;left:20px;top:20px">
        <button lgGlassButtonGroupItem>Cut</button>
        <ng-container lgGlassPopover [open]="open()">
          <button lgGlassButtonGroupItem lgGlassPopoverTrigger>More</button>${rows}
        </ng-container>
      </div>`,
      imports,
      { scene: backdrop(), open },
    )
    const hand = await drawn('#g')
    open.set(true)
    await expect.poll(growing).toBe(true)
    hand.step()
    expect(covered('#g')).toBe(true)
    open.set(false)
    await expect.poll(growing).toBe(true)
    hand.step()
    expect(covered('#g')).toBe(false)
  })

  it('comes out of a trigger that was mounted again', async () => {
    const names = signal(['one'])
    await render(
      `<ng-container lgGlassPopover>@for (name of names(); track name) {${button}}${rows}</ng-container>`,
      imports,
      { scene: backdrop(), names },
    )
    names.set(['two'])
    await frames(2)
    const hand = await drawn('#two')
    get('#two').click()
    await expect.poll(growing).toBe(true)
    hand.step()
    expect(covered('#two')).toBe(true)
  })
})
