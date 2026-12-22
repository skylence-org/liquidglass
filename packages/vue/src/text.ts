import { isVNode, type VNodeArrayChildren } from 'vue'

/** The text of a slot, for a label that is text (a badge's flows through its glass as a picture, an action button's is written letter by letter). */
export function textOf(nodes: VNodeArrayChildren): string {
  return nodes
    .map((node) => {
      if (Array.isArray(node)) return textOf(node)
      if (!isVNode(node)) return typeof node === 'string' || typeof node === 'number' ? String(node) : ''
      return Array.isArray(node.children)
        ? textOf(node.children)
        : typeof node.children === 'string'
          ? node.children
          : ''
    })
    .join('')
}
