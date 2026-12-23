import { ChangeDetectionStrategy, Component, effect, input } from '@angular/core'

import { GlassTabs } from './tabs.ts'

/**
 * The panel of the tab of this `value`: shown while that tab is selected. Put it on a `<div>` after the
 * tabs, with a template reference to them: `<div lgGlassTabs #range …></div>`, then
 * `<div lgGlassTabPanel [tabs]="range" value="day">`.
 */
@Component({
  selector: 'div[lgGlassTabPanel]',
  host: {
    role: 'tabpanel',
    tabindex: '0',
    '[attr.id]': 'tabs().panelId(value())',
    '[attr.aria-labelledby]': 'tabs().tabId(value())',
    '[attr.hidden]': "tabs().selected() === value() ? null : ''",
    '[attr.value]': 'null',
  },
  template: '<ng-content />',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GlassTabPanel {
  /** The tabs it belongs to. */
  readonly tabs = input.required<GlassTabs>()
  /** The value of the tab that controls this panel. */
  readonly value = input.required<string>()

  constructor() {
    effect((onCleanup) => {
      onCleanup(this.tabs().join())
    })
  }
}
