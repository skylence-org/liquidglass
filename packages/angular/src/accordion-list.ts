import { Directive } from '@angular/core'

/** The pills, one under the other, each as wide as its own label. (The tiles need no list.) */
@Directive({
  selector: 'div[lgGlassAccordionList]',
  host: { role: 'list', 'data-glass-accordion-list': '' },
})
// A directive that is its host's attributes only.
// oxlint-disable-next-line typescript/no-extraneous-class
export class GlassAccordionList {}
