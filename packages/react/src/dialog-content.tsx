import {
  createDialog,
  type BackdropSource,
  type GlassDialog as Controller,
  type GlassDialogOptions,
  type GlassOptics,
} from '@skylence-ai/liquidglass'
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentPropsWithoutRef,
  type ReactElement,
  type Ref,
} from 'react'
import { createPortal } from 'react-dom'

import { useDialog, type DialogState } from './dialog-context.ts'
import { useRefs, type SourceBackdrop, type UseGlassOptions } from './use-glass.ts'

type PaneOptions = {
  dim?: number | undefined
  tint?: number | undefined
  blur?: number | undefined
  optics?: GlassOptics | undefined
  backdrop?: SourceBackdrop
  live?: boolean | undefined
  tier?: UseGlassOptions['tier']
  inline: boolean
  closeOnEscape?: boolean | undefined
  closeOnOutsidePress?: boolean | undefined
}

export type GlassDialogContentProps = Omit<PaneOptions, 'inline'> & {
  /** Keeps the dialog and its dim inside the positioned box around it (an app preview) instead of over the page; not modal. */
  inline?: boolean | undefined
  ref?: Ref<HTMLDialogElement> | undefined
} & Omit<ComponentPropsWithoutRef<'dialog'>, 'open'>

function sourceOf(backdrop: SourceBackdrop): BackdropSource | undefined {
  if (backdrop === null || backdrop === undefined) return undefined
  return 'current' in backdrop ? (backdrop.current ?? undefined) : backdrop
}

/** The core options of a pane: only what was given, so the core's own defaults stay. */
function coreOptions(
  dialog: DialogState,
  options: PaneOptions,
  optics: GlassOptics | undefined,
  latest: { current: { dialog: DialogState } },
): GlassDialogOptions {
  const { dim, tint, blur, backdrop, live, tier, inline, closeOnEscape, closeOnOutsidePress } = options
  const source = sourceOf(backdrop)
  return {
    alert: dialog.alert,
    modal: dialog.modal,
    inline,
    ...(dim === undefined ? {} : { dim }),
    ...(tint === undefined ? {} : { tint }),
    ...(blur === undefined ? {} : { blur }),
    ...(optics === undefined ? {} : { optics }),
    ...(source === undefined ? {} : { backdrop: source }),
    ...(live === undefined ? {} : { live }),
    ...(tier === undefined ? {} : { tier }),
    ...(closeOnEscape === undefined ? {} : { closeOnEscape }),
    ...(closeOnOutsidePress === undefined ? {} : { closeOnOutsidePress }),
    ignore: () => {
      const trigger = latest.current.dialog.trigger.current
      return trigger === null ? [] : [trigger]
    },
    onDismiss: (dismissal) => latest.current.dialog.dismiss(dismissal),
  }
}

/** The core dialog on the element, for as long as it is mounted; shown and closed with `dialog.open`. */
function usePane(
  element: { current: HTMLDialogElement | null },
  dialog: DialogState,
  options: PaneOptions,
  ready: boolean,
): void {
  const controller = useRef<Controller | null>(null)
  // What the dialog calls back into is the latest render's.
  const latest = useRef({ dialog, optics: options.optics })
  useLayoutEffect(() => {
    latest.current = { dialog, optics: options.optics }
  })
  const { dim, tint, blur, backdrop, live, tier, inline, closeOnEscape, closeOnOutsidePress } = options
  const optics = options.optics === undefined ? undefined : JSON.stringify(options.optics)
  useEffect(() => {
    const node = ready ? element.current : null
    const made = node === null ? null : createDialog(node, coreOptions(dialog, options, latest.current.optics, latest))
    controller.current = made
    if (latest.current.dialog.open) made?.show()
    return () => {
      made?.destroy()
      controller.current = null
    }
    // `options` and `dialog` as a whole change every render: what they hold is listed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    ready,
    element,
    dialog.alert,
    dialog.modal,
    inline,
    dim,
    tint,
    blur,
    optics,
    backdrop,
    live,
    tier,
    closeOnEscape,
    closeOnOutsidePress,
  ])
  useEffect(() => {
    if (dialog.open) controller.current?.show()
    else controller.current?.close(latest.current.dialog.returnValue.current)
  }, [dialog.open, ready])
}

/** Tells the dialog the id its content has of its own: the trigger names the content by it. */
function useNamed({ name }: DialogState, id: string | undefined): void {
  useLayoutEffect(() => {
    name(id)
    return () => {
      name()
    }
  }, [name, id])
}

/**
 * The pane, in the middle of the page (of its frame with `inline`), and the dim behind it. 28rem wide at most (20rem
 * for an alert; `className` or `--glass-dialog-width` for another), and never a scroll box itself (the glass is drawn
 * a little past its edge): long content scrolls in an element of its own inside. It is rendered closed and shown by
 * the browser when the dialog opens; beside the page (`modal={false}`) it is moved to the body, out of any box that
 * clips it.
 */
export function GlassDialogContent({
  children,
  dim,
  tint,
  blur,
  optics,
  backdrop,
  live,
  tier,
  inline = false,
  closeOnEscape,
  closeOnOutsidePress,
  id,
  ref,
  ...props
}: GlassDialogContentProps): ReactElement | null {
  const dialog = useDialog()
  useNamed(dialog, id)
  const element = useRef<HTMLDialogElement | null>(null)
  const beside = !inline && dialog.modal !== true
  const [body, setBody] = useState<HTMLElement | null>(null)
  useEffect(() => {
    if (beside) setBody(document.body)
  }, [beside])
  const ready = !beside || body !== null
  usePane(
    element,
    dialog,
    { dim, tint, blur, optics, backdrop, live, tier, inline, closeOnEscape, closeOnOutsidePress },
    ready,
  )
  const pane = (
    <dialog
      id={id ?? dialog.id}
      data-glass-dialog=""
      data-glass-card=""
      data-glass-alert={dialog.alert ? '' : undefined}
      data-glass-inline={inline ? '' : undefined}
      role={dialog.alert ? 'alertdialog' : undefined}
      tabIndex={-1}
      {...props}
      ref={useRefs(element, ref)}
    >
      {children}
    </dialog>
  )
  if (!beside) return pane
  return body === null ? null : createPortal(pane, body)
}
