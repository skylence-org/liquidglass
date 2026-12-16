import { GlassButton as ReactGlassButton } from '@skylence-ai/liquidglass-react'
import { createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { renderToString as renderReact } from 'react-dom/server'
import { h } from 'vue'
import { renderToString as renderVue } from 'vue/server-renderer'
import { describe, expect, it } from 'vite-plus/test'

import { GlassButton } from '../src/index.ts'
import { cleanup, mount, wait } from './support.ts'

/** An element as a tree of names, attributes (in name order) and children (text and elements, in order). */
/** The shapes of what is inside `node`: elements and text, with the comments and empty text nodes Vue puts around a fragment left out. */
function shapes(node: Node): Shape[] {
  return [...node.childNodes]
    .filter(
      (child) =>
        child.nodeType !== Node.COMMENT_NODE && !(child.nodeType === Node.TEXT_NODE && child.textContent === ''),
    )
    .map((child) => shapeOf(child))
}

type Shape = string | { name: string; attributes: [string, string][]; children: Shape[] }

function shapeOf(node: Node): Shape {
  if (!(node instanceof Element)) return node.textContent ?? ''
  const attributes = [...node.attributes]
    .map((a): [string, string] => [a.name, a.value])
    .toSorted(([a], [b]) => a.localeCompare(b))
  const children = shapes(node)
  return { name: node.localName, attributes, children }
}

/** The DOM the server's markup parses to. */
function parse(html: string): Shape[] {
  const template = document.createElement('template')
  template.innerHTML = html
  return shapes(template.content)
}

const sizes = ['sm', 'md', 'lg', 'xl'] as const
const materials = ['clear', 'tinted'] as const
const positions = ['start', 'end'] as const
const cases = sizes.flatMap((size) =>
  materials.flatMap((material) => positions.map((iconPosition) => ({ size, material, iconPosition }))),
)

describe('GlassButton next to the React one', () => {
  it('covers every size, material and icon position', () => {
    expect(cases).toHaveLength(16)
  })

  for (const { size, material, iconPosition } of cases) {
    const name = `size ${size}, ${material}, icon at the ${iconPosition}`

    it(`renders the same markup on the server: ${name}`, async () => {
      const react = renderReact(
        createElement(
          ReactGlassButton,
          { size, material, iconPosition, className: 'x', icon: createElement('svg', { 'data-icon': '' }) },
          'Play',
        ),
      )
      const vue = await renderVue(
        h(
          GlassButton,
          { size, material, iconPosition, class: 'x' },
          { default: () => 'Play', icon: () => h('svg', { 'data-icon': '' }) },
        ),
      )
      expect(parse(vue)).toEqual(parse(react))
    })

    it(`makes the same DOM once mounted: ${name}`, async () => {
      const reactHost = document.createElement('div')
      document.body.append(reactHost)
      const root = createRoot(reactHost)
      root.render(
        createElement(
          ReactGlassButton,
          {
            size,
            material,
            iconPosition,
            className: 'x',
            tier: 'css',
            icon: createElement('svg', { 'data-icon': '' }),
          },
          'Play',
        ),
      )
      const vueHost = await mount(() =>
        h(
          GlassButton,
          { size, material, iconPosition, class: 'x', tier: 'css' },
          { default: () => 'Play', icon: () => h('svg', { 'data-icon': '' }) },
        ),
      )
      await wait()
      expect(shapes(vueHost)).toEqual(shapes(reactHost))
      expect(vueHost.querySelector('button')?.dataset['glassTier']).toBe('css')
      root.unmount()
      reactHost.remove()
      cleanup()
    })
  }
})
