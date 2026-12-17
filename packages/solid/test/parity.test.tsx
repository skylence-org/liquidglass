import { createElement, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { GlassButton as ReactButton, GlassCard as ReactCard, Glass as ReactGlass } from '@skylence-ai/liquidglass-react'
import { render } from 'solid-js/web'
import { afterEach, describe, expect, it } from 'vite-plus/test'

import { GlassButton, type GlassButtonProps } from '../src/button.tsx'
import { GlassCard, type GlassCardProps } from '../src/card.tsx'
import { Glass } from '../src/glass.tsx'
import { frames } from './helpers.ts'

// The React binding is the reference: for the same props the two render the same DOM. The React
// binding is the published build (dist), whose JSX is React's: see the alias in vite.config.ts.

type Described = string | { tag: string; attributes: Record<string, string>; children: Described[] }

/** Element names, attributes (by name) and child order: what the two must agree on. Markers are not content. */
function shape(node: Node): Described[] {
  if (node instanceof Element) {
    const named = [...node.attributes].map((a): [string, string] => [a.name, a.value])
    const attributes = Object.fromEntries(named.toSorted(([a], [b]) => a.localeCompare(b)))
    return [{ tag: node.localName, attributes, children: [...node.childNodes].flatMap((child) => shape(child)) }]
  }
  return node.nodeType === Node.TEXT_NODE && node.textContent !== '' ? [node.textContent ?? ''] : []
}

/** The raw text of what `shape` described: every text node, whitespace included, in order. */
function textOf(nodes: Described[]): string {
  return nodes.map((node) => (typeof node === 'string' ? node : textOf(node.children))).join('')
}

const hosts: HTMLElement[] = []
const roots: Root[] = []
const disposers: (() => void)[] = []

afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose()
  for (const root of roots.splice(0)) root.unmount()
  for (const host of hosts.splice(0)) host.remove()
})

/** Renders a React node and a Solid view, and gives what each made. */
async function both(
  react: ReactNode,
  solid: () => ReturnType<typeof GlassButton | typeof GlassCard>,
): Promise<[Described[], Described[]]> {
  const [reactHost, solidHost] = [document.createElement('div'), document.createElement('div')]
  document.body.append(reactHost, solidHost)
  hosts.push(reactHost, solidHost)
  const root = createRoot(reactHost)
  roots.push(root)
  root.render(react)
  disposers.push(render(solid, solidHost))
  // React renders after this returns; the css tier is on the element once the glass is made.
  await expect
    .poll(
      () =>
        reactHost.querySelector('[data-glass-tier]') !== null && solidHost.querySelector('[data-glass-tier]') !== null,
    )
    .toBe(true)
  await frames()
  return [shape(reactHost), shape(solidHost)]
}

const sizes = ['sm', 'md', 'lg', 'xl'] as const
const materials = ['clear', 'tinted'] as const
const positions = ['start', 'end'] as const

describe('the same DOM as the React binding', () => {
  for (const size of sizes) {
    for (const material of materials) {
      for (const iconPosition of positions) {
        it(`GlassButton size ${size}, ${material}, icon at the ${iconPosition}`, async () => {
          // The css tier: nothing the glass adds to the element differs between two runs.
          const props = { size, material, iconPosition, tier: 'css' } as const
          const [react, solid] = await both(
            createElement(ReactButton, { ...props, icon: createElement('svg') }, 'Play'),
            () => (
              <GlassButton {...props} icon={<svg />}>
                Play
              </GlassButton>
            ),
          )
          expect(solid).toEqual(react)
          expect(JSON.stringify(react)).toContain(`"data-glass-size":"${size}"`)
        })
      }
    }
  }

  const extras: { name: string; props: GlassButtonProps }[] = [
    { name: 'no props', props: {} },
    { name: 'type submit', props: { type: 'submit' } },
    { name: 'id, title and aria-label', props: { id: 'x', title: 't', 'aria-label': 'Play' } },
    { name: 'disabled', props: { disabled: true } },
    { name: 'not interactive, no pull', props: { interactive: false, pull: false } },
    { name: 'iconPosition start and no icon', props: { iconPosition: 'start' } },
  ]
  for (const { name, props } of extras) {
    it(`GlassButton with ${name}`, async () => {
      const shared = { ...props, tier: 'css' } as const
      const [react, solid] = await both(createElement(ReactButton, shared as never, 'Play'), () => (
        <GlassButton {...shared}>Play</GlassButton>
      ))
      expect(solid).toEqual(react)
    })
  }

  for (const material of materials) {
    it(`Glass, ${material}`, async () => {
      const [react, solid] = await both(createElement(ReactGlass, { material, tier: 'css' }, 'Hello'), () => (
        <Glass material={material} tier="css">
          Hello
        </Glass>
      ))
      expect(solid).toEqual(react)
      expect(JSON.stringify(solid)).toContain('"data-glass":""')
    })
  }

  const looks: GlassCardProps[] = [
    {},
    { material: 'tinted' },
    { tint: 0.3 },
    { blur: 0 },
    { tint: 1.4, blur: -2 },
    { material: 'tinted', tint: 0.3, blur: 8 },
  ]
  for (const look of looks) {
    it(`GlassCard ${JSON.stringify(look)}`, async () => {
      const shared = { ...look, id: 'c', tier: 'css' } as const
      const [react, solid] = await both(
        createElement(ReactCard, { ...shared, className: 'x' } as never, 'Istanbul'),
        () => (
          <GlassCard {...shared} class="x">
            Istanbul
          </GlassCard>
        ),
      )
      expect(solid).toEqual(react)
      expect(JSON.stringify(solid)).toContain('"data-glass-card":""')
    })
  }

  it('GlassCard passes the same attributes and style through', async () => {
    const [react, solid] = await both(
      createElement(
        ReactCard,
        { 'aria-label': 'Weather', role: 'group', tint: 0.5, style: { width: 200 }, tier: 'css' },
        'Hi',
      ),
      () => (
        <GlassCard aria-label="Weather" role="group" tint={0.5} style={{ width: '200px' }} tier="css">
          Hi
        </GlassCard>
      ),
    )
    expect(solid).toEqual(react)
  })

  it('GlassButton has the same textContent as React, whitespace and all', async () => {
    const label = '  Play  \n now '
    const [react, solid] = await both(
      createElement(ReactButton, { tier: 'css', icon: createElement('svg') }, label),
      () => (
        <GlassButton tier="css" icon={<svg />}>
          {label}
        </GlassButton>
      ),
    )
    expect(textOf(solid)).toBe(textOf(react))
    expect(textOf(solid)).toBe(label)
  })
})
