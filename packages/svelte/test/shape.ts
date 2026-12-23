export type Shape = string | { name: string; attributes: [string, string][]; children: Shape[] }

/** The ids each framework makes (useId, $props.id) and the ones the glass package counts, all written the same. */
const GENERATED = /«r[0-9a-z]+»|:r[0-9a-z]+:|_[rR]_[0-9a-z]+_|\b[cs]\d+\b|\b(?<=glass-(?:[a-z-]+-)?)\d+\b/gu

/** A style with its spaces and its last semicolon left out: each framework writes these its own way. */
const plainStyle = (value: string): string =>
  value
    .split(';')
    .map((declaration) => declaration.trim().replace(/\s*:\s*/u, ':'))
    .filter((declaration) => declaration !== '')
    .join(';')

const attributesOf = (attributes: [string, string][]): [string, string][] =>
  attributes
    .map(([name, value]): [string, string] => [
      // (React's server keeps the case of its props; HTML has none.)
      name.toLowerCase(),
      (name === 'style' ? plainStyle(value) : value).replaceAll(GENERATED, '#'),
    ])
    .toSorted(([a], [b]) => a.localeCompare(b))

/** Adds a child, text to the text before it: where a framework splits a text is its own. */
function add(children: Shape[], child: Shape): void {
  const last = children.at(-1)
  if (typeof child === 'string' && typeof last === 'string') children[children.length - 1] = last + child
  else if (child !== '') children.push(child)
}

/** The shapes of what is inside `node`: elements and text, without the comments and the empty text Svelte anchors its blocks with. */
export function shapes(node: Node): Shape[] {
  const children: Shape[] = []
  for (const child of node.childNodes) {
    if (child instanceof Element) add(children, shapeOf(child))
    else if (child.nodeType === Node.TEXT_NODE) add(children, child.textContent ?? '')
  }
  return children
}

function shapeOf(element: Element): Shape {
  const attributes = attributesOf([...element.attributes].map((a): [string, string] => [a.name, a.value]))
  // What an input shows is not in its attributes.
  if (element instanceof HTMLInputElement)
    attributes.push(['(value)', element.value], ['(checked)', String(element.checked)])
  if (element instanceof HTMLSelectElement) attributes.push(['(value)', element.value])
  return { name: element.localName, attributes, children: shapes(element) }
}

const TOKEN =
  /<(?<close>\/?)(?<name>[a-z][\w-]*)(?<attributes>(?:\s+[^\s=>"/]+(?:="[^"]*")?)*)\s*(?<end>\/?)>|(?<text>[^<]+)/giu
const ATTRIBUTE = /(?<name>[^\s=>"/]+)(?:="(?<value>[^"]*)")?/gu
const EMPTY = new Set(['br', 'img', 'input'])
const ENTITIES: Record<string, string> = { '&amp;': '&', '&quot;': '"', '&#x27;': "'", '&lt;': '<', '&gt;': '>' }
const decode = (text: string): string => text.replaceAll(/&[#\w]+;/gu, (entity) => ENTITIES[entity] ?? entity)

/** The shapes of a server's markup, read without a DOM (these tests run in Node): enough of HTML for what the two servers write. */
export function parse(html: string): Shape[] {
  const root: Shape[] = []
  const open = [root]
  for (const { groups = {} } of html.replaceAll(/<!--.*?-->/gsu, '').matchAll(TOKEN)) {
    const { close, name = '', attributes = '', end, text } = groups
    const into = open.at(-1) ?? root
    if (text !== undefined) add(into, decode(text))
    else if (close === '/') open.pop()
    else {
      const given = [...attributes.matchAll(ATTRIBUTE)].map((a): [string, string] => [
        a.groups?.['name'] ?? '',
        decode(a.groups?.['value'] ?? ''),
      ])
      const children: Shape[] = []
      into.push({ name, attributes: attributesOf(given), children })
      if (end !== '/' && !EMPTY.has(name)) open.push(children)
    }
  }
  return root
}
