export type Shape = string | { name: string; attributes: [string, string][]; children: Shape[] }

/** The ids each framework makes (React's useId, this package's own) and the ones the glass package counts, all written the same. */
const GENERATED =
  /«r[0-9a-z]+»|:r[0-9a-z]+:|_[rR]_[0-9a-z]+_|\b(?:glass-(?:[a-z]+-)*(?:cl-)?|liquidglass-)\d+(?:-\d+)*\b/gu

/**
 * What Angular leaves on an element and React does not: the attribute that puts a component there (`lgGlassSwitch`),
 * and its own marks for hydration (`ngh`, `jsaction`). Nothing else differs.
 */
const ANGULAR = /^(?:lg[a-z]*|ngh|ngskiphydration|ng-version|ng-server-context|jsaction)$/u

/** A style as the two write it: Angular puts the template's own before a component's, React the other way round. */
const plainStyle = (value: string): string =>
  value
    .split(';')
    .map((declaration) => declaration.trim().replace(/\s*:\s*/u, ':'))
    .filter((declaration) => declaration !== '')
    .toSorted()
    .join(';')

/** Adds a child, text to the text before it: where a framework splits a text is its own. */
function add(children: Shape[], child: Shape): void {
  const last = children.at(-1)
  if (typeof child === 'string' && typeof last === 'string') children[children.length - 1] = last + child
  else if (child !== '') children.push(child)
}

/** The shapes of what is inside `node`: elements and text, without the comments Angular marks its places with. */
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
    .filter(({ name }) => !ANGULAR.test(name))
    .map(({ name, value }): [string, string] => [
      name,
      (name === 'style' ? plainStyle(value) : value).replaceAll(GENERATED, '#'),
    ])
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
