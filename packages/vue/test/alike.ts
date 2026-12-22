import { createElement, type FunctionComponent, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { renderToString as renderReact } from 'react-dom/server'
import type { VNode } from 'vue'
import { renderToString as renderVue } from 'vue/server-renderer'
import { expect, it } from 'vite-plus/test'

import { cleanup, frames, mount } from './support.ts'

export type Shape = string | { name: string; attributes: [string, string][]; children: Shape[] }

/** The ids each framework makes (useId) and the ones the glass package counts, all written the same. */
const GENERATED = /«r[0-9a-z]+»|:r[0-9a-z]+:|_[rR]_[0-9a-z]+_|\bv-\d+(?:-\d+)*|\b(?<=glass-(?:[a-z-]+-)?)\d+\b/gu

/** The shapes of what is inside `node`: elements and text, with the comments and empty text nodes Vue puts around a fragment left out. */
export function shapes(node: Node): Shape[] {
  return [...node.childNodes]
    .filter(
      (child) =>
        child.nodeType !== Node.COMMENT_NODE && !(child.nodeType === Node.TEXT_NODE && child.textContent === ''),
    )
    .map((child) => shapeOf(child))
}

function shapeOf(node: Node): Shape {
  if (!(node instanceof Element)) return node.textContent ?? ''
  const attributes = [...node.attributes]
    // Vue writes a closing semicolon after the last declaration of a style on the server, React does not: the same style.
    .map((a): [string, string] => [
      a.name,
      (a.name === 'style' ? a.value.replace(/;$/u, '') : a.value).replaceAll(GENERATED, '#'),
    ])
    .toSorted(([a], [b]) => a.localeCompare(b))
  // What an input shows is not in its attributes.
  if (node instanceof HTMLInputElement) attributes.push(['(value)', node.value], ['(checked)', String(node.checked)])
  if (node instanceof HTMLSelectElement) attributes.push(['(value)', node.value])
  return { name: node.localName, attributes, children: shapes(node) }
}

/** A React element of a component, with its props typed by the component and its children given apart from them. */
export function r<C extends (props: never) => ReactNode>(
  component: C,
  props: Omit<Parameters<C>[0], 'children'> & { key?: string },
  ...children: ReactNode[]
): ReactNode {
  // The children are the component's own to require: they are given beside the props.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  return createElement(component as unknown as FunctionComponent, props, ...children)
}

/** The DOM the server's markup parses to. */
export function parse(html: string): Shape[] {
  const template = document.createElement('template')
  template.innerHTML = html
  return shapes(template.content)
}

/** Two tests: what React's component and Vue's render on the server is the same, and so is the DOM they make once mounted. */
export function alike(name: string, react: () => ReactNode, vue: () => VNode | VNode[]): void {
  it(`renders the same markup on the server: ${name}`, async () => {
    const markup = await Promise.all([vue()].flat().map((node) => renderVue(node)))
    expect(parse(markup.join(''))).toEqual(parse(renderReact(react())))
  })

  it(`makes the same DOM once mounted: ${name}`, async () => {
    const reactHost = document.createElement('div')
    document.body.append(reactHost)
    const root = createRoot(reactHost)
    // One after the other, in the same place: a popup says where it lies, and opening a second one closes the first.
    let expected: Shape[]
    try {
      flushSync(() => {
        root.render(react())
      })
      await frames(3)
      expected = shapes(reactHost)
    } finally {
      root.unmount()
      reactHost.remove()
    }
    try {
      const vueHost = await mount(vue)
      await frames(2)
      expect(shapes(vueHost)).toEqual(expected)
    } finally {
      cleanup()
    }
  })
}
