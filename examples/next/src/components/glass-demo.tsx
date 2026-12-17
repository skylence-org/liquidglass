'use client'

import { Glass } from '@skylence-ai/liquidglass-react'
import { useRef } from 'react'

import { Backdrop } from './backdrop'

export function GlassDemo() {
  const backdrop = useRef<HTMLCanvasElement | null>(null)
  return (
    <div className="stage">
      <Backdrop ref={backdrop} />
      <Glass
        backdrop={backdrop}
        className="on-stage"
        style={{ left: '8%', top: '18%', width: '38%', height: '58%', borderRadius: 32 }}
      />
      <Glass
        backdrop={backdrop}
        className="on-stage"
        style={{ left: '56%', top: '10%', width: '28%', height: '28%', borderRadius: '50%' }}
      />
      <Glass
        material="tinted"
        className="on-stage"
        style={{
          left: '56%',
          top: '52%',
          width: '34%',
          height: '30%',
          borderRadius: 24,
          backgroundColor: 'rgba(30, 90, 255, 0.45)',
        }}
      />
    </div>
  )
}
