import type { Metadata } from 'next'

import { ComponentsDemo } from '@/components/components-demo'

export const metadata: Metadata = { title: 'Components · liquidglass' }

export default function Page() {
  return (
    <>
      <h1>Components</h1>
      <p className="lede">One of each component that has no page of its own.</p>
      <ComponentsDemo />
    </>
  )
}
