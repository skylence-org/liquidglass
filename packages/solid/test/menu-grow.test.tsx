import { createSignal, For, type JSX } from 'solid-js'
import { afterEach, beforeAll, describe, expect, it, onTestFinished } from 'vite-plus/test'

import {
  GlassButtonGroup,
  GlassButtonGroupItem,
  GlassMenu,
  GlassMenuContent,
  GlassMenuItem,
  GlassMenuTrigger,
} from '../src/index.ts'
import { byHand, cleanup, frames, loadGlassCss, mount, must, scene, skipDraws } from './helpers.ts'

beforeAll(async () => {
  skipDraws()
  await loadGlassCss()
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

const place = 'position:absolute;left:20px;top:20px;width:120px;height:40px'
const Rows = (): JSX.Element => (
  <GlassMenuContent>
    <GlassMenuItem>Copy</GlassMenuItem>
    <GlassMenuItem>Paste</GlassMenuItem>
  </GlassMenuContent>
)
/** A menu, its trigger made anew for each id. */
const Menu = (props: { id: string; backdrop: HTMLCanvasElement }): JSX.Element => (
  <GlassMenu>
    <For each={[props.id]}>
      {(id) => (
        <GlassMenuTrigger id={id} backdrop={props.backdrop} style={place}>
          Edit
        </GlassMenuTrigger>
      )}
    </For>
    <Rows />
  </GlassMenu>
)

describe('GlassMenu out of a button with drawn glass', () => {
  it("grows out of it, drawn from the button's picture, and goes back into it", async () => {
    const backdrop = scene('#00ff00')
    await mount(() => <Menu id="b" backdrop={backdrop} />)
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

  it('grows out of the whole group from an item of it, opened by its owner', async () => {
    const backdrop = scene('#00ff00')
    const [open, setOpen] = createSignal(false)
    await mount(() => (
      <GlassButtonGroup id="g" backdrop={backdrop} style="position:absolute;left:20px;top:20px">
        <GlassButtonGroupItem>Cut</GlassButtonGroupItem>
        <GlassMenu open={open()}>
          <GlassMenuTrigger as={GlassButtonGroupItem}>More</GlassMenuTrigger>
          <Rows />
        </GlassMenu>
      </GlassButtonGroup>
    ))
    const hand = await drawn('#g')
    setOpen(true)
    await expect.poll(growing).toBe(true)
    hand.step()
    expect(covered('#g')).toBe(true)
    setOpen(false)
    await expect.poll(growing).toBe(true)
    hand.step()
    expect(covered('#g')).toBe(false)
  })

  it('grows out of a trigger that was mounted again', async () => {
    const backdrop = scene('#00ff00')
    const [id, setId] = createSignal('one')
    await mount(() => <Menu id={id()} backdrop={backdrop} />)
    setId('two')
    await frames(2)
    const hand = await drawn('#two')
    get('#two').click()
    await expect.poll(growing).toBe(true)
    hand.step()
    expect(covered('#two')).toBe(true)
  })
})
