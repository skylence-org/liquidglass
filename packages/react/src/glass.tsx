import { createGlass, type GlassOptions } from '@liquidglass/core'
import { useCallback, useEffect, useRef, type ComponentPropsWithoutRef, type ReactElement, type Ref } from 'react'

export type GlassProps = ComponentPropsWithoutRef<'div'> & GlassOptions & { ref?: Ref<HTMLDivElement> | undefined }

/**
 * A div of glass. The material comes from `@liquidglass/core/glass.css` (import it once); this
 * adds refraction where the browser draws it. That happens in an effect, after hydration, so the
 * server and the client render the same markup: `data-glass` only, never a tier.
 */
export function Glass({ refraction, bevel, ref, ...props }: GlassProps): ReactElement {
  const element = useRef<HTMLDivElement | null>(null)
  const setRef = useCallback(
    (node: HTMLDivElement | null) => {
      element.current = node
      if (typeof ref === 'function') ref(node)
      else if (ref !== null && ref !== undefined) ref.current = node
    },
    [ref],
  )

  useEffect(() => {
    const node = element.current
    const options = { ...(refraction === undefined ? {} : { refraction }), ...(bevel === undefined ? {} : { bevel }) }
    const glass = node === null ? null : createGlass(node, options)
    return () => {
      glass?.destroy()
    }
  }, [refraction, bevel])

  return <div data-glass="" {...props} ref={setRef} />
}
