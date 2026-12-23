import type { ButtonGroupSelection } from '@skylence-ai/liquidglass'
import { getContext, setContext } from 'svelte'

/** What the parts of a group read of it, and how a group inside it says it is there. */
export type Choice = {
  readonly selection: ButtonGroupSelection
  readonly picked: readonly string[]
  readonly vertical: boolean
  /** A group is inside this one: this one is only its frame. */
  holds(): void
}

const CHOICE = Symbol('GlassButtonGroup')

export function shareChoice(choice: Choice): void {
  setContext(CHOICE, choice)
}
export const choiceAround = (): Choice | undefined => getContext<Choice | undefined>(CHOICE)
