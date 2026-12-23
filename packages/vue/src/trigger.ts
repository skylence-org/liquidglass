import { cloneVNode, Comment, h, mergeProps, type Component, type Ref, type Slots, type VNode } from 'vue'

type Attrs = Record<string, unknown>

/** The element a ref is given: itself, or a component's own. */
function elementOf(held: unknown): HTMLElement | null {
  if (held instanceof HTMLElement) return held
  if (typeof held !== 'object' || held === null || !('$el' in held)) return null
  return held.$el instanceof HTMLElement ? held.$el : null
}

/**
 * The button that opens a popup: `button` with the attributes given, or (`asChild`) the one element in the
 * default slot. `marks` are what it has as a trigger, `click` what a press does after the owner's own
 * listeners (where the core does not hear it itself), and `trigger` is given the element, so that a press on it is never a press outside.
 */
export function triggerOf(
  button: Component,
  {
    asChild,
    attrs,
    slots,
    marks,
    click,
    trigger,
  }: {
    asChild: boolean
    attrs: Attrs
    slots: Slots
    marks: Attrs
    click?: ((event: MouseEvent) => void) | undefined
    trigger: Ref<HTMLElement | null>
  },
): VNode {
  const ref = (held: unknown): void => {
    trigger.value = elementOf(held)
  }
  const press = click === undefined ? { ref } : { onClick: click, ref }
  if (!asChild) return h(button, mergeProps(marks, attrs, press), { ...slots })
  const [own, ...more] = (slots['default']?.() ?? []).filter((node) => node.type !== Comment)
  if (own === undefined || more.length > 0) throw new Error('A trigger with asChild takes one element.')
  return cloneVNode(own, mergeProps(marks, { onClick: attrs['onClick'] }, press), true)
}
