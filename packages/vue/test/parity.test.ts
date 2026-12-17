import { GlassButton as ReactGlassButton, GlassCard as ReactGlassCard } from '@skylence-ai/liquidglass-react'
import { createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { renderToString as renderReact } from 'react-dom/server'
import { h } from 'vue'
import { renderToString as renderVue } from 'vue/server-renderer'
import { describe, expect, it } from 'vite-plus/test'

import { GlassButton, GlassCard } from '../src/index.ts'
import { cleanup, mount } from './support.ts'

/** React renders after `render` returns: waits until its button has the css tier on it. */
async function reactRendered(host: HTMLElement): Promise<void> {
  await expect.poll(() => host.querySelector('[data-glass-tier]') !== null).toBe(true)
}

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
    // Vue writes a closing semicolon after the last declaration of a style on the server, React does not: the same style.
    .map((a): [string, string] => [a.name, a.name === 'style' ? a.value.replace(/;$/u, '') : a.value])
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
      await reactRendered(reactHost)
      expect(shapes(vueHost)).toEqual(shapes(reactHost))
      expect(vueHost.querySelector('button')?.dataset['glassTier']).toBe('css')
      root.unmount()
      reactHost.remove()
      cleanup()
    })
  }
})

describe('GlassButton attributes next to the React one', () => {
  const attributes = { type: 'submit', disabled: true, 'aria-label': 'Play it', id: 'play' } as const

  it('passes the same attributes through on the server', async () => {
    const react = renderReact(createElement(ReactGlassButton, { ...attributes }, 'Play'))
    const vue = await renderVue(h(GlassButton, attributes, { default: () => 'Play' }))
    expect(parse(vue)).toEqual(parse(react))
  })

  it('passes the same attributes through once mounted', async () => {
    const reactHost = document.createElement('div')
    document.body.append(reactHost)
    const root = createRoot(reactHost)
    root.render(createElement(ReactGlassButton, { ...attributes, tier: 'css' }, 'Play'))
    const vueHost = await mount(() => h(GlassButton, { ...attributes, tier: 'css' }, { default: () => 'Play' }))
    await reactRendered(reactHost)
    expect(shapes(vueHost)).toEqual(shapes(reactHost))
    root.unmount()
    reactHost.remove()
    cleanup()
  })
})

describe('GlassCard next to the React one', () => {
  const looks = [
    {},
    { material: 'tinted' },
    { tint: 0.3 },
    { blur: 0 },
    { tint: 1.4, blur: -2 },
    { material: 'tinted', tint: 0.3, blur: 8 },
  ] as const

  for (const look of looks) {
    const name = JSON.stringify(look)

    it(`renders the same markup on the server: ${name}`, async () => {
      const react = renderReact(createElement(ReactGlassCard, { ...look, className: 'x', id: 'c' }, 'Istanbul'))
      const vue = await renderVue(h(GlassCard, { ...look, class: 'x', id: 'c' }, { default: () => 'Istanbul' }))
      expect(parse(vue)).toEqual(parse(react))
    })

    it(`makes the same DOM once mounted: ${name}`, async () => {
      const reactHost = document.createElement('div')
      document.body.append(reactHost)
      const root = createRoot(reactHost)
      root.render(createElement(ReactGlassCard, { ...look, className: 'x', id: 'c', tier: 'css' }, 'Istanbul'))
      const vueHost = await mount(() =>
        h(GlassCard, { ...look, class: 'x', id: 'c', tier: 'css' }, { default: () => 'Istanbul' }),
      )
      await reactRendered(reactHost)
      expect(shapes(vueHost)).toEqual(shapes(reactHost))
      expect(vueHost.querySelector('div')?.dataset['glassTier']).toBe('css')
      root.unmount()
      reactHost.remove()
      cleanup()
    })
  }

  it('passes the same attributes and style through', async () => {
    const attributes = { 'aria-label': 'Weather', role: 'group', id: 'c' } as const
    const react = renderReact(createElement(ReactGlassCard, { ...attributes, style: { width: 200 }, tint: 0.5 }, 'Hi'))
    const vue = await renderVue(
      h(GlassCard, { ...attributes, style: { width: '200px' }, tint: 0.5 }, { default: () => 'Hi' }),
    )
    expect(parse(vue)).toEqual(parse(react))
  })
})
