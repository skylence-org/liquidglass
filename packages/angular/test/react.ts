import { GlassButton as ReactGlassButton, GlassCard as ReactGlassCard } from '@skylence-ai/liquidglass-react'
import { createElement, type ComponentProps } from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'

/** The element as markup sees it: its name, its attributes (sorted) and what it holds, in order. */
export type Shape = { name: string; attributes: string[]; text: string; children: (Shape | string)[] }

/**
 * The shape of an element. The attributes that select Angular's directives (`lgGlassButton`,
 * `lgGlassCard`, `lgIcon`) are left out: they are the template's own words, as `<GlassButton>` is React's.
 * Angular leaves comments where its blocks are; they draw nothing. Text is compared as it is,
 * whitespace included.
 */
export function shape(element: Element): Shape {
  return {
    name: element.nodeName.toLowerCase(),
    text: element.textContent,
    attributes: [...element.attributes]
      .filter((a) => !['lgglassbutton', 'lgglasscard', 'lgicon'].includes(a.name.toLowerCase()))
      // Angular writes the template's own style before the host's bindings, React the other way round: the same declarations.
      .map(
        (a) =>
          `${a.name}=${
            a.name === 'style'
              ? a.value
                  .split(';')
                  .map((d) => d.trim())
                  .filter(Boolean)
                  .toSorted()
                  .join('; ')
              : a.value
          }`,
      )
      .toSorted(),
    children: [...element.childNodes]
      .filter((n) => n.nodeType !== Node.COMMENT_NODE)
      .map((n) => (n instanceof Element ? shape(n) : (n.textContent ?? ''))),
  }
}

/** React's GlassButton with these props and an svg icon, mounted, its glass on the css tier: its shape. */
export function reactButton(props: Record<string, unknown>, label: string): Shape {
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  flushSync(() => {
    root.render(createElement(ReactGlassButton, { ...props, icon: createElement('svg', { 'data-icon': '' }) }, label))
  })
  const found = host.querySelector('#b')
  if (found === null) throw new Error('no React button')
  const result = shape(found)
  root.unmount()
  host.remove()
  return result
}

/** The props of React's GlassCard. */
export type CardProps = ComponentProps<typeof ReactGlassCard>

/** React's GlassCard with these props, mounted, its glass on the css tier: its shape. */
export function reactCard(props: CardProps, label: string): Shape {
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  flushSync(() => {
    root.render(createElement(ReactGlassCard, props, label))
  })
  const found = host.querySelector('#b')
  if (found === null) throw new Error('no React card')
  const result = shape(found)
  root.unmount()
  host.remove()
  return result
}
