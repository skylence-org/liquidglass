import { GlassButton, GlassCard } from '@skylence-ai/liquidglass-react'
import { useRef, useState } from 'react'

import { Backdrop } from './backdrop'

/** A small island: glass over a picture of its own, and a count that only a hydrated island keeps. */
export function LateDemo({ title, children }: { title: string; children: string }) {
  const backdrop = useRef<HTMLCanvasElement | null>(null)
  const [count, setCount] = useState(0)
  return (
    <div className="stage">
      <Backdrop ref={backdrop} />
      <div className="row">
        <GlassCard backdrop={backdrop} className="card">
          <h2>{title}</h2>
          <p>{children}</p>
        </GlassCard>
        <GlassButton backdrop={backdrop} onClick={() => setCount(count + 1)}>
          {`${title}: ${count}`}
        </GlassButton>
      </div>
    </div>
  )
}
