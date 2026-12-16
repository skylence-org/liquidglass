import { ChangeDetectionStrategy, Component, inject, ViewEncapsulation } from '@angular/core'

import { GlassDirective } from './glass-directive.ts'

/**
 * A block of glass: `<lg-glass>`, with `data-glass` (and `data-glass-material="tinted"` for tinted
 * glass), display block. The material comes from `@skylence-ai/liquidglass/glass.css` (import it
 * once); this adds refraction where the browser draws it, after rendering, so the server and the
 * client render the same markup: `data-glass` only, never a tier. Its inputs are `GlassDirective`'s.
 */
@Component({
  selector: 'lg-glass',
  hostDirectives: [
    {
      directive: GlassDirective,
      inputs: ['refraction', 'bevel', 'tint', 'material', 'backdrop', 'live', 'interactive', 'pull', 'tier'],
    },
  ],
  host: {
    'data-glass': '',
    '[attr.data-glass-material]': "glass.material() === 'tinted' ? 'tinted' : null",
  },
  template: '<ng-content />',
  // A custom element is inline until a style says otherwise; this one stands in for React's div. Not
  // encapsulated, so the rule is lg-glass's own and any class of yours overrides it.
  styles: 'lg-glass { display: block }',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Glass {
  protected readonly glass: GlassDirective = inject(GlassDirective)
}
