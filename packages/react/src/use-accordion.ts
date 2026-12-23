import {
  createAccordion,
  type AccordionEntry,
  type GlassAccordion as CoreAccordion,
  type GlassAccordionOptions,
  type GlassOptics,
} from '@skylence-ai/liquidglass'
import { useLayoutEffect, useRef, useState, type RefObject } from 'react'

import { sourceOf, type SourceBackdrop } from './use-glass.ts'

/** A JSON.stringify replacer that writes every object's keys in order, so the same optics written in another key order read the same. */
function sortKeys(_key: string, value: unknown): unknown {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return value
  return Object.fromEntries(Object.entries(value).toSorted(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
}

/** What the accordion is made with: everything but what is open (that is the state's, and answered to). */
type Made = Omit<GlassAccordionOptions, 'value' | 'defaultValue' | 'onValueChange' | 'onItemsChange' | 'backdrop'>
export type Setup = { [K in keyof Made]?: Made[K] | undefined } & { backdrop?: SourceBackdrop }

/** What `createAccordion` is given from the setup (the optics as the effect read them). */
function optionsOf(setup: Setup, shown: string | undefined): GlassAccordionOptions {
  const { variant, multiple, collapsible, bounce, tempo, tint, blur, live, tier } = setup
  const source = sourceOf(setup.backdrop)
  return {
    ...(variant === undefined ? {} : { variant }),
    ...(multiple === undefined ? {} : { multiple }),
    ...(collapsible === undefined ? {} : { collapsible }),
    ...(bounce === undefined ? {} : { bounce }),
    ...(tempo === undefined ? {} : { tempo }),
    ...(tint === undefined ? {} : { tint }),
    ...(blur === undefined ? {} : { blur }),
    // The optics given, read back from what the effect hangs on.
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion
    ...(shown === undefined ? {} : { optics: JSON.parse(shown) as GlassOptics }),
    ...(source === undefined ? {} : { backdrop: source }),
    ...(live === undefined ? {} : { live }),
    ...(tier === undefined ? {} : { tier }),
  }
}

/**
 * Makes the accordion of the element in `root`, and keeps what is open in step with `value`. The accordion
 * is controlled from here, always: it asks (`ask`), and the state answers. Returns it, and its items.
 */
export function useAccordion(
  root: RefObject<HTMLElement | null>,
  setup: Setup,
  value: string[],
  ask: (next: string[]) => void,
): { made: RefObject<CoreAccordion | null>; entries: AccordionEntry[] } {
  const made = useRef<CoreAccordion | null>(null)
  const [entries, setEntries] = useState<AccordionEntry[]>([])
  // Read by the accordion when a press asks, not when it was made.
  const latest = useRef({ value, ask })
  latest.current = { value, ask }
  const { optics } = setup
  const shown = optics === undefined ? undefined : JSON.stringify(optics, sortKeys)
  useLayoutEffect(() => {
    const node = root.current
    const accordion =
      node === null
        ? null
        : createAccordion(node, {
            ...optionsOf(setup, shown),
            value: latest.current.value,
            onValueChange: (next) => {
              latest.current.ask(next)
            },
            onItemsChange: setEntries,
          })
    made.current = accordion
    return () => {
      accordion?.destroy()
      made.current = null
    }
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- the setup is read through its parts and `shown`.
  }, [root, ...Object.values({ ...setup, optics: shown })])
  // What is open is the state's: a change of it moves the cards.
  const key = value.join('\u0000')
  useLayoutEffect(() => {
    made.current?.setValue(latest.current.value)
  }, [key])
  return { made, entries }
}
