import { createSSRApp, defineComponent, h, ref, type VNode } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { afterEach, beforeAll, describe, expect, it } from 'vite-plus/test'

import { GlassButton } from '../src/index.ts'
import { backdrop, byHand, cleanup, forget, frames, given, mount } from './support.ts'

// The material and the button's look, as a page that imports glass.css has them.
beforeAll(async () => {
  const link = document.createElement('link')
  link.rel = 'stylesheet'
  link.href = new URL('../../core/glass.css', import.meta.url).href
  const loaded = new Promise((resolve, reject) => {
    link.addEventListener('load', resolve)
    link.addEventListener('error', reject)
  })
  document.head.append(link)
  await loaded
})

afterEach(() => {
  cleanup()
  forget()
})

/** Waits until the button is drawn on the webgl2 tier (the first glass of a page sets WebGL up, which takes a while). */
async function drawn(): Promise<void> {
  await expect.poll(() => button().dataset['glassTier']).toBe('webgl2')
}

const button = (): HTMLButtonElement => {
  const found = document.querySelector<HTMLButtonElement>('#b')
  if (found === null) throw new Error('no button')
  return found
}

const style = { position: 'absolute', left: '20px', top: '40px' }
const label = (text: string) => () => text

describe('GlassButton', () => {
  it('renders a button of type button that is the glass, on the server and never with a tier', async () => {
    const html = await renderToString(h(GlassButton, { size: 'xl' }, label('Play')))
    expect(html).toBe('<button data-glass data-glass-button data-glass-size="xl" type="button">Play</button>')
    const tinted = await renderToString(h(GlassButton, { material: 'tinted' }, label('Save')))
    expect(tinted).toContain('data-glass-material="tinted"')
  })

  it('tinted, draws in its own background colour with no backdrop, and hides its own fill', async () => {
    const look = { ...style, backgroundColor: '#3b82f6', color: '#fff' }
    await mount(() => h(GlassButton, { id: 'b', material: 'tinted', style: look }, label('Save')))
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
    await mount(() => h(GlassButton, { id: 'b', backdrop: backdrop(), style }, label('Play')))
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

  it('stays in its place with pull false', async () => {
    await mount(() => h(GlassButton, { id: 'b', backdrop: backdrop(), pull: false, style }, label('Play')))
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

  it('hydrates the server markup without a mismatch, then adds the tier', async () => {
    const component = {
      render: () =>
        h(GlassButton, { id: 'b', iconPosition: 'start' }, { default: label('Play'), icon: () => h('svg') }),
    }
    const host = document.createElement('div')
    host.innerHTML = await renderToString(createSSRApp(component))
    document.body.append(host)
    const warnings: string[] = []
    const app = createSSRApp(component)
    app.config.warnHandler = (message) => {
      warnings.push(message)
    }
    app.mount(host)
    await expect.poll(() => host.querySelector<HTMLElement>('#b')?.dataset['glassTier']).toBe('svg')
    expect(warnings).toEqual([])
    expect(button().firstElementChild?.tagName).toBe('svg')
    app.unmount()
    host.remove()
  })

  it('passes class, style, onClick, type and a ref to the button', async () => {
    let clicks = 0
    let seen: unknown = null
    await mount(() =>
      h(
        'form',
        {
          onSubmit: (event: Event) => {
            event.preventDefault()
          },
        },
        h(
          GlassButton,
          {
            id: 'b',
            class: 'mine',
            style: { width: '200px' },
            type: 'submit',
            onClick: () => {
              clicks++
            },
            ref: (instance) => {
              seen = (instance as { $el: HTMLElement } | null)?.$el
            },
          },
          label('Save'),
        ),
      ),
    )
    const b = button()
    expect(b.tagName).toBe('BUTTON')
    expect(b.className).toBe('mine')
    expect(b.style.width).toBe('200px')
    expect(b.type).toBe('submit')
    expect(seen).toBe(b)
    b.click()
    expect(clicks).toBe(1)
  })

  it('puts the icon at the end unless told otherwise', async () => {
    await mount(() => h(GlassButton, { id: 'b' }, { default: label('Next'), icon: () => h('svg') }))
    const [first, last] = [button().firstChild, button().lastChild]
    expect(first?.nodeType).toBe(Node.TEXT_NODE)
    expect(first?.textContent).toBe('Next')
    expect((last as Element).tagName).toBe('svg')
  })

  it('puts the icon first with iconPosition start', async () => {
    await mount(() =>
      h(GlassButton, { id: 'b', iconPosition: 'start' }, { default: label('Next'), icon: () => h('svg') }),
    )
    const [first, last] = [button().firstChild, button().lastChild]
    expect((first as Element).tagName).toBe('svg')
    expect(last?.nodeType).toBe(Node.TEXT_NODE)
    expect(last?.textContent).toBe('Next')
  })

  it('has the look of glass.css: a pill, its size, a pointer cursor and no UA border or font', async () => {
    document.body.style.fontFamily = 'Georgia'
    await mount(() => h(GlassButton, { id: 'b', size: 'xl' }, label('Play')))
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
    const OverCanvas = defineComponent({
      setup() {
        const canvas = ref<HTMLCanvasElement | null>(null)
        return (): VNode[] => [
          h('canvas', {
            ref: canvas,
            width: 300,
            height: 200,
            style: { position: 'absolute', left: 0, top: 0, width: '300px', height: '200px', background: '#fff' },
          }),
          h(GlassButton, { id: 'b', backdrop: canvas, style }, label('Play')),
        ]
      },
    })
    await mount(() => h(OverCanvas))
    await drawn()
    const b = button()
    expect(b.dataset['glassTone']).toBe('light')
    const s = getComputedStyle(b)
    expect(s.borderTopColor).toBe('rgba(0, 0, 0, 0)')
    expect(s.backgroundColor).toBe('rgba(0, 0, 0, 0)')
  })

  it('swells under the mouse, by default', async () => {
    await mount(() => h(GlassButton, { id: 'b', backdrop: backdrop(), style }, label('Play')))
    await drawn()
    button().dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }))
    await expect.poll(() => Number(button().style.scale)).toBeGreaterThan(1)
  })

  it('stays still with interactive false', async () => {
    await mount(() => h(GlassButton, { id: 'b', backdrop: backdrop(), interactive: false, style }, label('Play')))
    await drawn()
    button().dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }))
    await frames(20)
    expect(button().style.scale).toBe('')
  })

  it('makes the glass again when the material changes', async () => {
    const material = ref<'clear' | 'tinted'>('clear')
    const look = { ...style, backgroundColor: '#3b82f6', color: '#fff' }
    await mount(() => h(GlassButton, { id: 'b', material: material.value, style: look }, label('Save')))
    await expect.poll(() => button().dataset['glassTier']).toBe('svg')
    expect(button().dataset['glassMaterial']).toBeUndefined()
    material.value = 'tinted'
    await drawn()
    expect(button().dataset['glassMaterial']).toBe('tinted')
    material.value = 'clear'
    await expect.poll(() => button().dataset['glassMaterial']).toBeUndefined()
    expect(button().querySelectorAll('canvas').length).toBe(0)
  })

  for (const [key, name] of [
    [' ', 'Space'],
    ['Enter', 'Enter'],
  ] as const) {
    it(`lights up while ${name} is held on the focused button, and lets go when it is up`, async () => {
      // The frames are run by hand, not waited for: on CI's software GL the light spring (1/30 s a frame at most)
      // is still fading when a wait of so many seconds is up. See `byHand` in support.ts.
      const by = byHand()
      try {
        await mount(() => h(GlassButton, { id: 'b', backdrop: backdrop(), style }, label('Play')), { settle: false })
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
    await mount(() => h(GlassButton, { id: 'b', backdrop: backdrop(), disabled: true, style }, label('Play')))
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
