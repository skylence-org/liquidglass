import { Component } from '@angular/core'
import { GlassButton } from '@skylence-ai/liquidglass-angular'
import { gatherPage } from '@skylence-ai/liquidglass/page-effects'

import { Backdrop } from '../backdrop'

@Component({
  selector: 'app-lean',
  imports: [Backdrop, GlassButton],
  template: `
    <h1>Lean</h1>
    <p class="lede">The page leans in towards the button and ripples (page-effects), drawn by the glass's renderer.</p>
    <div class="stage">
      <canvas #scene appBackdrop></canvas>
      <div class="row">
        <button lgGlassButton [backdrop]="scene" (click)="lean($event)">Lean the page</button>
      </div>
    </div>
  `,
})
export class LeanPage {
  /** The page leans in towards the button and ripples; the button itself is left as it is. */
  protected lean(event: MouseEvent): void {
    const button = event.currentTarget
    if (!(button instanceof HTMLElement)) return
    const box = button.getBoundingClientRect()
    gatherPage({ x: box.left + box.width / 2, y: box.top + box.height / 2 }, { keep: button })
  }
}
