import { afterEach, beforeAll, describe, expect, it, onTestFinished } from 'vite-plus/test'

import { GlassSelect, setGlassTempo } from '../src/index.ts'
import Stretch from './fixtures/Stretch.svelte'
import { byHand, cleanup, frames, must, render, scene, styled } from './helpers.ts'
import { reactive } from './reactive.svelte.ts'

beforeAll(async () => {
  await styled()
  // (The same motion in half the frames: every one is a draw, and CI draws in software.)
  setGlassTempo('quick')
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
const growing = (): string | undefined => get('[data-glass-popup]').dataset['glassGrowing']
/** The button (or its whole group) takes the pull of the neck. */
const swaying = (selector: string): boolean => 'glassSwaying' in get(selector).dataset

const roles = [
  { value: 'admin', label: 'Admin' },
  { value: 'editor', label: 'Editor' },
]

describe('a list out of a button with drawn glass', () => {
  it('swells out of it on a neck, rests beside it, and goes back into it', async () => {
    render(Stretch, { backdrop: scene() })
    await frames(2)
    const hand = await drawn('#b')
    get('#b').click()
    await expect.poll(growing).toBe('stretch')
    hand.step(3)
    expect(swaying('#b')).toBe(true)
    hand.step(200)
    expect(growing()).toBeUndefined()
    expect(swaying('#b')).toBe(false)
    expect(get('[data-glass-popup]').dataset['glassTier']).toBe('webgl2')
    get('#b').click()
    await expect.poll(growing).toBe('stretch')
    hand.step(3)
    expect(swaying('#b')).toBe(true)
    hand.step(200)
    expect(growing()).toBeUndefined()
    expect(swaying('#b')).toBe(false)
    await expect.poll(() => getComputedStyle(get('[data-glass-popup]')).display).toBe('none')
  })

  it('swells out of the whole group from an item of it, opened by its owner', async () => {
    const props = reactive({ backdrop: scene(), grouped: true, open: false })
    render(Stretch, props)
    await frames(2)
    const hand = await drawn('#g')
    props.open = true
    await expect.poll(growing).toBe('stretch')
    hand.step(3)
    expect(swaying('#g')).toBe(true)
    hand.step(200)
    expect(growing()).toBeUndefined()
    expect(swaying('#g')).toBe(false)
    props.open = false
    await expect.poll(growing).toBe('stretch')
    hand.step(3)
    expect(swaying('#g')).toBe(true)
    hand.step(200)
    expect(growing()).toBeUndefined()
    expect(swaying('#g')).toBe(false)
  })

  it('swells out of a trigger that was mounted again', async () => {
    const props = reactive({ backdrop: scene(), id: 'one' })
    render(Stretch, props)
    await frames(2)
    props.id = 'two'
    await frames(2)
    const hand = await drawn('#two')
    get('#two').click()
    await expect.poll(growing).toBe('stretch')
    hand.step(3)
    expect(swaying('#two')).toBe(true)
    hand.step(200)
    expect(growing()).toBeUndefined()
    expect(swaying('#two')).toBe(false)
  })

  it('a GlassSelect: its list swells out of the control', async () => {
    render(GlassSelect, { label: 'Role', options: roles, backdrop: scene() })
    await frames(2)
    const control = '[data-glass-select-trigger]'
    const hand = await drawn(control)
    get(control).click()
    await expect.poll(growing).toBe('stretch')
    hand.step(3)
    expect(swaying(control)).toBe(true)
    hand.step(200)
    expect(growing()).toBeUndefined()
    expect(swaying(control)).toBe(false)
  })
})
