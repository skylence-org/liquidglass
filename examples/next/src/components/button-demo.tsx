'use client'

import { GlassButton } from '@skylence-ai/liquidglass-react'
import { useRef } from 'react'

import { Backdrop } from './backdrop'

const sizes = ['sm', 'md', 'lg', 'xl'] as const

export function ButtonDemo() {
  const backdrop = useRef<HTMLCanvasElement | null>(null)
  return (
    <div className="stage">
      <Backdrop ref={backdrop} />
      <div className="row">
        {sizes.map((size) => (
          <GlassButton key={size} size={size} backdrop={backdrop}>
            {size}
          </GlassButton>
        ))}
        <GlassButton material="tinted" style={{ backgroundColor: '#3b82f6', color: '#fff' }}>
          tinted
        </GlassButton>
      </div>
    </div>
  )
}
