import { GlassButton as ReactGlassButton } from '@skylence-ai/liquidglass-react'
import { createElement } from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'

/** The element as markup sees it: its name, its attributes (sorted) and what it holds, in order. */
export type Shape = { name: string; attributes: string[]; text: string; children: (Shape | string)[] }

/**
 * The shape of an element. The attributes that select Angular's directives (`lgGlassButton`,
 * `lgIcon`) are left out: they are the template's own words, as `<GlassButton>` is React's.
 * Angular leaves comments where its blocks are; they draw nothing. Text is compared as it is,
 * whitespace included.
 */
export function shape(element: Element): Shape {
  return {
    name: element.nodeName.toLowerCase(),
    text: element.textContent,
    attributes: [...element.attributes]
      .filter((a) => !['lgglassbutton', 'lgicon'].includes(a.name.toLowerCase()))
      .map((a) => `${a.name}=${a.value}`)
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
