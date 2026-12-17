import type { Metadata } from 'next'

import { SwitchDemo } from '@/components/switch-demo'

export const metadata: Metadata = { title: 'Switch · liquidglass' }

export default function Page() {
  return (
    <>
      <h1>Switch</h1>
      <p className="lede">GlassSwitch in three sizes, controlled and not, over a flat colour.</p>
      <SwitchDemo />
    </>
  )
}
