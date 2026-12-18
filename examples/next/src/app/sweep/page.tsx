import type { Metadata } from 'next'

import { SweepDemo } from '@/components/sweep-demo'

export const metadata: Metadata = { title: 'Sweep · liquidglass' }

export default function Page() {
  return (
    <>
      <h1>Sweep</h1>
      <p className="lede">
        A wave crosses the page as the route changes, or as the theme turns (page-effects, `sweepPage`). Without WebGL2
        a band plays instead; under reduced motion the page cross-fades.
      </p>
      <SweepDemo />
    </>
  )
}
