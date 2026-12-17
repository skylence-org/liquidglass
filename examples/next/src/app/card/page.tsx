import type { Metadata } from 'next'

import { CardDemo } from '@/components/card-demo'

export const metadata: Metadata = { title: 'Card · liquidglass' }

export default function Page() {
  return (
    <>
      <h1>Card</h1>
      <p className="lede">GlassCard, clear over the canvas and tinted.</p>
      <CardDemo />
    </>
  )
}
