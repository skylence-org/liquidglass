import type { Metadata } from 'next'

import { SweepDemo } from '@/components/sweep-demo'

export const metadata: Metadata = { title: 'Sweep · liquidglass' }

export default function Page() {
  return (
    <>
      <h1>Sweep</h1>
      <p className="lede">
        The header's toggle turns the theme behind a wave (page-effects, `turnTheme`). The button here changes the route
        behind one (`useSweepNavigate`): the new page is revealed as the wave crosses. Without WebGL2 a band plays
        instead; under reduced motion the page cross-fades.
      </p>
      <SweepDemo />
    </>
  )
}
