import { nextTick, onMounted, onUpdated, type ShallowRef } from 'vue'

/** Writes `value` into the input, and into its `value` attribute (what a form reset goes back to), as React does for a controlled input. */
function writeValue(input: HTMLInputElement, value: string): void {
  // A number still being typed ("1.") is left as it is written while it means the same.
  const typing = input.type === 'number' && input.ownerDocument.activeElement === input
  if (typing && input.value !== '' && Number(input.value) === Number(value)) return
  if (input.value !== value) input.value = value
  if (!typing && input.getAttribute('value') !== value) input.setAttribute('value', value)
}

/**
 * Keeps a native input at what its owner says (`given`; undefined for an input of its own). Vue
 * writes a property when its prop changes, so a change the owner refuses would stay on the page: it
 * is written after every render, and by the function this returns, for after an event of the
 * input's: it waits for the owner's render first.
 */
export function useControlled(
  input: Readonly<ShallowRef<HTMLInputElement | null>>,
  given: () => boolean | string | number | undefined,
): () => Promise<void> {
  const write = (): void => {
    const node = input.value
    const value = given()
    if (node === null || value === undefined) return
    if (typeof value !== 'boolean') writeValue(node, String(value))
    else if (node.checked !== value) node.checked = value
  }
  onMounted(() => {
    write()
    // The text came as an attribute, which leaves the caret before it: written once, it is after it, as in any other input.
    const node = input.value
    if (node === null || node.selectionStart === null || node.ownerDocument.activeElement === node) return
    const { value } = node
    node.value = ''
    node.value = value
  })
  onUpdated(write)
  return async () => {
    await nextTick()
    write()
  }
}

type Attrs = Record<string, unknown>

/**
 * A component around a native input splits what it is given: `class` and `style` go to the element
 * outside (`look` is added to the style, for what is not undefined), the rest to the input.
 */
export function split(
  attrs: Attrs,
  look: Record<`--${string}`, string | undefined> = {},
): { outside: Attrs; inside: Attrs } {
  const { class: className, style, ...inside } = attrs
  const added = Object.fromEntries(Object.entries(look).filter(([, value]) => value !== undefined))
  // No attribute at all where there is nothing to put in it: the server would write an empty one.
  const outside: Attrs = {}
  if (className !== undefined) outside['class'] = className
  if (Object.keys(added).length > 0) outside['style'] = [style, added]
  else if (style !== undefined) outside['style'] = style
  return { outside, inside }
}
