import { NgTemplateOutlet } from '@angular/common'
import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  input,
  type TemplateRef,
} from '@angular/core'
import { createTabBar } from '@skylence-ai/liquidglass'

import { templateOf, type GlassContent } from './field.ts'
import { optionalBoolean, optionalNumber, sourceOf, type GlassBackdrop } from './glass-on-host.ts'
import { made } from './made.ts'
import { TabList } from './tab-list.ts'

/** One tab of a GlassTabBar. */
export type GlassTabBarItem = {
  /** The tab's value: what `value` and `valueChange` carry, and what a GlassTabBarPanel is for. */
  value: string
  /** The label under the icon. */
  label: GlassContent
  /** The icon: a template with an svg or an image, shown at 28 px whatever its own size. */
  icon: TemplateRef<unknown>
  /** A tab that cannot be chosen, and that the arrow keys skip. */
  disabled?: boolean | undefined
}

/**
 * A tab bar of glass, after Liquid Glass UI's GlassTabBar: put it on a `<div>`, which becomes the bar, icons over
 * labels. A press lifts the chosen tab's pill into a lens that follows the pointer along the bar and settles on the tab
 * it is let go over, while the bar swells and stretches after a pointer that leaves it. It is a tab list (the WAI-ARIA
 * tabs pattern: one tab stop, arrows, Home and End, panels the tabs control), controlled (`[(value)]`) or not
 * (`defaultValue`). Before the glass draws, and where it cannot, `glass.css` draws the bar (`data-glass-tab-bar`) and
 * the pill moves to the chosen tab; `--glass-tab-bar-accent` is the chosen tab's colour. The panels are elements before
 * it, a `<div lgGlassTabBarPanel>` each, told which bar they belong to.
 */
@Component({
  selector: 'div[lgGlassTabBar]',
  imports: [NgTemplateOutlet],
  host: {
    'data-glass': '',
    'data-glass-tab-bar': '',
    'aria-orientation': 'horizontal',
    '[attr.backdrop]': 'null',
    '[attr.tint]': 'null',
    '[attr.live]': 'null',
  },
  template: `
    <ng-template #plain let-text>{{ text }}</ng-template>
    @for (item of items(); track item.value) {
      <button
        type="button"
        role="tab"
        [attr.id]="tabId(item.value)"
        [attr.data-value]="item.value"
        [attr.aria-selected]="item.value === selected()"
        [attr.aria-controls]="panels() > 0 ? panelId(item.value) : null"
        [attr.tabindex]="item.value === stop() ? 0 : -1"
        [attr.disabled]="item.disabled === true ? '' : null"
      >
        <span data-glass-icon="" aria-hidden="true"><ng-container [ngTemplateOutlet]="item.icon" /></span>
        <span data-glass-label=""
          ><ng-container
            [ngTemplateOutlet]="templateOf(item.label) ?? plain"
            [ngTemplateOutletContext]="{ $implicit: item.label }"
        /></span>
      </button>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GlassTabBar extends TabList {
  /** The tabs, in order. */
  readonly items = input.required<readonly GlassTabBarItem[]>()
  /**
   * What lies behind the bar: an image, a canvas or an ImageData (a template reference), or a CSS selector for the DOM
   * behind it (as `lgGlassButton` takes it). Left out: the bar is drawn by `glass.css`, and its pill moves without the lens.
   */
  readonly backdrop = input<GlassBackdrop | string>()
  /** How much of the glass's own colour covers what is behind the bar, 0 to 1. Default 0.6. */
  readonly tint = input(undefined, { transform: optionalNumber })
  /** The backdrop changes by itself: the bar reads it again on every frame. */
  readonly live = input(undefined, { transform: optionalBoolean })

  protected readonly tabs = this.items
  protected readonly templateOf = templateOf

  constructor() {
    super()
    const list = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement
    // Angular renders the marks too, so the bar reports a choice and the new value comes back as `selected`.
    const bar = made(
      () => list,
      () => {
        const backdrop = this.backdrop()
        return {
          activation: this.activation(),
          name: this.name(),
          backdrop: typeof backdrop === 'string' ? backdrop : sourceOf(backdrop),
          tint: this.tint(),
          live: this.live(),
          tier: this.tier(),
        }
      },
      (node, options) =>
        createTabBar(node, {
          ...options,
          value: this.selected(),
          controlled: true,
          onValueChange: (next) => {
            this.choose(next)
          },
        }),
    )
    afterRenderEffect(() => {
      bar()?.select(this.selected())
    })
  }
}
