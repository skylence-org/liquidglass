import { Component, signal } from '@angular/core'
import { GlassSwitch } from '@skylence-ai/liquidglass-angular'

@Component({
  selector: 'app-switch',
  imports: [GlassSwitch],
  template: `
    <h1>Switch</h1>
    <p class="lede">GlassSwitch in three sizes, controlled and not, over a flat colour.</p>
    <div class="panel">
      <label>
        <span lgGlassSwitch [(checked)]="notifications" aria-label="Notifications"></span>
        Notifications are {{ notifications() ? 'on' : 'off' }}
      </label>
      <label>
        <span lgGlassSwitch size="sm" defaultChecked aria-label="Small"></span>
        Small
      </label>
      <label>
        <span lgGlassSwitch size="lg" color="#34c759" aria-label="Large and green"></span>
        Large and green
      </label>
    </div>
  `,
})
export class SwitchPage {
  protected readonly notifications = signal(true)
}
