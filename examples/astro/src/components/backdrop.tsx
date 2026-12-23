import { useLayoutEffect, type RefObject } from 'react'

import { paint } from '../scripts/backdrop'

/**
 * The picture under an island's glass. The glass takes it as its backdrop, and the canvas is painted in a layout
 * effect, before the glass (an effect of the island) reads it.
 */
export function Backdrop({ ref }: { ref: RefObject<HTMLCanvasElement | null> }) {
  useLayoutEffect(() => {
    if (ref.current !== null) paint(ref.current)
  }, [ref])
  return <canvas ref={ref} className="backdrop" width={960} height={540} aria-hidden="true" />
}
