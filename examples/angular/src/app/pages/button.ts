import { Component } from '@angular/core'
import { GlassButton } from '@skylence-ai/liquidglass-angular'

import { Backdrop } from '../backdrop'

@Component({
  selector: 'app-button',
  imports: [Backdrop, GlassButton],
  template: `
    <h1>Button</h1>
    <p class="lede">GlassButton in its four sizes over the canvas, and a tinted one.</p>
    <div class="stage">
      <canvas #scene appBackdrop></canvas>
      <div class="row">
        @for (size of sizes; track size) {
          <button lgGlassButton [size]="size" [backdrop]="scene">{{ size }}</button>
        }
        <button lgGlassButton material="tinted" style="background-color: #3b82f6; color: #fff">tinted</button>
      </div>
    </div>
  `,
})
export class ButtonPage {
  protected readonly sizes = ['sm', 'md', 'lg', 'xl'] as const
}
