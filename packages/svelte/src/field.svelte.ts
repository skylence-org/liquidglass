import { tick, untrack } from 'svelte'

/** Writes `value` into the input and, where it is its owner's (`owned`), into its `value` attribute: what a form reset goes back to, as React does for a controlled input. */
function writeValue(input: HTMLInputElement, value: string, owned: boolean): void {
  // A number still being typed ("1.") is left as it is written while it means the same.
  const typing = input.type === 'number' && input.ownerDocument.activeElement === input
  if (typing && input.value !== '' && Number(input.value) === Number(value)) return
  if (input.value !== value) input.value = value
  if (owned && !typing && input.getAttribute('value') !== value) input.setAttribute('value', value)
}

/**
 * Keeps a native input at what its bound prop says (`given`; undefined for an input of its own). It is
 * written when the prop changes, and by the function this returns, for after an event of the input's:
 * an owner that refuses the change (a function binding whose setter does not take it) leaves the prop
 * as it was, so nothing would write it. Call it while a component is set up.
 */
export function keep(
  input: () => HTMLInputElement | null | undefined,
  given: () => boolean | string | number | undefined,
): () => Promise<void> {
  // An input of its own has its text written into the prop too, for a binding: its attribute stays its default.
  const owned = untrack(given) !== undefined
  const write = (): void => {
    const node = input()
    const value = given()
    if (node === null || node === undefined || value === undefined) return
    if (typeof value !== 'boolean') writeValue(node, String(value), owned)
    else if (node.checked !== value) node.checked = value
  }
  $effect(write)
  // The text it starts with came as an attribute, which leaves the caret before it: written once, it is after it, as in
  // any other input.
  $effect(() => {
    const node = input()
    if (!node || node.selectionStart === null || node.ownerDocument.activeElement === node) return
    const { value } = node
    node.value = ''
    node.value = value
  })
  return async () => {
    await tick()
    write()
  }
}
