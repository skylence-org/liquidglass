import { createEffect, onMount, untrack, type ComponentProps, type ResolvedChildren } from 'solid-js'

/** Calls an event handler as Solid takes them: a function, or a function and the data it is given first. */
export function hear<E extends Event>(
  handler: ((event: E) => void) | { 0: (data: never, event: E) => void; 1: unknown } | undefined,
  event: E,
): void {
  if (typeof handler === 'function') handler(event)
  // The data is the handler's own, whatever its type.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  else handler?.[0](handler[1] as never, event)
}

/** Gives an element to the `ref` a component was passed: Solid makes a function of a variable too. */
export function give<E extends Element>(ref: E | ((node: E) => void) | undefined, node: E): void {
  if (typeof ref === 'function') ref(node)
}

/** Writes `value` into the input, and into its `value` attribute (what a form reset goes back to), as React does for a controlled input. */
function writeValue(input: HTMLInputElement, value: string): void {
  // A number still being typed ("1.") is left as it is written while it means the same.
  const typing = input.type === 'number' && input.ownerDocument.activeElement === input
  if (typing && input.value !== '' && Number(input.value) === Number(value)) return
  if (input.value !== value) input.value = value
  if (!typing && input.getAttribute('value') !== value) input.setAttribute('value', value)
}

/**
 * Keeps a native input at what its owner says (`given`; undefined for an input of its own). Solid writes a
 * property when what it is read from changes, so a change the owner refuses would stay on the page: the
 * function this returns writes it again, for after an event of the input's (Solid has run what the event
 * changed by then).
 */
export function keep(
  input: () => HTMLInputElement | undefined,
  given: () => boolean | string | number | undefined,
): () => void {
  const write = (): void => {
    const node = input()
    const value = given()
    if (node === undefined || value === undefined) return
    if (typeof value !== 'boolean') writeValue(node, String(value))
    else if (node.checked !== value) node.checked = value
  }
  createEffect(write)
  // The text it starts with came as an attribute, which leaves the caret before it: written once, it is after it, as in
  // any other input.
  onMount(() => {
    const node = input()
    if (node === undefined || node.selectionStart === null || node.ownerDocument.activeElement === node) return
    const { value } = node
    node.value = ''
    node.value = value
  })
  return () => {
    untrack(write)
  }
}

/** The custom properties that have a value, as a style takes them. */
const set = (look: Record<`--${string}`, string | undefined>): [string, string][] =>
  Object.entries(look).filter((entry): entry is [string, string] => entry[1] !== undefined)

type Outside = Pick<ComponentProps<'div'>, 'class' | 'classList' | 'style'>

/** What a component around a native input takes for the element outside, in the order `splitProps` is given it. */
export const outsideKeys = ['class', 'classList', 'style'] as const

/** A style with these custom properties after it. */
function withLook(style: Outside['style'], look: Record<`--${string}`, string | undefined>): Outside['style'] {
  const added = set(look)
  if (added.length === 0) return style
  if (typeof style !== 'string') return { ...style, ...Object.fromEntries(added) }
  return [style.replace(/;\s*$/u, ''), ...added.map(([name, value]) => `${name}:${value}`)].join(';')
}

/**
 * The class and style of the element outside, `look` added to the style. To spread: with nothing to put in
 * one the server writes no attribute, where it would write an empty one.
 */
export function outside(props: Outside, look: Record<`--${string}`, string | undefined> = {}): Outside {
  const style = withLook(props.style, look)
  return {
    ...(props.class === undefined ? {} : { class: props.class }),
    ...(props.classList === undefined ? {} : { classList: props.classList }),
    ...(style === undefined ? {} : { style }),
  }
}

/** The other way round: these custom properties with the style after them, which has the last word. To spread, as `outside` is. */
export function under(look: Record<`--${string}`, string | undefined>, style: Outside['style']): Outside {
  const first = set(look)
  if (first.length === 0) return style === undefined ? {} : { style }
  if (typeof style !== 'string') return { style: { ...Object.fromEntries(first), ...style } }
  return { style: [...first.map(([name, value]) => `${name}:${value}`), style].join(';') }
}

/** What a text given as JSX says: its strings and numbers put together, without what a condition leaves out. */
export function textOf(content: ResolvedChildren): string {
  if (Array.isArray(content)) return content.map((part) => textOf(part)).join('')
  return typeof content === 'string' || typeof content === 'number' ? String(content) : ''
}
