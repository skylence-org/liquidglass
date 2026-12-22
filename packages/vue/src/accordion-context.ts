import type { AccordionEntry, AccordionVariant } from '@skylence-ai/liquidglass'
import type { ComputedRef, InjectionKey, Ref } from 'vue'

/** What the parts of one accordion share: how it is set up, what is open, and the steps. */
export type Root = {
  variant: ComputedRef<AccordionVariant>
  value: ComputedRef<string[]>
  entries: Readonly<Ref<AccordionEntry[]>>
  step: (offset: -1 | 1) => void
  close: () => void
}

/** What the parts of one item share. */
export type Item = {
  open: ComputedRef<boolean>
  disabled: ComputedRef<boolean>
  trigger: string
  panel: string
}

export const ROOT: InjectionKey<Root> = Symbol('GlassAccordion')
export const ITEM: InjectionKey<Item> = Symbol('GlassAccordionItem')
