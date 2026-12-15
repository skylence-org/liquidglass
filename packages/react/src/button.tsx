import { useRef, type ComponentPropsWithoutRef, type ReactElement, type ReactNode, type Ref } from 'react'

import { useGlass, useRefs, type UseGlassOptions } from './use-glass.ts'

export type GlassButtonSize = 'sm' | 'md' | 'lg' | 'xl'

export type GlassButtonProps = ComponentPropsWithoutRef<'button'> &
  UseGlassOptions & {
    ref?: Ref<HTMLButtonElement> | undefined
    /** Height 32, 40, 48 or 64 px, with its padding, gap, type and icon size. Default `md`. */
    size?: GlassButtonSize | undefined
    /** An icon element, beside the label. */
    icon?: ReactNode
    /** Which side of the label the icon is on. Default `end`. */
    iconPosition?: 'start' | 'end' | undefined
  }

/**
 * A button made of glass, after Liquid Glass UI's GlassButton: a real `<button>` (type `button`
 * unless you say otherwise) that is the glass itself, so focus, the keyboard, `disabled` and forms
 * are the browser's own. It answers the pointer and the keys (`interactive`, default true) once it
 * draws from a `backdrop` on the webgl2 tier. Its look before that, and where that cannot draw,
 * comes from `glass.css` (`data-glass-button`), as do its sizes; your own classes override both.
 */
export function GlassButton({
  size = 'md',
  icon,
  iconPosition = 'end',
  refraction,
  bevel,
  tint,
  backdrop,
  live,
  interactive = true,
  tier,
  type = 'button',
  ref,
  children,
  ...props
}: GlassButtonProps): ReactElement {
  const element = useRef<HTMLButtonElement | null>(null)
  useGlass(element, { refraction, bevel, tint, backdrop, live, interactive, tier })
  return (
    <button
      data-glass=""
      data-glass-button=""
      data-glass-size={size}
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
