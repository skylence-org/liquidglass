import { h, shallowRef, type VNode } from 'vue'
import { afterEach, beforeAll, describe, expect, it, onTestFinished } from 'vite-plus/test'

import {
  GlassButtonGroup,
  GlassButtonGroupItem,
  GlassPopover,
  GlassPopoverContent,
  GlassPopoverClose,
  GlassPopoverTitle,
  GlassPopoverTrigger,
} from '../src/index.ts'
import { backdrop, byHand, cleanup, frames, mount, must, skipDraws, styled } from './support.ts'

beforeAll(async () => {
  skipDraws()
  await styled()
})
afterEach(cleanup)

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

const style = 'position:absolute;left:20px;top:20px;width:120px;height:40px'
const rows = (): VNode =>
  h(GlassPopoverContent, { over: 'center' }, () => [
    h(GlassPopoverTitle, null, () => 'Edit'),
    h(GlassPopoverClose, null, () => 'Close'),
  ])
const popover = (id: string, scene: HTMLCanvasElement): VNode =>
  h(GlassPopover, null, () => [h(GlassPopoverTrigger, { key: id, id, backdrop: scene, style }, () => 'Edit'), rows()])

describe('GlassPopover over a button with drawn glass', () => {
  it("is the button's glass, opened, and the button again once it is shut", async () => {
    const scene = backdrop()
    await mount(() => popover('b', scene))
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
    const scene = backdrop()
    const open = shallowRef(false)
    await mount(() =>
      h(GlassButtonGroup, { id: 'g', backdrop: scene, style: 'position:absolute;left:20px;top:20px' }, () => [
        h(GlassButtonGroupItem, null, () => 'Cut'),
        h(GlassPopover, { open: open.value }, () => [
          h(GlassPopoverTrigger, { asChild: true }, () => h(GlassButtonGroupItem, null, () => 'More')),
          rows(),
        ]),
      ]),
    )
    const hand = await drawn('#g')
    open.value = true
    await expect.poll(growing).toBe(true)
    hand.step()
    expect(covered('#g')).toBe(true)
    open.value = false
    await expect.poll(growing).toBe(true)
    hand.step()
    expect(covered('#g')).toBe(false)
  })

  it('comes out of a trigger that was mounted again', async () => {
    const scene = backdrop()
    const id = shallowRef('one')
    await mount(() => popover(id.value, scene))
    id.value = 'two'
    await frames(2)
    const hand = await drawn('#two')
    get('#two').click()
    await expect.poll(growing).toBe(true)
    hand.step()
    expect(covered('#two')).toBe(true)
  })
})
