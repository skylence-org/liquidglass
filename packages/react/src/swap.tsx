import { createSwap } from '@skylence-ai/liquidglass'
import { useEffect, useRef, type ComponentPropsWithRef, type ReactElement } from 'react'

import { useRefs } from './use-glass.ts'

export type GlassSwapProps = ComponentPropsWithRef<'span'>

/**
 * A label of your own that changes inside glass, as Liquid Glass UI's GlassSwap: when what it holds becomes something
 * else, plain text comes in letter by letter, each letter out of a blur and the dark, and anything else (an icon)
 * rises in as one piece out of a soft blur. Nothing plays for what was there from the start, nor under reduced
 * motion, and a screen reader has the new text at once and whole. GlassButton and GlassButtonGroupItem do this by
 * themselves. A `<span>`: every prop goes to it.
 */
export function GlassSwap({ ref, ...props }: GlassSwapProps): ReactElement {
  const element = useRef<HTMLSpanElement | null>(null)
  useEffect(() => {
    const swap = element.current === null ? null : createSwap(element.current)
    return () => {
      swap?.destroy()
    }
  }, [])
  return <span data-glass-swap="" {...props} ref={useRefs(element, ref)} />
}
