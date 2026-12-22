import { createSSRApp, defineComponent, h, nextTick, ref, shallowRef, type ComponentPublicInstance } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { afterEach, describe, expect, it } from 'vite-plus/test'

import { Glass } from '../src/index.ts'
import { backdrop, cleanup, filters, mount, scale, unmount } from './support.ts'

afterEach(cleanup)

const style = { position: 'absolute', left: '20px', top: '20px', width: '120px', height: '40px' }

describe('Glass', () => {
  it('renders data-glass on the server, and never a tier', async () => {
    const html = await renderToString(h(Glass, { class: 'card' }, () => 'Hello'))
    expect(html).toBe('<div data-glass class="card">Hello</div>')
    expect(html).not.toContain('data-glass-tier')
  })

  it('hydrates the server markup without a mismatch, then adds the tier', async () => {
    const component = { render: () => h(Glass, { id: 'h' }, () => 'Hello') }
    const host = document.createElement('div')
    host.innerHTML = await renderToString(createSSRApp(component))
    document.body.append(host)
    const warnings: string[] = []
    const app = createSSRApp(component)
    app.config.warnHandler = (message) => {
      warnings.push(message)
    }
    app.mount(host)
    await expect.poll(() => host.querySelector<HTMLElement>('#h')?.dataset['glassTier']).toBe('svg')
    expect(warnings).toEqual([])
    app.unmount()
    host.remove()
  })

  it('adds the refraction tier after mounting, and takes it off on unmount', async () => {
    const container = await mount(() => h(Glass, { id: 'g' }))
    const element = container.querySelector<HTMLElement>('#g')
    expect(element?.dataset['glassTier']).toBe('svg')
    expect(filters()).toBe(1)
    unmount()
    expect(element?.dataset['glassTier']).toBeUndefined()
    expect(filters()).toBe(0)
  })

  it('refracts what the page holds behind it when the backdrop is a selector', async () => {
    await mount(() =>
      h('main', { style: { position: 'relative', width: '300px', height: '200px', background: '#00ff00' } }, [
        h(Glass, { id: 'g', backdrop: 'main', style }),
      ]),
    )
    await expect.poll(() => document.querySelector<HTMLElement>('#g')?.dataset['glassTier']).toBe('webgl2')
  })

  it('makes no glass while rendering: only after the component has mounted', async () => {
    let tierWhileRendering: string | undefined = 'unset'
    const Probe = defineComponent({
      setup() {
        return () => {
          tierWhileRendering = document.querySelector<HTMLElement>('#g')?.dataset['glassTier']
          return h(Glass, { id: 'g' })
        }
      },
    })
    await mount(() => h(Probe))
    expect(tierWhileRendering).toBeUndefined()
    expect(document.querySelector<HTMLElement>('#g')?.dataset['glassTier']).toBe('svg')
  })

  it('keeps the tier and its filter when Vue re-renders style and class', async () => {
    const props = ref<Record<string, unknown>>({ class: 'a', style: { width: '200px' } })
    await mount(() => h(Glass, { id: 'g', ...props.value }))
    props.value = { class: 'b', style: { width: '260px', height: '80px' } }
    await expect.poll(() => document.querySelector<HTMLElement>('#g')?.className).toBe('b')
    const element = document.querySelector<HTMLElement>('#g')
    expect(element?.dataset['glassTier']).toBe('svg')
    expect(element?.style.getPropertyValue('--glass-refraction')).toMatch(/^url\(#liquidglass-\d+\)$/u)
    expect(filters()).toBe(1)
  })

  it('keeps its own style when Vue re-renders a style given as a string', async () => {
    const css = ref('width: 200px')
    await mount(() => h(Glass, { id: 'g', style: css.value }))
    css.value = 'width: 260px; height: 80px'
    await expect.poll(() => document.querySelector<HTMLElement>('#g')?.style.width).toBe('260px')
    const element = document.querySelector<HTMLElement>('#g')
    expect(element?.style.getPropertyValue('--glass-refraction')).toMatch(/^url\(#liquidglass-\d+\)$/u)
  })

  it('remakes the filter when the refraction changes', async () => {
    const refraction = ref(4)
    await mount(() => h(Glass, { id: 'g', refraction: refraction.value }))
    expect(scale()).toBe('8')
    refraction.value = 10
    await expect.poll(scale).toBe('20')
    expect(filters()).toBe(1)
  })

  it('keeps its glass when only its text changes', async () => {
    const text = ref('a')
    const container = await mount(() => h(Glass, { id: 'g' }, () => text.value))
    const before = container.querySelector<HTMLElement>('#g')?.style.getPropertyValue('--glass-refraction')
    text.value = 'b'
    await expect.poll(() => container.querySelector<HTMLElement>('#g')?.textContent).toBe('b')
    expect(container.querySelector<HTMLElement>('#g')?.style.getPropertyValue('--glass-refraction')).toBe(before)
    expect(filters()).toBe(1)
  })

  it('is the div the component instance points at, and passes attributes and listeners on', async () => {
    let seen: ComponentPublicInstance | null = null
    let clicks = 0
    await mount(() =>
      h(Glass, {
        id: 'g',
        title: 'Hi',
        onClick: () => {
          clicks++
        },
        ref: (instance) => {
          seen = instance as ComponentPublicInstance | null
        },
      }),
    )
    const element = document.querySelector<HTMLElement>('#g')
    expect(element?.tagName).toBe('DIV')
    expect(element?.title).toBe('Hi')
    expect(seen).not.toBeNull()
    expect((seen as unknown as ComponentPublicInstance).$el).toBe(element)
    element?.click()
    expect(clicks).toBe(1)
  })

  it('draws itself from a backdrop passed as a ref, and keeps its canvas when its text changes', async () => {
    const scene = backdrop('#ff0000', 200, 200)
    const source = shallowRef(scene)
    const text = ref('Save')
    const container = await mount(() => h(Glass, { id: 'b', backdrop: source, style }, () => text.value))
    const glass = container.querySelector<HTMLElement>('#b')
    await expect.poll(() => glass?.dataset['glassTier']).toBe('webgl2')
    expect(glass?.querySelectorAll('canvas[data-glass-canvas]').length).toBe(1)
    text.value = 'Saved'
    await expect.poll(() => glass?.textContent).toBe('Saved')
    expect(glass?.querySelectorAll('canvas[data-glass-canvas]').length).toBe(1)
    expect(glass?.dataset['glassTier']).toBe('webgl2')
  })

  it('draws itself from a backdrop passed as an element', async () => {
    const container = await mount(() => h(Glass, { id: 'b', backdrop: backdrop(), style }))
    await expect.poll(() => container.querySelector<HTMLElement>('#b')?.dataset['glassTier']).toBe('webgl2')
  })

  it('passes interactive on to the glass, which then swells under the mouse', async () => {
    const container = await mount(() =>
      h(Glass, { id: 'i', backdrop: backdrop('#00ff00', 200, 200), interactive: true, style }),
    )
    const glass = container.querySelector<HTMLElement>('#i')
    await expect.poll(() => glass?.dataset['glassTier']).toBe('webgl2')
    expect(glass?.hasAttribute('interactive')).toBe(false)
    expect(glass?.style.scale).toBe('')
    glass?.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }))
    await expect.poll(() => Number(glass?.style.scale)).toBeGreaterThan(1)
  })

  it('reads a ref to a sibling backdrop once it is set, with no re-render', async () => {
    const Hero = defineComponent({
      setup() {
        const scene = ref<HTMLCanvasElement | null>(null)
        return () => [
          h('canvas', { ref: scene, width: 200, height: 100 }),
          h(Glass, { id: 'r', backdrop: scene, style: { width: '120px', height: '40px' } }),
        ]
      },
    })
    const container = await mount(() => h(Hero))
    await expect.poll(() => container.querySelector<HTMLElement>('#r')?.dataset['glassTier']).toBe('webgl2')
  })

  it("follows the element a template ref gives later, as a template's unwrapped ref does", async () => {
    // A template passes :backdrop="scene" as the ref's value: null in the first render, the canvas after.
    const Hero = defineComponent({
      setup() {
        const scene = ref<HTMLCanvasElement | null>(null)
        return () => [
          h('canvas', { ref: scene, width: 200, height: 100 }),
          h(Glass, { id: 'r', backdrop: scene.value, style: { width: '120px', height: '40px' } }),
        ]
      },
    })
    const container = await mount(() => h(Hero))
    await nextTick()
    await expect.poll(() => container.querySelector<HTMLElement>('#r')?.dataset['glassTier']).toBe('webgl2')
  })
})
