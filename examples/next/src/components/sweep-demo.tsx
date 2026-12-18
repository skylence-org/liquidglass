'use client'

import { GlassButton, useSweepNavigate } from '@skylence-ai/liquidglass-react'
import { usePathname, useRouter } from 'next/navigation'
import { useRef } from 'react'

import { Backdrop } from './backdrop'

export function SweepDemo() {
  const backdrop = useRef<HTMLCanvasElement | null>(null)
  const router = useRouter()
  const pathname = usePathname()
  // The wave crosses the screen while the route commits, with the new page behind it.
  const go = useSweepNavigate((href) => router.push(href), pathname)
  return (
    <div className="stage">
      <Backdrop ref={backdrop} />
      <div className="row">
        <GlassButton backdrop={backdrop} onClick={(event) => void go('/card', event.currentTarget)}>
          Sweep to Card
        </GlassButton>
      </div>
    </div>
  )
}
