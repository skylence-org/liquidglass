import { createDialog } from '@skylence-ai/liquidglass'
import {
  children,
  createEffect,
  createRenderEffect,
  createSignal,
  onCleanup,
  onMount,
  Show,
  splitProps,
  type ComponentProps,
  type JSX,
} from 'solid-js'

import { useDialog } from './dialog-context.ts'
import { give } from './field.ts'
import { useMade } from './made.ts'
import { sourceOf, type SourceBackdrop, type UseGlassOptions } from './use-glass.ts'

export type GlassDialogContentProps = {
  /** How dark the page goes behind it, 0 to 1 (default 0.3). */
  dim?: number | undefined
  /** The pane's tint (0 to 1, default 0.6). */
  tint?: number | undefined
  /** The pane's frost in CSS px, like `blur()` (default 10.25). */
  blur?: number | undefined
  /** Fine-tuning of the pane's glass, over the dialog's own. */
  optics?: UseGlassOptions['optics']
  /** The picture of the page behind the pane, or a function that returns it: with one, the pane draws on the webgl2 tier. */
  backdrop?: SourceBackdrop
  /** Redraw the backdrop on every frame, for a canvas that changes. */
  live?: boolean | undefined
  /** The highest tier to use. */
  tier?: UseGlassOptions['tier']
  /** Keeps the dialog and its dim inside the positioned box around it (an app preview) instead of over the page; not modal. */
  inline?: boolean | undefined
  /** Escape and Command-Period ask to close (default true). */
  closeOnEscape?: boolean | undefined
  /** A press on the dim asks to close (default true; an alert never). */
  closeOnOutsidePress?: boolean | undefined
} & Omit<ComponentProps<'dialog'>, 'open'>

/** The dialog's element, with the core dialog on it for as long as it is mounted. */
function Pane(props: GlassDialogContentProps): JSX.Element {
  const [options, local, rest] = splitProps(
    props,
    ['dim', 'tint', 'blur', 'optics', 'live', 'tier', 'inline', 'closeOnEscape', 'closeOnOutsidePress'],
    ['backdrop', 'ref'],
  )
  const dialog = useDialog()
  let element: HTMLDialogElement | undefined
  const made = useMade(
    () => element,
    () => ({
      ...options,
      inline: options.inline === true,
      alert: dialog.alert(),
      modal: dialog.modal(),
      backdrop: sourceOf(local.backdrop),
    }),
    (node, now) =>
      createDialog(node, {
        ...now,
        ignore: () => (dialog.trigger.element === undefined ? [] : [dialog.trigger.element]),
        onDismiss: (dismissal) => dialog.dismiss(dismissal),
      }),
  )
  // The trigger names the pane by its id.
  createEffect(() => {
    dialog.name(rest.id)
  })
  onCleanup(() => {
    dialog.name()
  })
  createEffect(() => {
    const pane = made()
    if (dialog.open()) pane?.show()
    else pane?.close(dialog.answer())
  })
  return (
    <dialog
      id={dialog.id()}
      data-glass-dialog=""
      data-glass-card=""
      data-glass-alert={dialog.alert() ? '' : undefined}
      data-glass-inline={options.inline === true ? '' : undefined}
      role={dialog.alert() ? 'alertdialog' : undefined}
      // The pane takes focus when nothing in it does. (Solid's types leave the attribute out for a dialog.)
      {...{ 'attr:tabindex': -1 }}
      {...rest}
      ref={(node) => {
        element = node
        give(local.ref, node)
      }}
    />
  )
}

/** Puts what is in it at the end of the body, itself and not in a box of its own, as Solid's Portal would. */
export function InBody(props: { children: JSX.Element }): JSX.Element {
  const content = children(() => props.children)
  createRenderEffect(() => {
    const nodes = content.toArray().filter((node) => node instanceof Element)
    document.body.append(...nodes)
    onCleanup(() => {
      for (const node of nodes) node.remove()
    })
  })
  return null
}

/**
 * The pane, in the middle of the page (of its frame with `inline`), and the dim behind it. 28rem wide at most (20rem
 * for an alert; a class or `--glass-dialog-width` for another), and never a scroll box itself (the glass is drawn
 * a little past its edge): long content scrolls in an element of its own inside. It is rendered closed and shown by
 * the browser when the dialog opens; beside the page (`modal={false}`) it is moved to the body, out of any box that
 * clips it.
 */
export function GlassDialogContent(props: GlassDialogContentProps): JSX.Element {
  const dialog = useDialog()
  // The body is there once the page is: the server renders a pane beside the page nowhere.
  const [ready, setReady] = createSignal(false)
  onMount(() => {
    setReady(true)
  })
  return (
    <Show when={props.inline !== true && dialog.modal() !== true} fallback={<Pane {...props} />}>
      <Show when={ready()}>
        <InBody>
          <Pane {...props} />
        </InBody>
      </Show>
    </Show>
  )
}
