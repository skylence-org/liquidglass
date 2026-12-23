import { flushSync } from 'react-dom'
import { createRoot, type Root } from 'react-dom/client'
import { createElement } from 'react'
import { afterEach, describe, expect, it } from 'vite-plus/test'

import { GlassButton as ReactButton, GlassCard as ReactCard, Glass as ReactGlass } from '../../react/src/index.ts'
import Wrap from './fixtures/Wrap.svelte'
import WrapButton from './fixtures/WrapButton.svelte'
import WrapCard from './fixtures/WrapCard.svelte'
import { cleanup, render } from './helpers.ts'
import { shapes, type Shape } from './shape.ts'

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

/** What Svelte rendered, once its glass is on: a tick after the mount. */
async function svelteShapes(host: HTMLElement): Promise<Shape[]> {
  await expect.poll(() => host.querySelector('[data-glass-tier]')).not.toBeNull()
  return shapes(host)
}

/** What React renders for these props, once its effects have run: every attribute, the style with them. */
function reactShapes(
  type: typeof ReactButton | typeof ReactCard | typeof ReactGlass,
  props: Record<string, unknown>,
  label: string,
): Shape[] {
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  roots.push({ root, host })
  flushSync(() => {
    root.render(createElement(type as typeof ReactButton, props, label))
  })
  return shapes(host)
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
        it(`GlassButton size ${size}, material ${named(material)}, icon at the ${iconPosition}`, async () => {
          const options = { ...optionsOf(material), size, iconPosition }
          const react = reactShapes(ReactButton, { ...options, icon: createElement('svg') }, 'Play')
          const host = render(WrapButton, { ...options, withIcon: true, text: 'Play' })
          expect(await svelteShapes(host)).toEqual(react)
          expect(firstOf(host).localName).toBe('button')
        })
      }
    }
  }

  it('GlassButton with no icon and the defaults', async () => {
    const react = reactShapes(ReactButton, { tier: 'css' }, 'Play')
    expect(await svelteShapes(render(WrapButton, { tier: 'css', text: 'Play' }))).toEqual(react)
  })

  it('GlassButton textContent is the label alone, for every icon case', () => {
    const host = render(WrapButton, { tier: 'css', text: 'Play', withIcon: true, iconPosition: 'start' })
    expect(firstOf(host).textContent).toBe('Play')
    expect(firstOf(render(WrapButton, { tier: 'css', text: 'Play', withIcon: true })).textContent).toBe('Play')
    expect(firstOf(render(WrapButton, { tier: 'css', text: 'Play' })).textContent).toBe('Play')
  })

  it('GlassButton passes everything else to the button, and type=submit', async () => {
    const react = reactShapes(
      ReactButton,
      { tier: 'css', id: 'b', 'aria-label': 'Go', title: 'Go on', disabled: true, tabIndex: 3, type: 'submit' },
      'Play',
    )
    const host = render(WrapButton, {
      tier: 'css',
      text: 'Play',
      id: 'b',
      'aria-label': 'Go',
      title: 'Go on',
      disabled: true,
      tabindex: 3,
      type: 'submit',
    })
    expect(await svelteShapes(host)).toEqual(react)
  })

  it('GlassButton lets a user data-glass-size win, as React does', async () => {
    const react = reactShapes(ReactButton, { tier: 'css', size: 'sm', 'data-glass-size': 'lg' }, 'Play')
    const host = render(WrapButton, { tier: 'css', text: 'Play', size: 'sm', 'data-glass-size': 'lg' })
    expect(await svelteShapes(host)).toEqual(react)
    expect(host.querySelector('[data-glass-size="lg"]')).not.toBeNull()
  })

  for (const material of [undefined, 'tinted'] as const) {
    it(`Glass, material ${named(material)}`, async () => {
      const options = optionsOf(material)
      const react = reactShapes(ReactGlass, options, 'Hello')
      expect(await svelteShapes(render(Wrap, { ...options, text: 'Hello' }))).toEqual(react)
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
    it(`GlassCard ${JSON.stringify(look)}`, async () => {
      const options = { ...look, tier: 'css', id: 'c' } as const
      const react = reactShapes(ReactCard, { ...options, className: 'x' }, 'Istanbul')
      const host = render(WrapCard, { ...options, class: 'x', text: 'Istanbul' })
      expect(await svelteShapes(host)).toEqual(react)
      expect(host.querySelector('[data-glass-card=""]')).not.toBeNull()
    })
  }

  it('GlassCard passes everything else to the div', async () => {
    const react = reactShapes(
      ReactCard,
      { tier: 'css', id: 'c', 'aria-label': 'Weather', role: 'group', tint: 0.5 },
      'Hi',
    )
    const host = render(WrapCard, {
      tier: 'css' as const,
      id: 'c',
      'aria-label': 'Weather',
      role: 'group',
      tint: 0.5,
      text: 'Hi',
    })
    expect(await svelteShapes(host)).toEqual(react)
  })
})
