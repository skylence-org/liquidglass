'use client'

import { GlassSwitch } from '@skylence-ai/liquidglass-react'
import { useState } from 'react'

export function SwitchDemo() {
  const [notifications, setNotifications] = useState(true)
  return (
    <div className="panel">
      <label>
        <GlassSwitch checked={notifications} onCheckedChange={setNotifications} aria-label="Notifications" />
        Notifications are {notifications ? 'on' : 'off'}
      </label>
      <label>
        <GlassSwitch size="sm" defaultChecked aria-label="Small" />
        Small
      </label>
      <label>
        <GlassSwitch size="lg" color="#34c759" aria-label="Large and green" />
        Large and green
      </label>
    </div>
  )
}
