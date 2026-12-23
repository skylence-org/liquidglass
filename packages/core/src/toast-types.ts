/** What a toaster is given and gives back. */

import type { GlassOptics } from './card.ts'
import type { GlassTier } from './tier.ts'
import type { ToastAlign, ToastSide } from './toast-model.ts'
import type { BackdropSource } from './webgl.ts'

/** What a toast is about: it picks the icon, and how urgently a screen reader says it. */
export type ToastType = 'default' | 'success' | 'info' | 'warning' | 'error' | 'loading'

/** How a toast came to go. */
export type ToastCloseReason = 'timeout' | 'dismiss' | 'swipe' | 'action' | 'cleared'

export type GlassToastOptions = {
  /** Names the toast. Showing an id that is already on screen updates that toast. */
  id?: string
  title?: string
  description?: string
  /** Default `default` (no icon). `error` and `warning` are announced at once (`role="alert"`), the rest politely (`role="status"`). */
  type?: ToastType
  /** Milliseconds before it goes by itself (the toaster's `duration`, 5000, by default). `0` or `Infinity`: it stays until it is closed. A `loading` toast stays too. */
  duration?: number
  /** A button after the text, like Undo. The toast closes when it is pressed. */
  action?: { label: string; onAction: () => void }
  /** Called once as it goes, with the reason. */
  onClose?: (reason: ToastCloseReason) => void
}

/** The words the toaster says that are not yours: in the page's language. */
export type ToastLabels = {
  /** The accessible name of a toast's corner button (default `Close`). */
  close?: string
  /** The open list's button that folds it back into a pile (default `Show less`). */
  less?: string
  /** The open list's button that clears it (default `Clear`). */
  clear?: string
  /** The accessible name of the region the stack stands in (default `Notifications`). */
  region?: string
}

export type GlassToasterOptions = {
  /** Where the stack goes in the document (default `document.body`). */
  container?: HTMLElement
  /** The edge it stands on (default `top`). */
  side?: ToastSide
  /** Where along that edge (default `end`: the top right corner). */
  align?: ToastAlign
  /** How far it keeps from the edges of the screen, in px (default 16). */
  offset?: number
  /** How many toasts show at once; the rest wait for room (default 3). */
  maxVisible?: number
  /** The default time a toast stays, in ms (default 5000). */
  duration?: number
  /** Whether the stack is an open list. Given, it is yours (controlled): the stack asks through `onExpandedChange` and waits. Left out, the stack opens when it is pressed or focused and closes by itself. */
  expanded?: boolean
  onExpandedChange?: (expanded: boolean) => void
  /** A name shown at the start of the open list's header. */
  title?: string
  labels?: ToastLabels
  /** The key that moves the focus into the stack (default `F6`), or `null` for none. */
  shortcut?: string | null
  /** Whether the page leans in towards a toast as it arrives and ripples as it lets go (default `true`). `false` leaves the page still. Needs WebGL2 and no reduced motion; the page effects are loaded when the toaster is made, not with the core bundle. */
  gather?: boolean
  /** The toasts' glass: tint cover (0 to 1, default 0.6), frost in px (default 10.25), fine-tuning, the picture under them (webgl2 tier) and the highest tier. Read as each toast arrives. */
  tint?: number
  blur?: number
  optics?: GlassOptics
  backdrop?: BackdropSource
  live?: boolean
  tier?: GlassTier
}

/** The settings `configure` takes: everything but where the stack is put in the document. */
export type GlassToasterSettings = Omit<GlassToasterOptions, 'container'>

/** What a promise's toast says while it waits and as it settles. */
export type PromiseMessages<T> = {
  loading: string
  success: string | ((value: T) => string)
  error: string | ((reason: unknown) => string)
}

export type GlassToaster = {
  /** The region the stack stands in. */
  readonly element: HTMLElement
  /** How many toasts there are on screen or waiting. */
  readonly count: number
  /** Shows a toast and returns its id. A string is a title. */
  show(toast: string | GlassToastOptions): string
  /** Changes a toast that is still there: its text, type, action or time. */
  update(id: string, patch: Omit<GlassToastOptions, 'id'>): void
  /** Dismisses one toast, or every toast. */
  dismiss(id?: string): void
  /** A `loading` toast that turns into `success` or `error` as the promise settles. Returns the promise. */
  promise<T>(promise: Promise<T>, messages: PromiseMessages<T>): Promise<T>
  /** Opens or closes the list (the stack asks `onExpandedChange` first when it is controlled). */
  setExpanded(expanded: boolean): void
  /** Changes the settings of a stack that is already up; one that is `undefined` is its default again. The glass options reach the toasts that arrive after. */
  configure(settings: { [Name in keyof GlassToasterSettings]: GlassToasterSettings[Name] | undefined }): void
  /** Takes the stack away: its timers, listeners and glass. Safe to call twice. */
  destroy(): void
}
