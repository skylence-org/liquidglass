import { createSignal } from 'solid-js'
import { hydrate } from 'solid-js/web'
import { commands } from 'vite-plus/test/browser'
import { afterEach, describe, expect, it } from 'vite-plus/test'

import { Glass } from '../src/glass.tsx'
import { cleanup, frames, mount, scene, unmount } from './helpers.ts'

type Server = { renderServer: (component: 'Glass', props: Record<string, unknown>, text: string) => Promise<string> }

afterEach(cleanup)

/** The displacement scale of the filter in the page. */
function scale(): string | null {
  return document.querySelector('svg[data-glass-filters] feDisplacementMap')?.getAttribute('scale') ?? null
}

const filters = (): number => document.querySelectorAll('svg[data-glass-filters] filter').length

const place = { position: 'absolute', left: '20px', top: '20px', width: '120px', height: '40px' } as const

describe('Glass', () => {
  it('renders data-glass on the server, and never a tier', async () => {
    const html = await (commands as unknown as Server).renderServer('Glass', { class: 'card' }, 'Hello')
    expect(html).toContain('data-glass=""')
    expect(html).toContain('Hello')
    expect(html).not.toContain('data-glass-tier')
  })

  it('hydrates the server markup, then adds the tier', async () => {
    const markup = await (commands as unknown as Server).renderServer('Glass', { id: 'h' }, 'Hello')
    // What the hydration script of a server-rendered page sets up before the client script runs.
    Object.assign(window, { _$HY: { events: [], completed: new WeakSet(), r: {} } })
    const host = document.createElement('div')
    host.innerHTML = markup
    document.body.append(host)
    const server = host.querySelector('#h')
    const dispose = hydrate(() => <Glass id="h">Hello</Glass>, host)
    await expect.poll(() => host.querySelector<HTMLElement>('#h')?.dataset['glassTier']).toBe('svg')
    // The element the server sent is the one on the page: nothing was thrown away and rebuilt.
    expect(host.querySelector('#h')).toBe(server)
    expect(host.querySelector<HTMLElement>('#h')?.dataset['glassTier']).toBe('svg')
    dispose()
    host.remove()
  })

  it('adds the refraction tier after mounting, and takes it off on unmount', async () => {
    const container = await mount(() => <Glass id="g" />)
    const element = container.querySelector<HTMLElement>('#g')
    expect(element?.dataset['glassTier']).toBe('svg')
    expect(filters()).toBe(1)
    unmount()
    expect(element?.dataset['glassTier']).toBeUndefined()
    expect(filters()).toBe(0)
  })

  it('keeps the tier and its filter when its class and style change', async () => {
    const [look, setLook] = createSignal({ class: 'a', width: '200px' })
    await mount(() => <Glass id="g" class={look().class} style={{ width: look().width }} />)
    setLook({ class: 'b', width: '260px' })
    await expect.poll(() => document.querySelector<HTMLElement>('#g')?.className).toBe('b')
    const element = document.querySelector<HTMLElement>('#g')
    expect(element?.style.width).toBe('260px')
    expect(element?.dataset['glassTier']).toBe('svg')
    expect(element?.style.getPropertyValue('--glass-refraction')).toMatch(/^url\(#liquidglass-\d+\)$/u)
    expect(filters()).toBe(1)
  })

  it('remakes the filter when the refraction changes', async () => {
    const [refraction, setRefraction] = createSignal(4)
    await mount(() => <Glass id="g" refraction={refraction()} />)
    expect(scale()).toBe('8')
    setRefraction(10)
    await expect.poll(scale).toBe('20')
    expect(filters()).toBe(1)
  })

  it('passes the element to a ref, as a function and as a variable', async () => {
    let seen: HTMLDivElement | undefined
    // oxlint-disable-next-line no-unassigned-vars -- Solid's compiler assigns it, from the ref attribute
    let named: HTMLDivElement | undefined
    await mount(() => (
      <>
        <Glass
          id="g"
          ref={(node) => {
            seen = node
          }}
        />
        <Glass id="n" ref={named} />
      </>
    ))
    expect(seen).toBe(document.querySelector('#g'))
    expect(named).toBe(document.querySelector('#n'))
  })

  it('draws itself from a backdrop element, and keeps its canvas when its text changes', async () => {
    const backdrop = scene('#ff0000', 200, 200)
    const [text, setText] = createSignal('Save')
    const container = await mount(() => (
      <Glass id="b" backdrop={backdrop} style={place}>
        {text()}
      </Glass>
    ))
    const glass = container.querySelector<HTMLElement>('#b')
    await expect.poll(() => glass?.dataset['glassTier']).toBe('webgl2')
    expect(glass?.querySelectorAll('canvas[data-glass-canvas]').length).toBe(1)
    setText('Saved')
    await expect.poll(() => glass?.textContent).toBe('Saved')
    expect(glass?.querySelectorAll('canvas[data-glass-canvas]').length).toBe(1)
    expect(glass?.dataset['glassTier']).toBe('webgl2')
  })

  it('passes interactive on to the glass, which then swells under the mouse', async () => {
    const backdrop = scene('#00ff00', 200, 200)
    const container = await mount(() => <Glass id="i" backdrop={backdrop} interactive style={place} />)
    const glass = container.querySelector<HTMLElement>('#i')
    await expect.poll(() => glass?.dataset['glassTier']).toBe('webgl2')
    expect(glass?.hasAttribute('interactive')).toBe(false)
    expect(glass?.style.scale).toBe('')
    glass?.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }))
    await expect.poll(() => Number(glass?.style.scale)).toBeGreaterThan(1)
  })

  it('reads a backdrop given as a variable, or as a function, once it is set', async () => {
    // oxlint-disable-next-line no-unassigned-vars -- Solid's compiler assigns it, from the ref attribute
    let canvas: HTMLCanvasElement | undefined
    // oxlint-disable-next-line no-unassigned-vars -- Solid's compiler assigns it, from the ref attribute
    let image: HTMLCanvasElement | undefined
    const container = await mount(() => (
      <>
        <canvas ref={canvas} width="200" height="100" />
        <canvas ref={image} width="200" height="100" />
        <Glass id="v" backdrop={canvas} style={{ width: '120px', height: '40px' }} />
        <Glass id="f" backdrop={() => image} style={{ width: '120px', height: '40px' }} />
      </>
    ))
    const tier = (id: string): string | undefined => container.querySelector<HTMLElement>(id)?.dataset['glassTier']
    await expect.poll(() => tier('#v')).toBe('webgl2')
    await expect.poll(() => tier('#f')).toBe('webgl2')
  })

  it('creates the glass once for a backdrop given as a ref, with no throwaway glass first', async () => {
    const seen: (string | null)[] = []
    const watch = new MutationObserver((records) => {
      for (const record of records) seen.push(record.oldValue)
    })
    watch.observe(document.body, {
      subtree: true,
      attributes: true,
      attributeFilter: ['data-glass-tier'],
      attributeOldValue: true,
    })
    // oxlint-disable-next-line no-unassigned-vars -- Solid's compiler assigns it, from the ref attribute
    let canvas: HTMLCanvasElement | undefined
    const container = await mount(() => (
      <>
        <canvas ref={canvas} width="200" height="100" />
        <Glass id="r" backdrop={canvas} style={{ width: '120px', height: '40px' }} />
      </>
    ))
    const tier = (): string | undefined => container.querySelector<HTMLElement>('#r')?.dataset['glassTier']
    await expect.poll(tier).toBe('webgl2')
    // A few more frames, for a glass made again after the first draw to show up as a second null.
    await frames(10)
    seen.push(...watch.takeRecords().map((record) => record.oldValue))
    watch.disconnect()
    // One creation, whole: the value the attribute had before each write, then the one it has now. Core
    // draws the SVG tier while WebGL sets up, then the WebGL2 tier; a null in between is a glass made again.
    expect([...seen, tier()]).toEqual([null, 'svg', 'webgl2'])
    expect(filters()).toBe(0)
  })

  it('takes a selector for the closest ancestor to draw from, as Liquid Glass UI does', async () => {
    const container = await mount(() => (
      <section data-stage="" style={{ position: 'relative', width: '200px', height: '100px', background: '#00f' }}>
        <Glass id="q" backdrop="[data-stage]" style={place} />
      </section>
    ))
    await expect.poll(() => container.querySelector<HTMLElement>('#q')?.dataset['glassTier']).toBe('webgl2')
  })

  it('makes the glass again when a backdrop signal gets its element', async () => {
    const [source, setSource] = createSignal<HTMLCanvasElement>()
    const container = await mount(() => <Glass id="s" backdrop={source} style={place} />)
    expect(container.querySelector<HTMLElement>('#s')?.dataset['glassTier']).toBe('svg')
    setSource(scene('#0000ff', 200, 200))
    await expect.poll(() => container.querySelector<HTMLElement>('#s')?.dataset['glassTier']).toBe('webgl2')
    expect(filters()).toBe(0)
  })
})
