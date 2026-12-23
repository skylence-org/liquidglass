import { createDialog } from '@skylence-ai/liquidglass'
import {
  computed,
  defineComponent,
  h,
  mergeProps,
  onBeforeUnmount,
  onMounted,
  onUpdated,
  shallowRef,
  Teleport,
  watch,
} from 'vue'

import { useDialog } from './dialog-context.ts'
import { useAway, useMade } from './made.ts'
import { cardProps, optional, sourceBackdrop, type PropsOf } from './props.ts'
import { sourceOf } from './use-glass.ts'

/**
 * The pane, in the middle of the page (of its frame with `inline`), and the dim behind it. 28rem wide at most (20rem
 * for an alert; a class or `--glass-dialog-width` for another), and never a scroll box itself (the glass is drawn
 * a little past its edge): long content scrolls in an element of its own inside. It is rendered closed and shown by
 * the browser when the dialog opens; beside the page (`:modal="false"`) it is moved to the body, out of any box that
 * clips it. Attributes and listeners go to the `<dialog>`, which a ref to the component has as `element`.
 */
export const GlassDialogContent = defineComponent({
  name: 'GlassDialogContent',
  inheritAttrs: false,
  props: {
    /** How dark the page goes behind it, 0 to 1 (default 0.3). */
    dim: optional<number>(Number),
    /** The pane's tint (0 to 1, default 0.6). */
    tint: cardProps.tint,
    /** The pane's frost in CSS px, like `blur()` (default 10.25). */
    blur: cardProps.blur,
    /** Fine-tuning of the pane's glass, over the dialog's own. */
    optics: cardProps.optics,
    /** The picture of the page behind the pane, or a ref to it: with one, the pane draws on the webgl2 tier. */
    backdrop: sourceBackdrop,
    /** Redraw the backdrop on every frame, for a canvas that changes. */
    live: cardProps.live,
    /** The highest tier to use. */
    tier: cardProps.tier,
    /** Keeps the dialog and its dim inside the positioned box around it (an app preview) instead of over the page; not modal. */
    inline: Boolean,
    /** Escape and Command-Period ask to close (default true). */
    closeOnEscape: optional<boolean>(Boolean),
    /** A press on the dim asks to close (default true; an alert never). */
    closeOnOutsidePress: optional<boolean>(Boolean),
  },
  setup(props, { attrs, expose, slots }) {
    const dialog = useDialog()
    const element = shallowRef<HTMLDialogElement | null>(null)
    const beside = computed(() => !props.inline && dialog.modal.value !== true)
    // The body is there once the page is: the server renders a pane beside the page nowhere.
    const body = shallowRef<HTMLElement | null>(null)
    onMounted(() => {
      body.value = document.body
    })
    // The trigger names the pane by its id.
    const name = (): void => {
      const { id } = attrs
      dialog.named.value = typeof id === 'string' ? id : undefined
    }
    onMounted(name)
    onUpdated(name)
    onBeforeUnmount(() => {
      dialog.named.value = undefined
    })
    const away = useAway()
    const made = useMade(
      element,
      () =>
        away.value
          ? null
          : {
              alert: dialog.alert.value,
              modal: dialog.modal.value,
              inline: props.inline,
              dim: props.dim,
              tint: props.tint,
              blur: props.blur,
              optics: props.optics,
              backdrop: sourceOf(props.backdrop),
              live: props.live,
              tier: props.tier,
              closeOnEscape: props.closeOnEscape,
              closeOnOutsidePress: props.closeOnOutsidePress,
            },
      (node, options) => {
        const pane = createDialog(node, {
          ...options,
          ignore: () => (dialog.trigger.value === null ? [] : [dialog.trigger.value]),
          onDismiss: (dismissal) => dialog.dismiss(dismissal),
        })
        if (dialog.open.value) pane.show()
        return pane
      },
    )
    watch(
      dialog.open,
      (open) => {
        if (open) made.value?.show()
        else made.value?.close(dialog.answer())
      },
      { flush: 'post' },
    )
    expose({ element })
    return () => {
      const pane = h(
        'dialog',
        mergeProps(
          {
            id: dialog.id.value,
            'data-glass-dialog': '',
            'data-glass-card': '',
            'data-glass-alert': dialog.alert.value ? '' : undefined,
            'data-glass-inline': props.inline ? '' : undefined,
            role: dialog.alert.value ? 'alertdialog' : undefined,
            tabindex: -1,
          },
          attrs,
          { ref: element },
        ),
        slots['default']?.(),
      )
      if (!beside.value) return pane
      return body.value === null ? null : h(Teleport, { to: body.value }, [pane])
    }
  },
})

export type GlassDialogContentProps = PropsOf<typeof GlassDialogContent>
