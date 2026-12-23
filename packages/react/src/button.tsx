import type { GlassTempo } from '@skylence-ai/liquidglass'
import { useRef, type ComponentPropsWithoutRef, type ReactElement, type ReactNode, type Ref } from 'react'

import { useGlass, useRefs, type PlainGlassOptions } from './use-glass.ts'

export type GlassButtonSize = 'sm' | 'md' | 'lg' | 'xl'

export type GlassButtonProps = ComponentPropsWithoutRef<'button'> &
  PlainGlassOptions & {
    ref?: Ref<HTMLButtonElement> | undefined
    /** Height 32, 40, 48 or 64 px, with its padding, gap, type and icon size. Default `md`. */
    size?: GlassButtonSize | undefined
    /** An icon element, beside the label. */
    icon?: ReactNode
    /** Which side of the label the icon is on. Default `end`. */
    iconPosition?: 'start' | 'end' | undefined
    /** Its own tempo, over the page's (`setGlassTempo`): marked on the button as `data-glass-tempo`, for what changes inside it. */
    tempo?: GlassTempo | undefined
  }

/**
 * A button made of glass, after Liquid Glass UI's GlassButton: a real `<button>` (type `button`
 * unless you say otherwise) that is the glass itself, so focus, the keyboard, `disabled` and forms
 * are the browser's own. It answers the pointer and the keys (`interactive`, default true) once it
 * draws on the webgl2 tier: clear glass from a `backdrop`, tinted glass (`material="tinted"`, in
 * the button's own background colour: give it one with a class or a style) with none. Held and
 * dragged, it follows the pointer a little way, stretches along the pull and swings back when let
 * go (`pull`, default true, as theirs; a press that does not move clicks as ever). Its look before
 * that, and where that cannot draw, comes from `glass.css` (`data-glass-button`), as do its sizes;
 * your own classes override both.
 */
export function GlassButton({
  size = 'md',
  icon,
  iconPosition = 'end',
  tempo,
  refraction,
  bevel,
  tint,
  material,
  backdrop,
  live,
  interactive = true,
  pull = true,
  tier,
  type = 'button',
  ref,
  children,
  ...props
}: GlassButtonProps): ReactElement {
  const element = useRef<HTMLButtonElement | null>(null)
  useGlass(element, { refraction, bevel, tint, material, backdrop, live, interactive, pull, tier })
  return (
    <button
      data-glass=""
      data-glass-button=""
      data-glass-size={size}
      data-glass-tempo={tempo}
      data-glass-material={material === 'tinted' ? 'tinted' : undefined}
      type={type}
      {...props}
      ref={useRefs(element, ref)}
    >
      {iconPosition === 'start' ? icon : null}
      {children}
      {iconPosition === 'end' ? icon : null}
    </button>
  )
}
