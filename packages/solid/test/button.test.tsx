import { createSignal } from 'solid-js'
import { hydrate } from 'solid-js/web'
import { commands } from 'vite-plus/test/browser'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vite-plus/test'

import { GlassButton } from '../src/button.tsx'
import { useGlass } from '../src/use-glass.ts'
import { byHand, cleanup, forget, frames, given, loadGlassCss, mount, scene } from './helpers.ts'

type Server = {
  renderServer: (component: 'GlassButton', props: Record<string, unknown>, text: string) => Promise<string>
}

beforeAll(loadGlassCss)
afterEach(() => {
  cleanup()
  forget()
})
afterAll(() => {
  document.body.style.fontFamily = ''
})

const button = (): HTMLButtonElement => {
  const found = document.querySelector<HTMLButtonElement>('#b')
  if (found === null) throw new Error('no button')
  return found
}

/** Waits until the button is drawn on the webgl2 tier (the first glass of a page sets WebGL up, which takes a while). */
async function drawn(): Promise<void> {
  await expect.poll(() => button().dataset['glassTier']).toBe('webgl2')
  expect(button().dataset['glassTier']).toBe('webgl2')
}

const place = { position: 'absolute', left: '20px', top: '40px' } as const

describe('GlassButton', () => {
  it('renders a button of type button that is the glass, on the server and never with a tier', async () => {
    const { renderServer } = commands as unknown as Server
    const html = await renderServer('GlassButton', { size: 'xl' }, 'Play')
    const host = document.createElement('div')
    host.innerHTML = html
    const found = host.querySelector('button')
    expect(found?.getAttributeNames().filter((name) => name !== 'data-hk')).toEqual([
      'data-glass',
      'data-glass-button',
      'data-glass-size',
      'type',
    ])
    expect(found?.dataset['glassSize']).toBe('xl')
    expect(found?.type).toBe('button')
    expect(found?.textContent).toBe('Play')
    expect(html).not.toContain('data-glass-tier')
    expect(await renderServer('GlassButton', { material: 'tinted' }, 'Save')).toContain('data-glass-material="tinted"')
  })

  it('tinted, draws in its own background colour with no backdrop, and hides its own fill', async () => {
    const look = { ...place, 'background-color': '#3b82f6', color: '#fff' }
    await mount(() => (
      <GlassButton id="b" material="tinted" style={look}>
        Save
      </GlassButton>
    ))
    await drawn()
    const b = button()
    expect(b.dataset['glassMaterial']).toBe('tinted')
    expect(b.dataset['glassTone']).toBeUndefined()
    expect(b.querySelector('canvas')).not.toBeNull()
    const s = getComputedStyle(b)
    expect(s.backgroundColor).toBe('rgba(0, 0, 0, 0)')
    expect(s.borderTopWidth).toBe('0px')
    // uBlobLook carries the glass's own colour (and a saturation of 1).
    await expect.poll(() => given['uBlobLook']?.map((v) => Math.round(v * 255))).toEqual([59, 130, 246, 255])
  })

  it('follows a pointer that holds it and drags away, and swings back when let go', async () => {
    const backdrop = scene('#00ff00')
    await mount(() => (
      <GlassButton id="b" backdrop={backdrop} style={place}>
        Play
      </GlassButton>
    ))
    await drawn()
    const b = button()
    const { right, top, height } = b.getBoundingClientRect()
    const at = { clientX: right - 4, clientY: top + height / 2, bubbles: true, button: 0, pointerId: 7 }
    b.dispatchEvent(new PointerEvent('pointerdown', { ...at, pointerType: 'mouse' }))
    b.dispatchEvent(new PointerEvent('pointermove', { ...at, clientX: right + 36, pointerType: 'mouse' }))
    await expect.poll(() => Number(b.style.translate.split('px')[0])).toBeGreaterThan(2)
    // Stretched along the pull: wider than it is tall.
    const [sx = 1, sy = 1] = b.style.scale.split(' ').map(Number)
    expect(sx).toBeGreaterThan(sy)
    b.dispatchEvent(new PointerEvent('pointerup', { ...at, clientX: right + 36, pointerType: 'mouse' }))
    await expect.poll(() => b.style.translate, { timeout: 6000 }).toBe('')
  })

  it('stays in its place with pull={false}', async () => {
    const backdrop = scene('#00ff00')
    await mount(() => (
      <GlassButton id="b" backdrop={backdrop} pull={false} style={place}>
        Play
      </GlassButton>
    ))
    await drawn()
    const b = button()
    const { right, top, height } = b.getBoundingClientRect()
    const at = { clientX: right - 4, clientY: top + height / 2, bubbles: true, button: 0, pointerId: 7 }
    b.dispatchEvent(new PointerEvent('pointerdown', { ...at, pointerType: 'mouse' }))
    b.dispatchEvent(new PointerEvent('pointermove', { ...at, clientX: right + 36, pointerType: 'mouse' }))
    await frames(20)
    expect(b.style.translate).toBe('')
    b.dispatchEvent(new PointerEvent('pointerup', { ...at, clientX: right + 36, pointerType: 'mouse' }))
  })

  it('hydrates the server markup, then adds the tier', async () => {
    const markup = await (commands as unknown as Server).renderServer('GlassButton', { id: 'b' }, 'Play')
    // What the hydration script of a server-rendered page sets up before the client script runs.
    Object.assign(window, { _$HY: { events: [], completed: new WeakSet(), r: {} } })
    const host = document.createElement('div')
    host.innerHTML = markup
    document.body.append(host)
    const server = host.querySelector('#b')
    const dispose = hydrate(() => <GlassButton id="b">Play</GlassButton>, host)
    await expect.poll(() => host.querySelector<HTMLElement>('#b')?.dataset['glassTier']).toBe('svg')
    // The element the server sent is the one on the page: nothing was thrown away and rebuilt.
    expect(host.querySelector('#b')).toBe(server)
    expect(button().dataset['glassTier']).toBe('svg')
    dispose()
    host.remove()
  })

  it('passes class, style, onClick, type and a ref to the button', async () => {
    let clicks = 0
    let seen: HTMLButtonElement | undefined
    await mount(() => (
      <form
        onSubmit={(event) => {
          event.preventDefault()
        }}
      >
        <GlassButton
          id="b"
          class="mine"
          style={{ width: '200px' }}
          type="submit"
          onClick={() => {
            clicks++
          }}
          ref={(node) => {
            seen = node
          }}
        >
          Save
        </GlassButton>
      </form>
    ))
    const b = button()
    expect(b.tagName).toBe('BUTTON')
    expect(b.className).toBe('mine')
    expect(b.style.width).toBe('200px')
    expect(b.type).toBe('submit')
    expect(seen).toBe(b)
    b.click()
    expect(clicks).toBe(1)
  })

  it('puts the icon at the end unless told otherwise, and at the start when asked', async () => {
    await mount(() => (
      <>
        <GlassButton id="b" icon={<svg />}>
          Next
        </GlassButton>
        <GlassButton id="s" icon={<svg />} iconPosition="start">
          Back
        </GlassButton>
      </>
    ))
    expect(button().lastElementChild?.tagName).toBe('svg')
    expect(button().firstElementChild?.tagName).toBe('svg')
    expect(button().childElementCount).toBe(1)
    expect(button().textContent).toBe('Next')
    const start = document.querySelector('#s')
    expect(start?.firstElementChild?.tagName).toBe('svg')
    expect(start?.lastElementChild?.tagName).toBe('svg')
    expect(start?.childElementCount).toBe(1)
  })

  it('has the look of glass.css: a pill, its size, a pointer cursor and no UA border or font', async () => {
    document.body.style.fontFamily = 'Georgia'
    await mount(() => (
      <GlassButton id="b" size="xl">
        Play
      </GlassButton>
    ))
    const s = getComputedStyle(button())
    expect(s.paddingLeft).toBe('32px')
    expect(s.fontSize).toBe('18px')
    expect(s.fontWeight).toBe('600')
    expect(s.fontFamily).toBe('Georgia')
    expect(s.cursor).toBe('pointer')
    expect(s.display).toBe('inline-flex')
    expect(s.borderTopWidth).toBe('1px')
    expect(s.borderTopColor).toBe('rgba(0, 0, 0, 0.1)')
    expect(s.backgroundColor).toBe('rgba(255, 255, 255, 0.6)')
    expect(s.borderTopLeftRadius).toBe('9999px')
  })

  it('draws from a backdrop passed as a ref, and its text follows the tone of the glass', async () => {
    // oxlint-disable-next-line no-unassigned-vars -- Solid's compiler assigns it, from the ref attribute
    let canvas: HTMLCanvasElement | undefined
    await mount(() => (
      <>
        <canvas
          ref={canvas}
          width={300}
          height={200}
          style={{ position: 'absolute', left: 0, top: 0, width: '300px', height: '200px', background: '#fff' }}
        />
        <GlassButton id="b" backdrop={canvas} style={place}>
          Play
        </GlassButton>
      </>
    ))
    await drawn()
    const b = button()
    expect(b.dataset['glassTone']).toBe('light')
    const s = getComputedStyle(b)
    expect(s.borderTopColor).toBe('rgba(0, 0, 0, 0)')
    expect(s.backgroundColor).toBe('rgba(0, 0, 0, 0)')
  })

  it('swells under the mouse, by default', async () => {
    const backdrop = scene('#00ff00')
    await mount(() => (
      <GlassButton id="b" backdrop={backdrop} style={place}>
        Play
      </GlassButton>
    ))
    await drawn()
    button().dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }))
    await expect.poll(() => Number(button().style.scale)).toBeGreaterThan(1)
  })

  it('stays still with interactive={false}', async () => {
    const backdrop = scene('#00ff00')
    await mount(() => (
      <GlassButton id="b" backdrop={backdrop} interactive={false} style={place}>
        Play
      </GlassButton>
    ))
    await drawn()
    button().dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }))
    await frames(20)
    expect(button().style.scale).toBe('')
  })

  it('makes the glass again when an option changes, and leaves no glass behind', async () => {
    const backdrop = scene('#00ff00')
    const [interactive, setInteractive] = createSignal(false)
    await mount(() => (
      <GlassButton id="b" backdrop={backdrop} interactive={interactive()} style={place}>
        Play
      </GlassButton>
    ))
    await drawn()
    button().dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }))
    await frames(20)
    expect(button().style.scale).toBe('')
    setInteractive(true)
    await drawn()
    button().dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }))
    await expect.poll(() => Number(button().style.scale)).toBeGreaterThan(1)
    expect(button().querySelectorAll('canvas[data-glass-canvas]').length).toBe(1)
  })

  for (const [key, name] of [
    [' ', 'Space'],
    ['Enter', 'Enter'],
  ] as const) {
    it(`lights up while ${name} is held on the focused button, and lets go when it is up`, async () => {
      // The frames are run by hand, not waited for: on CI's software GL the light (1/30 s a frame at most) is still
      // fading when a wait of so many seconds is up. See `byHand` in helpers.ts.
      const by = byHand()
      try {
        const backdrop = scene('#00ff00')
        await mount(
          () => (
            <GlassButton id="b" backdrop={backdrop} style={place}>
              Play
            </GlassButton>
          ),
          { settle: false },
        )
        await expect.poll(() => (by.step(), button().dataset['glassTier'])).toBe('webgl2')
        const b = button()
        b.focus()
        expect(document.activeElement).toBe(b)
        b.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
        expect(by.step()).toBeLessThan(90)
        expect(Number(given['uGlow']?.[3])).toBeGreaterThan(0)
        expect(given['uLight']?.[3]).toBeCloseTo(0.3, 2)
        b.dispatchEvent(new KeyboardEvent('keyup', { key, bubbles: true }))
        expect(by.step()).toBeLessThan(90)
        expect(given['uGlow']).toEqual([0, 0, 0, 0])
        expect(given['uLight']?.[3]).toBe(0)
      } finally {
        by.stop()
      }
    })
  }

  it('never presses while disabled: no swell, no flash, no light', async () => {
    const backdrop = scene('#00ff00')
    await mount(() => (
      <GlassButton id="b" backdrop={backdrop} disabled style={place}>
        Play
      </GlassButton>
    ))
    await drawn()
    const b = button()
    expect(given['uGlow']).toEqual([0, 0, 0, 0])
    expect(getComputedStyle(b).cursor).toBe('not-allowed')
    const { left, top, width, height } = b.getBoundingClientRect()
    const at = { clientX: left + width / 2, clientY: top + height / 2, bubbles: true, button: 0, pointerId: 1 }
    b.dispatchEvent(new PointerEvent('pointerenter', { ...at, pointerType: 'mouse' }))
    b.dispatchEvent(new PointerEvent('pointerdown', { ...at, pointerType: 'mouse' }))
    b.focus()
    b.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }))
    await frames(20)
    expect(b.style.scale).toBe('')
    expect(given['uGlow']).toEqual([0, 0, 0, 0])
    expect(given['uLight']?.[3]).toBe(0)
    b.dispatchEvent(new PointerEvent('pointerup', { ...at, pointerType: 'mouse' }))
  })
})

/** A link (a router's A works the same) that is a glass button, through useGlass and the button's attributes. */
function LinkButton(props: { backdrop: HTMLCanvasElement }): ReturnType<typeof GlassButton> {
  const [link, setLink] = createSignal<HTMLAnchorElement>()
  useGlass(link, () => ({ backdrop: props.backdrop, interactive: true }))
  return (
    <a
      ref={(node) => {
        setLink(node)
      }}
      id="b"
      href="#docs"
      data-glass=""
      data-glass-button=""
      data-glass-size="lg"
      style={place}
    >
      Read the docs
    </a>
  )
}

describe('useGlass', () => {
  it('makes a link of your own a glass button, with the same look and the same swell', async () => {
    const backdrop = scene('#00ff00')
    await mount(() => <LinkButton backdrop={backdrop} />)
    await drawn()
    const link = button()
    expect(link.tagName).toBe('A')
    expect(getComputedStyle(link).height).toBe('48px')
    link.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }))
    await expect.poll(() => Number(link.style.scale)).toBeGreaterThan(1)
  })
})
