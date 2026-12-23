import { afterNextRender, DestroyRef, ElementRef, inject } from '@angular/core'

/**
 * Hears a press on the host once the page's own `(click)` has: one it prevented is not answered. (Angular calls a
 * directive's own host listener before the template's.) Call it in an injection context.
 */
export function onPress(answer: (event: MouseEvent) => void): void {
  const element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement
  const destroyed = inject(DestroyRef)
  const hear = (event: MouseEvent): void => {
    if (!event.defaultPrevented) answer(event)
  }
  afterNextRender(() => {
    element.addEventListener('click', hear)
    destroyed.onDestroy(() => {
      element.removeEventListener('click', hear)
    })
  })
}
