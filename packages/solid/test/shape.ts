export type Shape = string | { name: string; attributes: [string, string][]; children: Shape[] }

/** The ids each framework makes (useId, createUniqueId) and the ones the glass package counts, all written the same. */
const GENERATED =
  /«r[0-9a-z]+»|:r[0-9a-z]+:|_[rR]_[0-9a-z]+_|\b(?:glass-(?:[a-z]+-)*(?:cl-)?|liquidglass-)\d+(?:-\d+)*\b/gu

/** A style with its spaces and its last semicolon left out: each framework writes these its own way. */
const plainStyle = (value: string): string =>
  value
    .split(';')
    .map((declaration) => declaration.trim().replace(/\s*:\s*/u, ':'))
    .filter((declaration) => declaration !== '')
    .join(';')

/** An attribute's value as every framework writes it. (Solid's server ends a class with a space.) */
const plain = (name: string, value: string): string =>
  name === 'style' ? plainStyle(value) : name === 'class' ? value.trim() : value

/** Adds a child, text to the text before it: where a framework splits a text is its own. */
function add(children: Shape[], child: Shape): void {
  const last = children.at(-1)
  if (typeof child === 'string' && typeof last === 'string') children[children.length - 1] = last + child
  else if (child !== '') children.push(child)
}

/** The shapes of what is inside `node`: elements and text, without the comments Solid marks its places with. */
export function shapes(node: Node): Shape[] {
  const children: Shape[] = []
  for (const child of node.childNodes) {
    if (child instanceof Element) add(children, shapeOf(child))
    else if (child.nodeType === Node.TEXT_NODE) add(children, child.textContent ?? '')
  }
  return children
}

function shapeOf(element: Element): Shape {
  const attributes = [...element.attributes]
    // Solid's own, for hydration.
    .filter(({ name }) => name !== 'data-hk')
    .map(({ name, value }): [string, string] => [name, plain(name, value).replaceAll(GENERATED, '#')])
    .toSorted(([a], [b]) => a.localeCompare(b))
  // What an input shows is not in its attributes.
  if (element instanceof HTMLInputElement)
    attributes.push(['(value)', element.value], ['(checked)', String(element.checked)])
  return { name: element.localName, attributes, children: shapes(element) }
}

/** The DOM a server's markup parses to. */
export function parse(html: string): Shape[] {
  const template = document.createElement('template')
  template.innerHTML = html
  return shapes(template.content)
}
