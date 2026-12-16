import { useRef, type ComponentPropsWithoutRef, type ReactElement, type Ref } from 'react'

import { useGlass, useRefs, type UseGlassOptions } from './use-glass.ts'

export type GlassProps = ComponentPropsWithoutRef<'div'> &
  UseGlassOptions & {
    ref?: Ref<HTMLDivElement> | undefined
  }

/**
 * A div of glass. The material comes from `@skylence-ai/liquidglass/glass.css` (import it once); this
 * adds refraction where the browser draws it. That happens in an effect, after hydration, so the
 * server and the client render the same markup: `data-glass` only, never a tier.
 */
export function Glass({
  refraction,
  bevel,
  tint,
  backdrop,
  live,
  interactive,
  tier,
  ref,
  ...props
}: GlassProps): ReactElement {
  const element = useRef<HTMLDivElement | null>(null)
  useGlass(element, { refraction, bevel, tint, backdrop, live, interactive, tier })
  return <div data-glass="" {...props} ref={useRefs(element, ref)} />
}
