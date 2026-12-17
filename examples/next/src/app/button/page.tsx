import type { Metadata } from 'next'

import { ButtonDemo } from '@/components/button-demo'

export const metadata: Metadata = { title: 'Button · liquidglass' }

export default function Page() {
  return (
    <>
      <h1>Button</h1>
      <p className="lede">GlassButton in its four sizes over the canvas, and a tinted one.</p>
      <ButtonDemo />
    </>
  )
}
