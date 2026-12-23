import {
  createToaster,
  type GlassToaster as Toaster,
  type GlassToasterOptions,
  type GlassToastOptions,
  type PromiseMessages,
  type ToastType,
} from '@skylence-ai/liquidglass'
import { defineComponent, onBeforeUnmount, onMounted, watch } from 'vue'

import { given, type Given } from './made.ts'
import { cardProps, carries, optional, sourceBackdrop, type PropsOf } from './props.ts'
import { sourceOf } from './use-glass.ts'

/** What was told before, as no longer said: the glass package goes back to its default for it. */
const unsaid = (before: object): Record<string, undefined> =>
  Object.fromEntries(Object.keys(before).map((name) => [name, undefined]))

/** The toasters on the page, newest last: `toast()` shows in the last one, and what was asked before any stood waits for it. */
const toasters: Toaster[] = []
const waiting: ((toaster: Toaster) => void)[] = []

/** Runs now where a toaster stands, else when one mounts (a toast asked for before the first render is shown, not lost). */
function later(run: (toaster: Toaster) => void): void {
  const toaster = toasters.at(-1)
  if (toaster !== undefined) run(toaster)
  // (On the server none ever will: what waited there would be held for as long as the server runs.)
  else if (typeof document !== 'undefined') waiting.push(run)
}

/** Shows a toast in the page's toaster: a title, or the toast's options. Returns its id, once it is shown; before a toaster has mounted it waits for one. On the server it does nothing. */
function show(content: string | GlassToastOptions): string | undefined {
  let id: string | undefined
  later((toaster) => {
    id = toaster.show(content)
  })
  return id
}

function typed(type: ToastType): (content: string | GlassToastOptions) => string | undefined {
  return (content) => show({ ...(typeof content === 'string' ? { title: content } : content), type })
}

/** The `toast` function: a title or options shows a toast, and its methods set the type, update, dismiss and follow a promise. */
export type ToastFunction = {
  (content: string | GlassToastOptions): string | undefined
  success(content: string | GlassToastOptions): string | undefined
  info(content: string | GlassToastOptions): string | undefined
  warning(content: string | GlassToastOptions): string | undefined
  error(content: string | GlassToastOptions): string | undefined
  loading(content: string | GlassToastOptions): string | undefined
  update(id: string, patch: Omit<GlassToastOptions, 'id'>): void
  dismiss(id?: string): void
  promise<T>(promise: Promise<T>, messages: PromiseMessages<T>): Promise<T>
}

/**
 * Shows a toast from anywhere, in the `<GlassToaster />` that is mounted (the last one, if there
 * are several). `toast('Saved')`, `toast.success('Saved')`. Returns the toast's id, or
 * `undefined` when no toaster is mounted yet: the toast then waits and is shown as one mounts.
 */
export const toast: ToastFunction = Object.assign(show, {
  success: typed('success'),
  info: typed('info'),
  warning: typed('warning'),
  error: typed('error'),
  loading: typed('loading'),
  update: (id: string, patch: Omit<GlassToastOptions, 'id'>): void => {
    later((toaster) => {
      toaster.update(id, patch)
    })
  },
  dismiss: (id?: string): void => {
    toasters.at(-1)?.dismiss(id)
  },
  promise: <T>(promise: Promise<T>, messages: PromiseMessages<T>): Promise<T> => {
    // (Before a toaster has mounted, its loading toast waits for one; the promise is the caller's either way.)
    later((toaster) => {
      void toaster.promise(promise, messages)
    })
    return promise
  },
})

