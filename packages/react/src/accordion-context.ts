import type { AccordionEntry, AccordionVariant } from '@skylence-ai/liquidglass'
import { createContext, type Context } from 'react'

/** What the parts of one accordion share: how it is set up, what is open, and the steps. */
export type Root = {
  variant: AccordionVariant
  value: string[]
  entries: AccordionEntry[]
  step: (offset: -1 | 1) => void
  close: () => void
}

/** What the parts of one item share. */
export type Item = { value: string; open: boolean; disabled: boolean; trigger: string; panel: string }

export const RootContext: Context<Root | null> = createContext<Root | null>(null)
export const ItemContext: Context<Item | null> = createContext<Item | null>(null)
