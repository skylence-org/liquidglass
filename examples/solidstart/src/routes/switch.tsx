import { GlassSwitch } from '@skylence-ai/liquidglass-solid'
import { Title } from '@solidjs/meta'
import { createSignal } from 'solid-js'

export default function SwitchPage() {
  const [notifications, setNotifications] = createSignal(true)
  return (
    <>
      <Title>Switch · liquidglass</Title>
      <h1>Switch</h1>
      <p class="lede">GlassSwitch in three sizes, controlled and not, over a flat colour.</p>
      <div class="panel">
        <label>
          <GlassSwitch checked={notifications()} onCheckedChange={setNotifications} aria-label="Notifications" />
          Notifications are {notifications() ? 'on' : 'off'}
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
    </>
  )
}
