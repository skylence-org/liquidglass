'use client'

import { GlassCard } from '@skylence-ai/liquidglass-react'
import { useRef } from 'react'

import { Backdrop } from './backdrop'

export function CardDemo() {
  const backdrop = useRef<HTMLCanvasElement | null>(null)
  return (
    <div className="stage">
      <Backdrop ref={backdrop} />
      <div className="row">
        <GlassCard backdrop={backdrop} className="card">
          <h2>Clear card</h2>
          <p>Frosts and tints the picture behind it, so the text stays readable.</p>
        </GlassCard>
        <GlassCard
          material="tinted"
          className="card"
          style={{ backgroundColor: 'rgba(20, 22, 26, 0.55)', color: '#fff' }}
        >
          <h2>Tinted card</h2>
          <p>Glass in the card's own colour, with no picture behind it.</p>
        </GlassCard>
      </div>
    </div>
  )
}