/**
 * A stack of glass toasts at one corner or edge of the screen. Mount it once, near the root of the
 * app; `toast()` then shows a toast from anywhere. It renders nothing itself: the stack stands in
 * the top layer (`container`, `document.body` by default). A toast is card glass over whatever
 * lies behind it: the css tier, or webgl2 where you pass a `backdrop`. Its look before the glass
 * draws, and where it cannot, comes from `glass.css` (`data-glass-toast`). The stack opens into a
 * list when it is pressed or focused (`expanded` makes it yours), timers wait while the pointer or
 * the focus is on it, a toast is swiped away towards its edge, and each is a live region (`status`,
 * or `alert` for an error or a warning). `labels` puts the words in the page's language.
 */
export const GlassToaster = defineComponent({
  name: 'GlassToaster',
  inheritAttrs: false,
  props: {
    /** The edge it stands on (default `top`). */
    side: optional<GlassToasterOptions['side']>(String),
    /** Where along that edge (default `end`: the top right corner). */
    align: optional<GlassToasterOptions['align']>(String),
    /** How far it keeps from the edges of the screen, in px (default 16). */
    offset: optional<number>(Number),
    /** How many toasts show at once; the rest wait for room (default 3). */
    maxVisible: optional<number>(Number),
    /** The default time a toast stays, in ms (default 5000). */
    duration: optional<number>(Number),
    /** Whether the stack is an open list, for a stack its owner keeps (`v-model:expanded`, or with `expandedChange`). */
    expanded: optional<boolean>(Boolean),
    /** Whether it starts open, for a stack of its own. */
    defaultExpanded: Boolean,
    /** Where the stack goes in the document (default `document.body`). */
    container: optional<HTMLElement>(Object),
    /** A name shown at the start of the open list's header. */
    title: optional<string>(String),
    /** The words the toaster says that are not yours, in the page's language. */
    labels: optional<GlassToasterOptions['labels']>(Object),
    /** The key that moves the focus into the stack (default `F6`), or `null` for none. */
    shortcut: optional<string | null>([String, null]),
    /** Whether the page leans in towards a toast as it arrives and ripples as it lets go (default true). */
    gather: optional<boolean>(Boolean),
    /** The toasts' glass, read as each toast arrives: tint cover (0 to 1, default 0.6). */
    tint: cardProps.tint,
    /** Its frost, in px (default 10.25). */
    blur: cardProps.blur,
    /** Its fine-tuning. */
    optics: cardProps.optics,
    /** The picture under the toasts (webgl2 tier): an image or canvas, or a ref to it. */
    backdrop: sourceBackdrop,
    live: cardProps.live,
    /** The highest tier to use. */
    tier: cardProps.tier,
  },
  // The stack opened or closed, or (controlled) asks to.
  emits: { 'update:expanded': carries<boolean>(), expandedChange: carries<boolean>() },
  setup(props, { emit }) {
    let made: Toaster | null = null
    const settings = (): Given<GlassToasterOptions> => {
      const { defaultExpanded: _starts, container: _place, backdrop, ...rest } = props
      return given({ ...rest, backdrop: sourceOf(backdrop) })
    }
    const make = (): void => {
      const { container } = props
      const toaster = createToaster({
        ...settings(),
        ...(container === undefined ? {} : { container }),
        onExpandedChange: (open) => {
          emit('update:expanded', open)
          emit('expandedChange', open)
        },
      })
      if (props.defaultExpanded && props.expanded === undefined) toaster.setExpanded(true)
      made = toaster
      toasters.push(toaster)
      for (const run of waiting.splice(0)) run(toaster)
    }
    const drop = (): void => {
      if (made === null) return
      toasters.splice(toasters.indexOf(made), 1)
      made.destroy()
      made = null
    }
    onMounted(() => {
      make()
      // Another container is another stack; every other setting reaches the one that stands, and its toasts stay.
      watch(
        () => props.container,
        () => {
          drop()
          make()
        },
        { flush: 'post' },
      )
      watch(settings, (now, before) => made?.configure({ ...unsaid(before), ...now }), { flush: 'post' })
    })
    onBeforeUnmount(drop)
    return () => null
  },
})

export type GlassToasterProps = PropsOf<typeof GlassToaster>
