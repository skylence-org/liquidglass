import type { Metadata } from 'next'

import { GlassDemo } from '@/components/glass-demo'

export const metadata: Metadata = { title: 'Glass · liquidglass' }

export default function Page() {
  return (
    <>
      <h1>Glass</h1>
      <p className="lede">A div of glass over a painted canvas, and one tinted glass with no picture.</p>
      <GlassDemo />
    </>
  )
}
