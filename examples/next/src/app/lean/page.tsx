import type { Metadata } from 'next'

import { LeanDemo } from '@/components/lean-demo'

export const metadata: Metadata = { title: 'Lean · liquidglass' }

export default function Page() {
  return (
    <>
      <h1>Lean</h1>
      <p className="lede">
        The page leans in towards the button and ripples (page-effects), drawn by the glass's renderer.
      </p>
      <LeanDemo />
    </>
  )
}
