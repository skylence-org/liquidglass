import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  signal,
  viewChild,
  type ElementRef,
} from '@angular/core'
import { SEARCH } from '@skylence-ai/liquidglass'

import { hostElement } from './made.ts'

/**
 * The placeholder is the field's own text (not the input's), so one too long for the field can flow through
 * it without end, as a marquee does (two copies, sliding by one), measured against the room the text has,
 * which narrows as the droplets come out.
 */
@Component({
  selector: 'span[lgSearchPlaceholder]',
  host: {
    'aria-hidden': 'true',
    'data-glass-placeholder': '',
    '[attr.data-glass-flowing]': "flow() > 0 && !out() ? '' : null",
  },
  template: `
    <span #sizer data-glass-sizer="">{{ text() }}</span>
    @if (!out()) {
      @if (flow() > 0) {
        <span data-glass-marquee="" [style.--glass-marquee-duration]="seconds()">
          @for (copy of [0, 1]; track copy) {
            <span [style.padding-inline-end.px]="gap">{{ text() }}</span>
          }
        </span>
      } @else {
        <ng-container>{{ text() }}</ng-container>
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SearchPlaceholder {
  readonly text = input.required<string>()
  /** Whether there is a text typed over it. */
  readonly out = input.required<boolean>()

  protected readonly sizer = viewChild.required<ElementRef<HTMLElement>>('sizer')
  protected readonly gap = SEARCH.flowGap
  /** The text's width while it is too long for the field, else 0. */
  protected readonly flow = signal(0)
  protected readonly seconds = computed(
    () => `${((this.flow() + SEARCH.flowGap) / Math.max(1, SEARCH.flowSpeed)).toFixed(2)}s`,
  )

  constructor() {
    const host = hostElement()
    afterRenderEffect((onCleanup) => {
      const [room, own] = [host(), this.sizer().nativeElement]
      const watching = new ResizeObserver(() => {
        this.flow.set(own.offsetWidth > room.clientWidth + 0.5 ? own.offsetWidth : 0)
      })
      watching.observe(room)
      watching.observe(own)
      onCleanup(() => {
        watching.disconnect()
      })
    })
  }
}
