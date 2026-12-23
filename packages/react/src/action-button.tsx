import {
  createActionButton,
  type GlassActionButton as ActionButtonHandle,
  type GlassActionButtonOptions,
} from '@skylence-ai/liquidglass'
import {
  useEffect,
  useRef,
  type ComponentPropsWithoutRef,
  type ReactElement,
  type ReactNode,
  type Ref,
  type RefObject,
} from 'react'
import { flushSync } from 'react-dom'

import { sourceOf, useRefs, type UseGlassOptions } from './use-glass.ts'

export type GlassActionButtonProps = Omit<ComponentPropsWithoutRef<'button'>, 'children' | 'onClick'> &
  Omit<GlassActionButtonOptions, 'label' | 'onAction' | 'size' | 'backdrop'> & {
    ref?: Ref<HTMLButtonElement> | undefined
    /** The idle label (text), and the button's accessible name. */
    children: string
    /** Runs on press. Return a promise to stay pending until it settles. */
    onAction: () => unknown
    /** Height 32, 40 or 48 px, with its padding and type. Default `md`. */
    size?: 'sm' | 'md' | 'lg' | undefined
    /** The picture under the button, or a ref to it; a string is a CSS selector (see `useGlass`). */
    backdrop?: UseGlassOptions['backdrop']
    /** Change it to return to idle: the button stays mounted, and a running action's result is dropped. */
    resetKey?: unknown
    /** The droplet's idle icon. Default: an arrow. */
    icon?: ReactNode
  }

const stroke = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const

/** The corner of the button: the droplet's icon at rest, a spinner while it runs, a check once it is done (only the one of the state shows: glass.css). */
function Drop({ icon }: { icon: ReactNode }): ReactElement {
  return (
    <span aria-hidden="true" data-glass-drop="">
      <span data-glass-icon="">
        {icon ?? (
          <svg {...stroke} strokeWidth="2" aria-hidden="true">
            <path d="M4 12h14" />
            <path d="m11 5 7 7-7 7" />
          </svg>
        )}
      </span>
      <span data-glass-spinner="">
        <svg {...stroke} strokeWidth="2.5" data-glass-spin="" aria-hidden="true">
          <path d="M21 12a9 9 0 1 1-6.22-8.56" />
        </svg>
      </span>
      <span data-glass-check="">
        <svg {...stroke} strokeWidth="2.5" aria-hidden="true">
          <path data-glass-draw="" d="M4.5 12.75l6 6 9-13.5" />
        </svg>
      </span>
    </span>
  )
}

/** The page's turn with a `change` of the caller's own: it is a state update, flushed where it runs (the new page has to be there when it returns). */
function flushed(sweep: GlassActionButtonProps['sweep']): GlassActionButtonProps['sweep'] {
  if (sweep === undefined || typeof sweep === 'boolean' || sweep.change === undefined) return sweep
  const { change } = sweep
  return {
    ...sweep,
    change: () => {
      let turned: unknown
      flushSync(() => {
        turned = change()
      })
      return turned
    },
  }
}

/** What the button says and does besides what its glass is made of: told as it changes, and the reset on a new `resetKey`. */
function useLive(
  handle: RefObject<ActionButtonHandle | null>,
  live: Pick<GlassActionButtonProps, 'pendingLabel' | 'successLabel' | 'errorLabel' | 'resetAfter' | 'sweep'> & {
    label: string
  },
  resetKey: unknown,
): void {
  const { sweep, ...told } = live
  useEffect(() => {
    handle.current?.set({ ...told, sweep: flushed(sweep) })
  })
  const lastKey = useRef(resetKey)
  useEffect(() => {
    if (Object.is(lastKey.current, resetKey)) return
    lastKey.current = resetKey
    handle.current?.reset()
  }, [handle, resetKey])
}

/**
 * Makes the button in `element` an action button once it has mounted (`createActionButton`), and
 * takes it off when it unmounts or one of the glass's options changes. What a press runs and what
 * the button says are read when they are needed, not when the button was made.
 */
