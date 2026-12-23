import { neighbourOf } from '@skylence-ai/liquidglass'
import { defineComponent, h, inject, mergeProps } from 'vue'

import { ROOT, type Root } from './accordion-context.ts'
import { GlassButton } from './button.ts'
import { split } from './field.ts'
import type { PropsOf } from './props.ts'

type Kind = {
  name: string
  label: string
  path: string
  /** Whether there is nowhere to go: the button is dimmed, and a press does nothing. */
  dimmed: (accordion: Root | null) => boolean
  press: (accordion: Root | null, event: MouseEvent) => void
}

const icon = (path: string): ReturnType<typeof h> =>
  h(
    'svg',
    {
      'aria-hidden': 'true',
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': '2.5',
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    },
    [h('path', { d: path })],
  )

/**
 * One of the accordion's buttons: the kit's glass button, with its props and attributes. The default slot
 * replaces the icon. The span around it shows it only while a card is open, and carries its place on the
 * page: `class` and `style` go on it.
 */
const control = ({ name, label, path, dimmed, press }: Kind) =>
  defineComponent({
    name,
    inheritAttrs: false,
    setup(_props, { attrs, slots }) {
      const accordion = inject(ROOT, null)
      return () => {
        const shown = (accordion?.value.value.length ?? 0) > 0
        const dim = dimmed(accordion)
        const { outside, inside } = split(attrs)
        const { onClick, ...rest } = inside
        return h('span', { 'data-glass-accordion-control': '', 'data-shown': shown ? '' : undefined, ...outside }, [
          h(
            GlassButton,
            mergeProps(
              {
                'aria-label': label,
                // (Not `disabled`: a disabled button drops focus to the page when the last step reaches the end.)
                'aria-disabled': dim ? 'true' : undefined,
                inert: !shown,
                pull: false,
              },
              dim
                ? {}
                : {
                    onClick: (event: MouseEvent) => {
                      press(accordion, event)
                    },
                  },
              // A press on a dimmed button is nobody's.
              dim ? {} : { onClick },
              rest,
            ),
            { default: () => slots['default']?.() ?? [icon(path)] },
          ),
        ])
      }
    },
  })

/** Opens the item above the open one, without closing the card. Dimmed when there is none. */
export const GlassAccordionPrevious = control({
  name: 'GlassAccordionPrevious',
  label: 'Previous',
  path: 'm18 15-6-6-6 6',
  dimmed: (accordion) =>
    accordion === null || neighbourOf(accordion.entries.value, accordion.value.value, -1) === undefined,
  press: (accordion) => {
    accordion?.step(-1)
  },
})

/** What each of the three takes. */
export type GlassAccordionControlProps = PropsOf<typeof GlassAccordionPrevious>

/** Opens the item below the open one, without closing the card. Dimmed when there is none. */
export const GlassAccordionNext = control({
  name: 'GlassAccordionNext',
  label: 'Next',
  path: 'm6 9 6 6 6-6',
  dimmed: (accordion) =>
    accordion === null || neighbourOf(accordion.entries.value, accordion.value.value, 1) === undefined,
  press: (accordion) => {
    accordion?.step(1)
  },
})

/** Closes the open card, and focus returns to its pill. */
export const GlassAccordionClose = control({
  name: 'GlassAccordionClose',
  label: 'Close',
  path: 'M18 6 6 18M6 6l12 12',
  dimmed: () => false,
  press: (accordion, event) => {
    // (Safari does not focus a button it is pressed with: focus goes back to the pill from here.)
    if (event.currentTarget instanceof HTMLElement) event.currentTarget.focus({ preventScroll: true })
    accordion?.close()
  },
})
