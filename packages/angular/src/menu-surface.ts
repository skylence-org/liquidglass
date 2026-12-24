import { Directive, inject, input } from '@angular/core'
import type { Align, createMenu } from '@skylence-ai/liquidglass'

import { optionalBoolean } from './glass-on-host.ts'
import { GlassMenu } from './menu.ts'
import { PopupContent } from './popup-content.ts'

/** The surface both menus share. */
@Directive({ host: { 'data-glass-menu': '', '[attr.loop]': 'null' } })
export abstract class MenuSurface extends PopupContent {
  /** An arrow at the last item goes round to the first (default true). */
  readonly loop = input(undefined, { transform: optionalBoolean })

  protected readonly popup = inject(GlassMenu)

  /** Makes the menu with `create`, placed as `place` says over its own inputs. */
  protected menu(create: typeof createMenu, place: () => { align?: Align; sideOffset?: number } = () => ({})): void {
    const { popup } = this
    // The item that had focus as the menu was taken off while open: made again for a new look, it gives focus back to it.
    let kept: HTMLElement | null = null
    this.hold(
      () => ({ loop: this.loop(), over: popup.over(), from: popup.from(), ...place() }),
      (node, options, trigger) => {
        const menu = create(node, {
          ...options,
          trigger,
          // The trigger's press is the owner's to answer: the glass package only asks, and where focus goes is kept.
          onToggle: (next, focus) => {
            popup.focus = focus
            popup.change(next, 'trigger')
            return false
          },
          onDismiss: ({ reason }) => popup.dismiss(reason),
        })
        return {
          show: () => {
            menu.show(popup.focus)
            kept?.focus({ preventScroll: true })
            kept = null
          },
          close: () => {
            kept = null
            menu.close()
          },
          destroy: () => {
            const { activeElement: active } = node.ownerDocument
            kept = active instanceof HTMLElement && node.contains(active) ? active : null
            menu.destroy()
          },
        }
      },
    )
  }
}
