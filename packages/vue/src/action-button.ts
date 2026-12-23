import {
  createActionButton,
  type GlassActionButtonOptions,
  type GlassActionLive,
  type GlassActionSweep,
} from '@skylence-ai/liquidglass'
import { defineComponent, h, nextTick, onUpdated, shallowRef, watch } from 'vue'

import { useMade } from './made.ts'
import { carries, glassProps, optional, withDefault, type PropsOf } from './props.ts'
import { textOf } from './text.ts'
import { pictureOf } from './use-glass.ts'

const STROKE = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  'stroke-linecap': 'round',
  'stroke-linejoin': 'round',
  'aria-hidden': 'true',
} as const

/** The page's turn with a `change` of the caller's own: it is a state update, on the page once it resolves (the new page has to be there by then). */
function rendered(sweep: boolean | GlassActionSweep | undefined): boolean | GlassActionSweep | undefined {
  if (sweep === undefined || typeof sweep === 'boolean' || sweep.change === undefined) return sweep
  const { change } = sweep
  return {
    ...sweep,
    change: async () => {
      const turned = await change()
      await nextTick()
      return turned
    },
  }
}

/**
 * A button for one async action, after Liquid Glass UI's GlassActionButton: a real `<button>`
 * (type `button` unless you say otherwise) that is the glass itself. Press it and `action` runs
 * (`@action="save"`); return its promise and the button stays pending (a spinner, `pendingLabel`,
 * `aria-busy`) until it settles, then shows `successLabel` with a check and swells once, lit at its
 * centre. A failure puts the idle label back (`errorLabel` in its place until the next press) and
 * emits `actionError`. `resetAfter` (ms) goes back to idle after a success; a new `resetKey` does it
 * on demand. The default slot is the idle label, as text, and the button's accessible name; the `icon`
 * slot is the droplet's icon at rest (an arrow without it).
 * It answers the pointer and the keys once it draws on the webgl2 tier (clear glass from a `backdrop`,
 * tinted glass with none), and is plain CSS before that and where that cannot draw (`glass.css`,
 * `data-glass-action-button`). `sweep` turns the page on a success: the page leans in while the action
 * runs, a band of colour crosses the screen, and the success (with your `change`) lands behind it. The
 * droplet beside the label splits off at rest and melts in while it runs, on the same glass.
 */
export const GlassActionButton = defineComponent({
  name: 'GlassActionButton',
  props: {
    /** Runs on press (`@action`). Return a promise to stay pending until it settles. A prop and not an event, since what it returns is waited for. */
    onAction: { type: optional<() => unknown>(Function).type, required: true },
    /** Height 32, 40 or 48 px, with its padding and type. Default `md`. */
    size: withDefault<NonNullable<GlassActionButtonOptions['size']>>(String, 'md'),
    /** Label while the action runs. Default: the idle label. */
    pendingLabel: optional<string>(String),
    /** Label after it succeeds. Default: the idle label. */
    successLabel: optional<string>(String),
    /** Replaces the idle label after a failure, until the next press. Default: the idle label. */
    errorLabel: optional<string>(String),
    /** Milliseconds after a success before the button goes back to idle. 0 (default) stays. */
    resetAfter: optional<number>(Number),
    /** Change it to return to idle: the button stays mounted, and a running action's result is dropped. */
    resetKey: { type: null, default: undefined },
    /** Turns the page on a success: `true` is the band alone, an object takes a `change` of the page and the band's look. */
    sweep: optional<boolean | GlassActionSweep>([Boolean, Object]),
    refraction: glassProps.refraction,
    bevel: glassProps.bevel,
    tint: glassProps.tint,
    material: glassProps.material,
    backdrop: glassProps.backdrop,
    live: glassProps.live,
    pull: glassProps.pull,
    tier: glassProps.tier,
  },
  // The action threw or rejected.
  emits: { actionError: carries<unknown>() },
  setup(props, { emit, slots }) {
    const element = shallowRef<HTMLButtonElement | null>(null)
    let label = ''
    // What the button says besides what its glass is made of: told as it changes.
    const told = (): Partial<GlassActionLive> => ({
      label,
      pendingLabel: props.pendingLabel,
      successLabel: props.successLabel,
      errorLabel: props.errorLabel,
      resetAfter: props.resetAfter,
      sweep: rendered(props.sweep),
    })
    const made = useMade(
      element,
      () => ({
        size: props.size,
        refraction: props.refraction,
        bevel: props.bevel,
        tint: props.tint,
        material: props.material,
        backdrop: pictureOf(props.backdrop),
        live: props.live,
        pull: props.pull,
        tier: props.tier,
      }),
      (node, options) =>
        createActionButton(node, {
          ...options,
          ...told(),
          // Read as the button is pressed, not as it was made.
          onAction: () => props.onAction(),
          onActionError: (error) => {
            emit('actionError', error)
          },
        }),
    )
    onUpdated(() => {
      made.value?.set(told())
    })
    watch(
      (): unknown => props.resetKey,
      () => {
        made.value?.reset()
      },
      { flush: 'post' },
    )
    /** The corner of the button: its icon at rest, a spinner while it runs, a check once it is done (glass.css shows the state's). */
    const drop = (): ReturnType<typeof h> =>
      h('span', { 'aria-hidden': 'true', 'data-glass-drop': '' }, [
        h(
          'span',
          { 'data-glass-icon': '' },
          slots['icon']?.() ?? [
            h('svg', { ...STROKE, 'stroke-width': '2' }, [
              h('path', { d: 'M4 12h14' }),
              h('path', { d: 'm11 5 7 7-7 7' }),
            ]),
          ],
        ),
        h('span', { 'data-glass-spinner': '' }, [
          h('svg', { ...STROKE, 'stroke-width': '2.5', 'data-glass-spin': '' }, [
            h('path', { d: 'M21 12a9 9 0 1 1-6.22-8.56' }),
          ]),
        ]),
        h('span', { 'data-glass-check': '' }, [
          h('svg', { ...STROKE, 'stroke-width': '2.5' }, [
            h('path', { 'data-glass-draw': '', d: 'M4.5 12.75l6 6 9-13.5' }),
          ]),
        ]),
      ])
    return () => {
      label = textOf(slots['default']?.() ?? []).trim()
      return h(
        'button',
        {
          'data-glass': '',
          'data-glass-button': '',
          'data-glass-action-button': '',
          'data-glass-size': props.size,
          'data-glass-material': props.material === 'tinted' ? 'tinted' : undefined,
          'data-state': 'idle',
          'data-glass-droplet': 'apart',
          type: 'button',
          ref: element,
        },
        [
          h('span', { 'aria-hidden': 'true', 'data-glass-label': '' }, [
            h('span', { 'data-glass-sizer': '' }, label),
            h('span', { 'data-glass-text': '' }, label),
          ]),
          h('span', { 'aria-hidden': 'true', 'data-glass-spacer': '' }),
          drop(),
          h('span', { 'data-glass-name': '' }, label),
          h('span', { role: 'status', 'data-glass-status': '' }),
        ],
      )
    }
  },
})

export type GlassActionButtonProps = PropsOf<typeof GlassActionButton>