function useActionButton(
  element: RefObject<HTMLButtonElement | null>,
  wanted: Omit<GlassActionButtonProps, 'ref' | 'icon' | 'type'>,
): ComponentPropsWithoutRef<'button'> {
  const {
    children,
    onAction,
    onActionError,
    pendingLabel,
    successLabel,
    errorLabel,
    resetAfter,
    resetKey,
    sweep,
    ...kept
  } = wanted
  const { size, refraction, bevel, tint, material, backdrop, live, pull, tier, ...props } = kept
  const handle = useRef<ActionButtonHandle | null>(null)
  const latest = useRef({ onAction, onActionError })
  latest.current = { onAction, onActionError }
  useEffect(() => {
    const node = element.current
    const source = typeof backdrop === 'string' ? backdrop : sourceOf(backdrop)
    handle.current =
      node === null
        ? null
        : createActionButton(node, {
            size,
            onAction: () => latest.current.onAction(),
            onActionError: (error) => {
              latest.current.onActionError?.(error)
            },
            ...(refraction === undefined ? {} : { refraction }),
            ...(bevel === undefined ? {} : { bevel }),
            ...(tint === undefined ? {} : { tint }),
            ...(material === undefined ? {} : { material }),
            ...(source === undefined ? {} : { backdrop: source }),
            ...(live === undefined ? {} : { live }),
            ...(pull === undefined ? {} : { pull }),
            ...(tier === undefined ? {} : { tier }),
          })
    return () => {
      handle.current?.destroy()
      handle.current = null
    }
  }, [element, size, refraction, bevel, tint, material, backdrop, live, pull, tier])
  useLive(handle, { label: children, pendingLabel, successLabel, errorLabel, resetAfter, sweep }, resetKey)
  return props
}

/**
 * A button for one async action, after Liquid Glass UI's GlassActionButton: a real `<button>`
 * (type `button` unless you say otherwise) that is the glass itself. Press it and `onAction` runs; return
 * its promise and the button stays pending (a spinner, `pendingLabel`, `aria-busy`) until it
 * settles, then shows `successLabel` with a check and swells once, lit at its centre. A
 * failure puts the idle label back (`errorLabel` in its place until the next press) and calls
 * `onActionError`. `resetAfter` (ms) goes back to idle after a success; `resetKey` does it on demand.
 * It answers the pointer and the keys (`interactive`) once it draws on the webgl2 tier (clear
 * glass from a `backdrop`, tinted glass with none), and is plain CSS before that and where that cannot
 * draw (`glass.css`, `data-glass-action-button`). `sweep` turns the page on a success: the page leans in
 * while the action runs, a band of colour crosses the screen, and the success (with your `change`) lands behind
 * it. The droplet beside the label splits off at rest and melts in while it runs, on the same glass (no second
 * canvas); `data-glass-droplet` says where it is (`apart` at rest, `merged`), and glass.css draws a divider there
 * where the glass does not.
 */
export function GlassActionButton({ icon, type = 'button', ref, ...rest }: GlassActionButtonProps): ReactElement {
  const element = useRef<HTMLButtonElement | null>(null)
  const { children, size = 'md', material } = rest
  const props = useActionButton(element, { ...rest, size })
  return (
    <button
      data-glass=""
      data-glass-button=""
      data-glass-action-button=""
      data-glass-size={size}
      data-glass-material={material === 'tinted' ? 'tinted' : undefined}
      data-state="idle"
      data-glass-droplet="apart"
      type={type}
      {...props}
      ref={useRefs(element, ref)}
    >
      <span aria-hidden="true" data-glass-label="">
        <span data-glass-sizer="">{children}</span>
        <span data-glass-text="">{children}</span>
      </span>
      <span aria-hidden="true" data-glass-spacer="" />
      <Drop icon={icon} />
      <span data-glass-name="">{children}</span>
      <span role="status" data-glass-status="" />
    </button>
  )
}
