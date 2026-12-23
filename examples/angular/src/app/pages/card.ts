import { Component } from '@angular/core'
import { GlassCard } from '@skylence-ai/liquidglass-angular'

import { Backdrop } from '../backdrop'

@Component({
  selector: 'app-card',
  imports: [Backdrop, GlassCard],
  template: `
    <h1>Card</h1>
    <p class="lede">GlassCard, clear over the canvas and tinted.</p>
    <div class="stage">
      <canvas #scene appBackdrop></canvas>
      <div class="row">
        <div lgGlassCard [backdrop]="scene" class="card">
          <h2>Clear card</h2>
          <p>Frosts and tints the picture behind it, so the text stays readable.</p>
        </div>
        <div lgGlassCard material="tinted" class="card" style="background-color: rgba(20, 22, 26, 0.55); color: #fff">
          <h2>Tinted card</h2>
          <p>Glass in the card's own colour, with no picture behind it.</p>
        </div>
      </div>
    </div>
  `,
})
export class CardPage {}
