import { flushSync } from 'react-dom'
import { createRoot, type Root } from 'react-dom/client'
import { createElement } from 'react'
import { afterEach, describe, expect, it } from 'vite-plus/test'

import { GlassButton as ReactButton } from '../../react/src/button.tsx'
import { Glass as ReactGlass } from '../../react/src/glass.tsx'
import Wrap from './fixtures/Wrap.svelte'
import WrapButton from './fixtures/WrapButton.svelte'
import { cleanup, render } from './helpers.ts'

type Shape = { tag: string; attributes: [string, string][]; children: (Shape | string)[] }

/** What the glass adds after mounting, which depends on the tier and not on the binding. */
const added = new Set(['data-glass-tier', 'data-glass-tone', 'style'])

/** An element's name, its attributes (sorted, without what the glass adds) and its children in order, without comments or blank text. */
function shape(element: Element): Shape {
  const attributes = [...element.attributes]
    .filter(({ name }) => !added.has(name))
    .map(({ name, value }): [string, string] => [name, value])
    .toSorted(([a], [b]) => a.localeCompare(b))
  const children: (Shape | string)[] = []
  for (const node of element.childNodes) {
    if (node instanceof Element) children.push(shape(node))
    else if (node.nodeType === Node.TEXT_NODE && (node.textContent ?? '').trim() !== '') {
      children.push((node.textContent ?? '').trim())
    }
  }
  return { tag: element.localName, attributes, children }
}

const roots: { root: Root; host: HTMLElement }[] = []

/** The options of a case: the tier is css so nothing but the markup is compared, and a material only when it is tinted. */
const optionsOf = (material: 'tinted' | undefined): { tier: 'css'; material?: 'tinted' } =>
  material === undefined ? { tier: 'css' } : { tier: 'css', material }

/** The name of a case's material. */
const named = (material: 'tinted' | undefined): string => material ?? 'clear'

/** The first element of a container. */
function firstOf(host: Element): Element {
  const [element] = host.children
  if (element === undefined) throw new Error('nothing rendered')
  return element
}

/** What React renders for these props, once its effects have run. */
function reactShape(
  type: typeof ReactButton | typeof ReactGlass,
  props: Record<string, unknown>,
  label: string,
): Shape {
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  roots.push({ root, host })
  flushSync(() => {
    root.render(createElement(type as typeof ReactButton, props, label))
  })
  return shape(firstOf(host))
}

afterEach(async () => {
  for (const { root, host } of roots.splice(0)) {
    root.unmount()
    host.remove()
  }
  await cleanup()
})

describe('the same DOM as the React binding', () => {
  for (const size of ['sm', 'md', 'lg', 'xl'] as const) {
    for (const material of [undefined, 'tinted'] as const) {
      for (const iconPosition of ['start', 'end'] as const) {
        it(`GlassButton size ${size}, material ${named(material)}, icon at the ${iconPosition}`, () => {
          const options = { ...optionsOf(material), size, iconPosition }
          const react = reactShape(ReactButton, { ...options, icon: createElement('svg') }, 'Play')
          const host = render(WrapButton, { ...options, withIcon: true, text: 'Play' })
          const svelte = shape(firstOf(host))
          expect(svelte).toEqual(react)
          expect(svelte.tag).toBe('button')
        })
      }
    }
  }

  it('GlassButton with no icon and the defaults', () => {
    const react = reactShape(ReactButton, { tier: 'css' }, 'Play')
    const svelte = shape(firstOf(render(WrapButton, { tier: 'css', text: 'Play' })))
    expect(svelte).toEqual(react)
  })

  for (const material of [undefined, 'tinted'] as const) {
    it(`Glass, material ${named(material)}`, () => {
      const options = optionsOf(material)
      const react = reactShape(ReactGlass, options, 'Hello')
      const svelte = shape(firstOf(render(Wrap, { ...options, text: 'Hello' })))
      expect(svelte).toEqual(react)
    })
  }
})
