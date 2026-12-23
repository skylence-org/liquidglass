import type { AccordionEntry, AccordionVariant } from '@skylence-ai/liquidglass'
import { createContext, type Accessor, type Context } from 'solid-js'

/** What the parts of one accordion share: how it is set up, what is open, and the steps. */
export type Root = {
  variant: Accessor<AccordionVariant>
  value: Accessor<string[]>
  entries: Accessor<AccordionEntry[]>
  step: (offset: -1 | 1) => void
  close: () => void
}

/** What the parts of one item share. */
export type Item = { open: Accessor<boolean>; disabled: Accessor<boolean>; trigger: string; panel: string }

export const RootContext: Context<Root | undefined> = createContext<Root>()
export const ItemContext: Context<Item | undefined> = createContext<Item>()
