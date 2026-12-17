'use client'

import { GlassButton } from '@skylence-ai/liquidglass-react'
import { gatherPage } from '@skylence-ai/liquidglass/page-effects'
import { useRef } from 'react'

import { Backdrop } from './backdrop'

export function LeanDemo() {
  const backdrop = useRef<HTMLCanvasElement | null>(null)
  return (
    <div className="stage">
      <Backdrop ref={backdrop} />
      <div className="row">
        <GlassButton
          backdrop={backdrop}
          onClick={(event) => {
            // The page leans in towards the button and ripples; the button itself is left as it is.
            const box = event.currentTarget.getBoundingClientRect()
            gatherPage({ x: box.left + box.width / 2, y: box.top + box.height / 2 }, { keep: event.currentTarget })
          }}
        >
          Lean the page
        </GlassButton>
      </div>
    </div>
  )
}
