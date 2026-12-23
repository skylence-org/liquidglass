import { ApplicationRef, Component, inject } from '@angular/core'
import { Router } from '@angular/router'
import { GlassButton } from '@skylence-ai/liquidglass-angular'
import { sweepFrom, sweepPage } from '@skylence-ai/liquidglass/page-effects'

import { Backdrop } from '../backdrop'

@Component({
  selector: 'app-sweep',
  imports: [Backdrop, GlassButton],
  template: `
    <h1>Sweep</h1>
    <p class="lede">
      The header's toggle turns the theme behind a wave (page-effects, <code>turnTheme</code>). The button here changes
      the route behind one (<code>sweepPage</code>): the new page is revealed as the wave crosses. Without WebGL2 a band
      plays instead; under reduced motion the page cross-fades.
    </p>
    <div class="stage">
      <canvas #scene appBackdrop></canvas>
      <div class="row">
        <button lgGlassButton [backdrop]="scene" (click)="toCard($event)">Sweep to Card</button>
      </div>
    </div>
  `,
})
export class SweepPage {
  private readonly app = inject(ApplicationRef)
  private readonly router = inject(Router)

  /**
   * The wave crosses the screen while the route changes, with the new page behind it: `navigateByUrl` settles once
   * the route is active, and `whenStable` once Angular has rendered it.
   */
  protected toCard(event: MouseEvent): void {
    const button = event.currentTarget
    if (!(button instanceof HTMLElement)) return
    const change = async (): Promise<void> => {
      await this.router.navigateByUrl('/card')
      await this.app.whenStable()
    }
    if (!sweepPage({ ...sweepFrom(button), work: Promise.resolve(), change })) void change()
  }
}
