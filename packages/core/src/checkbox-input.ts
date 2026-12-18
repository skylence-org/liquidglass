/*!
 * Ported from Liquid Glass UI's Checkbox
 * (github.com/bilalgursen/liquid-glass, ce60ac1: controls/Checkbox.tsx). MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen; full
 * notice in switch-shader.ts.
 */

/** What a checkbox hears (checkbox.ts) besides its input: a pointer pressing it, and what marks it. */

import type { CheckboxShape, CheckboxSize, CheckboxState } from './checkbox-look.ts'

/**
 * A pointer on the box, as their Checkbox hears it: pressed from the press until it is let go,
 * cancelled or leaves the box. A press focuses the input (no focus ring, as a native press gives
 * none); the click that follows is the input's own. Returns what stops it.
 */
export function press(
  element: HTMLElement,
  input: HTMLInputElement,
  state: CheckboxState,
  wake: () => void,
): () => void {
  const down = (event: PointerEvent): void => {
    // (:disabled, not .disabled: an input in a disabled fieldset is disabled too.)
    if (input.matches(':disabled') || event.button !== 0) return
    // As the switch does: the pointer's own mousedown would take the focus away again where a press
    // gives a checkbox none (Safari on macOS). The click that follows is still the input's own.
    event.preventDefault()
    input.focus({ preventScroll: true, focusVisible: false })
    state.pressed = true
    wake()
  }
  const up = (): void => {
    if (!state.pressed) return
    state.pressed = false
    wake()
  }
  const types = ['pointerup', 'pointerleave', 'pointercancel'] as const
  element.addEventListener('pointerdown', down)
  for (const type of types) element.addEventListener(type, up)
  return () => {
    element.removeEventListener('pointerdown', down)
    for (const type of types) element.removeEventListener(type, up)
  }
}

/** Marks the element as a checkbox of this size, shape and colour, and returns what puts it back as it was. */
export function remember(
  element: HTMLElement,
  { size, shape, color }: { size: CheckboxSize; shape: CheckboxShape; color: string | undefined },
): () => void {
  const { dataset, style } = element
  // The css tier draws the box in the colour the glass does.
  const hadColor = style.getPropertyValue('--glass-checkbox-color')
  if (color !== undefined) style.setProperty('--glass-checkbox-color', color)
  const had = {
    glassCheckbox: Object.hasOwn(dataset, 'glassCheckbox'),
    glassSize: Object.hasOwn(dataset, 'glassSize'),
    glassShape: Object.hasOwn(dataset, 'glassShape'),
  }
  if (!had.glassCheckbox) dataset['glassCheckbox'] = ''
  if (!had.glassSize) dataset['glassSize'] = size
  if (!had.glassShape) dataset['glassShape'] = shape
  return () => {
    // Put back only what is still ours: a framework may have set the colour since.
    if (color !== undefined && style.getPropertyValue('--glass-checkbox-color') === color) {
      if (hadColor === '') style.removeProperty('--glass-checkbox-color')
      else style.setProperty('--glass-checkbox-color', hadColor)
    }
    delete dataset['glassTier']
    for (const key of ['glassCheckbox', 'glassSize', 'glassShape'] as const) if (!had[key]) delete dataset[key]
  }
}
