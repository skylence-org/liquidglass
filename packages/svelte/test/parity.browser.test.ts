import { flushSync } from 'react-dom'
import { createRoot, type Root } from 'react-dom/client'
import { createElement } from 'react'
import { afterEach, describe, expect, it } from 'vite-plus/test'

import { GlassButton as ReactButton, GlassCard as ReactCard, Glass as ReactGlass } from '../../react/src/index.ts'
import Wrap from './fixtures/Wrap.svelte'
import WrapButton from './fixtures/WrapButton.svelte'
import WrapCard from './fixtures/WrapCard.svelte'
import { cleanup, render } from './helpers.ts'

type Shape = { tag: string; attributes: [string, string][]; children: (Shape | string)[] }

/** What the glass adds after mounting, which depends on the tier and not on the binding. */
const added = new Set(['data-glass-tier', 'data-glass-tone', 'style'])

/** An element's name, its attributes (sorted, without what the glass adds) and its children in order, text as it is (raw, whitespace included, only the empty anchors Svelte adds left out), without comments. */
function shape(element: Element): Shape {
  const attributes = [...element.attributes]
    .filter(({ name }) => !added.has(name))
    .map(({ name, value }): [string, string] => [name, value])
    .toSorted(([a], [b]) => a.localeCompare(b))
  const children: (Shape | string)[] = []
  for (const node of element.childNodes) {
    if (node instanceof Element) children.push(shape(node))
    else if (node.nodeType === Node.TEXT_NODE && node.textContent !== '') children.push(node.textContent ?? '')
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
  type: typeof ReactButton | typeof ReactCard | typeof ReactGlass,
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

  it('GlassButton textContent is the label alone, for every icon case', () => {
    const host = render(WrapButton, { tier: 'css', text: 'Play', withIcon: true, iconPosition: 'start' })
    expect(firstOf(host).textContent).toBe('Play')
    expect(firstOf(render(WrapButton, { tier: 'css', text: 'Play', withIcon: true })).textContent).toBe('Play')
    expect(firstOf(render(WrapButton, { tier: 'css', text: 'Play' })).textContent).toBe('Play')
  })

  it('GlassButton passes everything else to the button, and type=submit', () => {
    const react = reactShape(
      ReactButton,
      { tier: 'css', id: 'b', 'aria-label': 'Go', title: 'Go on', disabled: true, tabIndex: 3, type: 'submit' },
      'Play',
    )
    const svelte = shape(
      firstOf(
        render(WrapButton, {
          tier: 'css',
          text: 'Play',
          id: 'b',
          'aria-label': 'Go',
          title: 'Go on',
          disabled: true,
          tabindex: 3,
          type: 'submit',
        }),
      ),
    )
    expect(svelte).toEqual(react)
  })

  it('GlassButton lets a user data-glass-size win, as React does', () => {
    const react = reactShape(ReactButton, { tier: 'css', size: 'sm', 'data-glass-size': 'lg' }, 'Play')
    const svelte = shape(
      firstOf(render(WrapButton, { tier: 'css', text: 'Play', size: 'sm', 'data-glass-size': 'lg' })),
    )
    expect(svelte).toEqual(react)
    expect(svelte.attributes).toContainEqual(['data-glass-size', 'lg'])
  })

  for (const material of [undefined, 'tinted'] as const) {
    it(`Glass, material ${named(material)}`, () => {
      const options = optionsOf(material)
      const react = reactShape(ReactGlass, options, 'Hello')
      const svelte = shape(firstOf(render(Wrap, { ...options, text: 'Hello' })))
      expect(svelte).toEqual(react)
    })
  }

  const looks = [
    {},
    { material: 'tinted' },
    { tint: 0.3 },
    { blur: 0 },
    { tint: 1.4, blur: -2 },
    { material: 'tinted', tint: 0.3, blur: 8 },
  ] as const
  for (const look of looks) {
    it(`GlassCard ${JSON.stringify(look)}`, () => {
      const options = { ...look, tier: 'css', id: 'c' } as const
      const react = reactShape(ReactCard, { ...options, className: 'x' }, 'Istanbul')
      const svelte = shape(firstOf(render(WrapCard, { ...options, class: 'x', text: 'Istanbul' })))
      expect(svelte).toEqual(react)
      expect(svelte.attributes).toContainEqual(['data-glass-card', ''])
    })
  }

  it('GlassCard passes everything else to the div', () => {
    const react = reactShape(
      ReactCard,
      { tier: 'css', id: 'c', 'aria-label': 'Weather', role: 'group', tint: 0.5 },
      'Hi',
    )
    const svelte = shape(
      firstOf(
        render(WrapCard, {
          tier: 'css' as const,
          id: 'c',
          'aria-label': 'Weather',
          role: 'group',
          tint: 0.5,
          text: 'Hi',
        }),
      ),
    )
    expect(svelte).toEqual(react)
  })
})
