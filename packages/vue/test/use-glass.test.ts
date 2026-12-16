import { defineComponent, h, reactive, ref, shallowRef } from 'vue'
import { afterEach, beforeAll, describe, expect, it } from 'vite-plus/test'

import { useGlass } from '../src/index.ts'
import { backdrop, cleanup, filters, forget, mount, scale, unmount, wait } from './support.ts'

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

/** A component whose element is only there once `shown` is true. */
const shown = ref(false)
const Appearing = defineComponent({
  setup() {
    const element = ref<HTMLElement | null>(null)
    useGlass(element)
    return () => (shown.value ? h('div', { ref: element, id: 'g', 'data-glass': '' }) : h('span'))
  },
})

afterEach(() => {
  cleanup()
  forget()
})

const style = { position: 'absolute', left: '20px', top: '40px' }

describe('useGlass', () => {
  it('makes a link of your own a glass button, with the same look and the same swell', async () => {
    const LinkButton = defineComponent({
      setup() {
        const link = ref<HTMLAnchorElement | null>(null)
        useGlass(link, { backdrop: backdrop(), interactive: true })
        return () =>
          h(
            'a',
            {
              ref: link,
              id: 'b',
              href: '#docs',
              'data-glass': '',
              'data-glass-button': '',
              'data-glass-size': 'lg',
              style,
            },
            'Read the docs',
          )
      },
    })
    await mount(() => h(LinkButton))
    const link = document.querySelector<HTMLElement>('#b') as HTMLElement
    await expect.poll(() => link.dataset['glassTier'], { timeout: 5000 }).toBe('webgl2')
    expect(link.tagName).toBe('A')
    expect(getComputedStyle(link).height).toBe('48px')
    link.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }))
    await expect.poll(() => Number(link.style.scale)).toBeGreaterThan(1)
  })

  it('takes a getter of reactive options, and makes the glass again when one changes', async () => {
    const options = reactive({ refraction: 4 })
    const Probe = defineComponent({
      setup() {
        const element = shallowRef<HTMLElement | null>(null)
        useGlass(element, () => options)
        return () => h('div', { ref: element, id: 'g', 'data-glass': '' })
      },
    })
    await mount(() => h(Probe))
    expect(scale()).toBe('8')
    options.refraction = 10
    await wait()
    expect(scale()).toBe('20')
    expect(filters()).toBe(1)
  })

  it('takes a ref of options and an element given by a getter', async () => {
    const options = ref({ refraction: 5 })
    const Probe = defineComponent({
      setup() {
        const element = ref<HTMLElement | null>(null)
        useGlass(() => element.value, options)
        return () => h('div', { ref: element, id: 'g', 'data-glass': '' })
      },
    })
    await mount(() => h(Probe))
    expect(scale()).toBe('10')
    options.value = { refraction: 6 }
    await wait()
    expect(scale()).toBe('12')
  })

  it('does nothing while its element is not there, and takes the glass off when the component unmounts', async () => {
    shown.value = false
    await mount(() => h(Appearing))
    expect(filters()).toBe(0)
    shown.value = true
    await wait()
    expect(filters()).toBe(1)
    unmount()
    expect(filters()).toBe(0)
  })
})
