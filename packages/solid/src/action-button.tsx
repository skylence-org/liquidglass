import {
  createActionButton,
  type GlassActionButtonOptions,
  type GlassActionLive,
  type GlassActionSweep,
} from '@skylence-ai/liquidglass'
import {
  children,
  createEffect,
  createMemo,
  mergeProps,
  on,
  splitProps,
  untrack,
  type ComponentProps,
  type JSX,
} from 'solid-js'

import { give, textOf } from './field.ts'
import { useMade } from './made.ts'
import { sourceOf, type UseGlassOptions } from './use-glass.ts'

export type GlassActionButtonProps = Omit<ComponentProps<'button'>, 'children' | 'onClick'> &
  Pick<UseGlassOptions, 'refraction' | 'bevel' | 'tint' | 'material' | 'live' | 'pull' | 'tier'> & {
    /** The idle label (text), and the button's accessible name. */
    children: string | number | (string | number)[]
    /** Runs on press. Return a promise to stay pending until it settles. */
    onAction: () => unknown
    /** Called when `onAction` throws or rejects; the button returns to idle. */
    onActionError?: ((error: unknown) => void) | undefined
    /** Height 32, 40 or 48 px, with its padding and type. Default `md`. */
    size?: GlassActionButtonOptions['size']
    /** Label while the action runs. Default: the idle label. */
    pendingLabel?: string | undefined
    /** Label after it succeeds. Default: the idle label. */
    successLabel?: string | undefined
    /** Replaces the idle label after a failure, until the next press. Default: the idle label. */
    errorLabel?: string | undefined
    /** Milliseconds after a success before the button goes back to idle. 0 (default) stays. */
    resetAfter?: number | undefined
    /** Change it to return to idle: the button stays mounted, and a running action's result is dropped. */
    resetKey?: unknown
    /**
     * Turns the page on a success: `true` is the band alone, an object takes a `change` of the page and the band's
     * look. What `change` writes to a signal is on the page when it returns.
     */
    sweep?: boolean | GlassActionSweep | undefined
    /** The image or canvas under the button, a function that returns it, or a selector, as GlassButton's. */
    backdrop?: UseGlassOptions['backdrop']
    /** The droplet's idle icon. Default: an arrow. */
    icon?: JSX.Element
  }

/** The corner of the button: its icon at rest, a spinner while it runs, a check once it is done (glass.css shows the state's). */
function Drop(props: { icon: JSX.Element }): JSX.Element {
  const icon = children(() => props.icon)
  return (
    <span aria-hidden="true" data-glass-drop="">
      <span data-glass-icon="">
        {icon() ?? (
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-width="2"
            aria-hidden="true"
          >
            <path d="M4 12h14" />
            <path d="m11 5 7 7-7 7" />
          </svg>
        )}
      </span>
      <span data-glass-spinner="">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-linecap="round"
          stroke-linejoin="round"
          stroke-width="2.5"
          data-glass-spin=""
          aria-hidden="true"
        >
          <path d="M21 12a9 9 0 1 1-6.22-8.56" />
        </svg>
      </span>
      <span data-glass-check="">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-linecap="round"
          stroke-linejoin="round"
          stroke-width="2.5"
          aria-hidden="true"
        >
          <path data-glass-draw="" d="M4.5 12.75l6 6 9-13.5" />
        </svg>
      </span>
    </span>
  )
}

/**
 * A button for one async action, after Liquid Glass UI's GlassActionButton: a real `<button>`
 * (type `button` unless you say otherwise) that is the glass itself. Press it and `onAction` runs; return
 * its promise and the button stays pending (a spinner, `pendingLabel`, `aria-busy`) until it
 * settles, then shows `successLabel` with a check and swells once, lit at its centre. A
 * failure puts the idle label back (`errorLabel` in its place until the next press) and calls
 * `onActionError`. `resetAfter` (ms) goes back to idle after a success; a new `resetKey` does it on demand.
 * It answers the pointer and the keys once it draws on the webgl2 tier (clear glass from a `backdrop`,
 * tinted glass with none), and is plain CSS before that and where that cannot draw (`glass.css`,
 * `data-glass-action-button`). `sweep` turns the page on a success: the page leans in while the action
 * runs, a band of colour crosses the screen, and the success (with your `change`) lands behind it. The
 * droplet beside the label splits off at rest and melts in while it runs, on the same glass.
 */
export function GlassActionButton(props: GlassActionButtonProps): JSX.Element {
  const [options, says, local, rest] = splitProps(
    mergeProps({ size: 'md', type: 'button' } as const, props),
    ['size', 'refraction', 'bevel', 'tint', 'material', 'live', 'pull', 'tier'],
    ['pendingLabel', 'successLabel', 'errorLabel', 'resetAfter', 'sweep'],
    ['onAction', 'onActionError', 'backdrop', 'resetKey', 'icon', 'children', 'ref'],
  )
  let element: HTMLButtonElement | undefined
  const content = children(() => local.children)
  const label = createMemo(() => textOf(content()))
  // What the button says besides what its glass is made of: told as it changes.
  const told = (): Partial<GlassActionLive> => ({
    label: label(),
    pendingLabel: says.pendingLabel,
    successLabel: says.successLabel,
    errorLabel: says.errorLabel,
    resetAfter: says.resetAfter,
    sweep: says.sweep,
  })
  const made = useMade(
    () => element,
    () => ({ ...options, backdrop: sourceOf(local.backdrop) }),
    (node, now) =>
      createActionButton(node, {
        ...now,
        ...told(),
        // Read as the button is pressed, not as it was made.
        onAction: () => local.onAction(),
        onActionError: (error) => local.onActionError?.(error),
      }),
  )
  createEffect(() => {
    made()?.set(told())
  })
  const key = createMemo(() => local.resetKey)
  createEffect(on(key, () => made()?.reset(), { defer: true }))
  // The glass package writes the label from here on, letter by letter: Solid only puts the first one there.
  const first = untrack(label)
  return (
    <button
      data-glass=""
      data-glass-button=""
      data-glass-action-button=""
      data-glass-size={options.size}
      data-glass-material={options.material === 'tinted' ? 'tinted' : undefined}
      data-state="idle"
      data-glass-droplet="apart"
      {...rest}
      ref={(node) => {
        element = node
        give(local.ref, node)
      }}
    >
      <span aria-hidden="true" data-glass-label="">
        <span data-glass-sizer="">{first}</span>
        <span data-glass-text="">{first}</span>
      </span>
      <span aria-hidden="true" data-glass-spacer="" />
      <Drop icon={local.icon} />
      <span data-glass-name="">{first}</span>
      <span role="status" data-glass-status="" />
    </button>
  )
}
