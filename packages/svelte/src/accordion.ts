import type { AccordionEntry, AccordionVariant } from '@skylence-ai/liquidglass'
import { getContext, setContext } from 'svelte'

/** What the parts of one accordion share: how it is set up, what is open, and the steps. */
export type Root = {
  readonly variant: AccordionVariant
  readonly value: readonly string[]
  readonly entries: readonly AccordionEntry[]
  step(offset: -1 | 1): void
  close(): void
}
/** What the parts of one item share. */
export type Item = {
  readonly open: boolean
  readonly disabled: boolean
  readonly trigger: string
  readonly panel: string
}

const ROOT = Symbol('GlassAccordion')
const ITEM = Symbol('GlassAccordionItem')

export function shareRoot(root: Root): void {
  setContext(ROOT, root)
}
export const rootAround = (): Root | undefined => getContext<Root | undefined>(ROOT)
export function shareItem(item: Item): void {
  setContext(ITEM, item)
}
export const itemAround = (): Item | undefined => getContext<Item | undefined>(ITEM)
