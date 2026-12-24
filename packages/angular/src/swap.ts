import { Directive } from '@angular/core'
import { createSwap } from '@skylence-ai/liquidglass'

import { hostElement, made } from './made.ts'

/**
 * A label of your own that changes inside glass, as Liquid Glass UI's GlassSwap: when what it holds becomes something
 * else, plain text comes in letter by letter, each letter out of a blur and the dark, and anything else (an icon)
 * rises in as one piece out of a soft blur. Nothing plays for what was there from the start, nor under reduced
 * motion, and a screen reader has the new text at once and whole. A glass button and the items of a button group
 * do this by themselves: `<span lgGlassSwap>{{ label() }}</span>`.
 */
@Directive({ selector: 'span[lgGlassSwap]', host: { 'data-glass-swap': '' } })
export class GlassSwap {
  protected readonly swap = made(
    hostElement(),
    () => ({}),
    (node) => createSwap(node),
  )
}
