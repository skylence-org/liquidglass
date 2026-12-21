import {
  createDropdownMenu,
  createMenu,
  type Align,
  type BackdropSource,
  type GlassMenu as Controller,
  type GlassMenuOptions,
  type GlassOptics,
  type Side,
} from '@skylence-ai/liquidglass'
import { useEffect, useLayoutEffect, useRef, type ComponentPropsWithoutRef, type ReactElement, type Ref } from 'react'

import { useKeptFocus } from './kept-focus.ts'
import { useMenu, type MenuState } from './menu-context.ts'
import { sourceOf, useRefs, type UseGlassOptions } from './use-glass.ts'

export type GlassMenuContentProps = {
  /** The glass's tint (0 to 1, default 0.6). */
  tint?: number | undefined
  /** The glass's frost in CSS px (default 10.25). */
  blur?: number | undefined
  optics?: GlassOptics | undefined
  /** The picture of the page behind it (the webgl2 tier); without one it is the css material. */
  backdrop?: UseGlassOptions['backdrop']
  live?: boolean | undefined
  tier?: UseGlassOptions['tier']
  /** Which side of the button it lies on (default `bottom`); it flips when there is no room. */
  side?: Side | undefined
  /** How it lines up along that side (default `start`; the dropdown menu's is `center`). */
  align?: Align | undefined
  /** The gap between the button and the menu, in px (default 8; the dropdown menu's is 12). */
  sideOffset?: number | undefined
  alignOffset?: number | undefined
  /** An arrow at the last item goes round to the first (default true). */
  loop?: boolean | undefined
  closeOnEscape?: boolean | undefined
  closeOnOutsidePress?: boolean | undefined
  ref?: Ref<HTMLDivElement> | undefined
} & ComponentPropsWithoutRef<'div'>

type Look = Omit<GlassMenuContentProps, 'ref' | keyof ComponentPropsWithoutRef<'div'>>
type Latest = { current: { menu: MenuState } }

/** The core options: only what was given, so the core's own defaults stay. */
function coreOptions(trigger: HTMLElement, look: Look, over: MenuState['over'], latest: Latest): GlassMenuOptions {
  const { tint, blur, optics, backdrop, live, tier, side, align, sideOffset, alignOffset, loop } = look
  const { closeOnEscape, closeOnOutsidePress } = look
  const source: BackdropSource | undefined = sourceOf(backdrop)
  const { tempo } = latest.current.menu
  return {
    trigger,
    ...(tint === undefined ? {} : { tint }),
    ...(blur === undefined ? {} : { blur }),
    ...(optics === undefined ? {} : { optics }),
    ...(source === undefined ? {} : { backdrop: source }),
    ...(live === undefined ? {} : { live }),
    ...(tier === undefined ? {} : { tier }),
    ...(side === undefined ? {} : { side }),
    ...(align === undefined ? {} : { align }),
    ...(sideOffset === undefined ? {} : { sideOffset }),
    ...(alignOffset === undefined ? {} : { alignOffset }),
    ...(over === undefined ? {} : { over }),
    ...(tempo === undefined ? {} : { tempo }),
    ...(loop === undefined ? {} : { loop }),
    ...(closeOnEscape === undefined ? {} : { closeOnEscape }),
    ...(closeOnOutsidePress === undefined ? {} : { closeOnOutsidePress }),
    // The trigger's press is the owner's to answer: the core only asks, and remembers where focus goes.
    onToggle: (next, focus) => {
      latest.current.menu.focus.current = focus
      latest.current.menu.change(next, { reason: 'trigger' })
      return false
    },
    onDismiss: (dismissal) => latest.current.menu.dismiss({ reason: dismissal.reason }),
  }
}

/** The core menu on the element, for as long as it is mounted; shown and closed with `menu.open`. */
// (One line over the limit with the focus it keeps while it is made again.)
// oxlint-disable-next-line eslint/max-lines-per-function
function useSurface(element: { current: HTMLDivElement | null }, menu: MenuState, look: Look, dropdown: boolean): void {
  const controller = useRef<Controller | null>(null)
  // What the menu calls back into is the latest render's.
  const latest = useRef({ menu })
  const kept = useKeptFocus()

  useLayoutEffect(() => {
    latest.current = { menu }
  })
  const { tint, blur, backdrop, live, tier, side, align, sideOffset, alignOffset, loop } = look
  const { closeOnEscape, closeOnOutsidePress } = look
  const { trigger } = menu
  const optics = look.optics === undefined ? undefined : JSON.stringify(look.optics)
  useEffect(() => {
    const node = element.current
    const { over } = latest.current.menu
    const make = dropdown ? createDropdownMenu : createMenu
    const made = node === null || trigger === null ? null : make(node, coreOptions(trigger, look, over, latest))
    controller.current = made
    if (latest.current.menu.open) made?.show(latest.current.menu.focus.current)
    kept.give(node)
    return () => {
      kept.destroy(node, made)
      controller.current = null
    }
    // `look` as a whole changes every render: what it holds is listed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    element,
    trigger,
    dropdown,
    menu.over,
    menu.tempo,
    tint,
    blur,
    optics,
    backdrop,
    live,
    tier,
    side,
    align,
    sideOffset,
    alignOffset,
    loop,
    closeOnEscape,
    closeOnOutsidePress,
  ])
  useEffect(() => {
    if (menu.open) controller.current?.show(menu.focus.current)
    else controller.current?.close()
  }, [menu.open, menu.focus])
}

/** The surface both menus share; the dropdown menu is the same one under another kind. */
export function MenuSurface({
  dropdown,
  tint,
  blur,
  optics,
  backdrop,
  live,
  tier,
  side,
  align,
  sideOffset,
  alignOffset,
  loop,
  closeOnEscape,
  closeOnOutsidePress,
  ref,
  children,
  ...props
}: GlassMenuContentProps & { dropdown: boolean }): ReactElement {
  const menu = useMenu()
  const element = useRef<HTMLDivElement | null>(null)
  const look = { tint, blur, optics, backdrop, live, tier, side, align, sideOffset, alignOffset, loop }
  useSurface(element, menu, { ...look, closeOnEscape, closeOnOutsidePress }, dropdown)
  return (
    <div
      id={menu.id}
      popover="manual"
      data-glass-popup={dropdown ? 'dropdown-menu' : 'menu'}
      data-glass-menu=""
      data-glass-card=""
      tabIndex={-1}
      {...props}
      ref={useRefs(element, ref)}
    >
      {children}
    </div>
  )
}

/**
 * The menu itself: a list of items placed against its trigger, 11rem wide at least, never a scroll box itself (the glass
 * is drawn a little past its edge). It is rendered shut and shown by the browser (the top layer) when the menu opens.
 */
export function GlassMenuContent(props: GlassMenuContentProps): ReactElement {
  return <MenuSurface {...props} dropdown={false} />
}
