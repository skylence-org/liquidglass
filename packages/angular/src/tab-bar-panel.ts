import { ChangeDetectionStrategy, Component, effect, input } from '@angular/core'

import { GlassTabBar } from './tab-bar.ts'

/**
 * The panel of the tab of this `value`: shown while that tab is selected, and kept, with its state, while another is.
 * Put it on a `<div>` before the bar, with a template reference to the bar: `<div lgGlassTabBarPanel [bar]="bar"
 * value="home">`, then `<div lgGlassTabBar #bar …></div>`.
 */
@Component({
  selector: 'div[lgGlassTabBarPanel]',
  host: {
    role: 'tabpanel',
    tabindex: '0',
    '[attr.id]': 'bar().panelId(value())',
    '[attr.aria-labelledby]': 'bar().tabId(value())',
    '[attr.hidden]': "bar().selected() === value() ? null : ''",
    '[attr.value]': 'null',
  },
  template: '<ng-content />',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GlassTabBarPanel {
  /** The bar it belongs to. */
  readonly bar = input.required<GlassTabBar>()
  /** The value of the tab that controls this panel. */
  readonly value = input.required<string>()

  constructor() {
    effect((onCleanup) => {
      onCleanup(this.bar().join())
    })
  }
}
