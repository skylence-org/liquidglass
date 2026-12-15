import { createGlass, type BackdropSource, type GlassOptions } from '@skylence-ai/liquidglass'
import {
  useCallback,
  useEffect,
  useRef,
  type ComponentPropsWithoutRef,
  type ReactElement,
  type Ref,
  type RefObject,
} from 'react'

export type GlassProps = ComponentPropsWithoutRef<'div'> &
  Omit<GlassOptions, 'backdrop'> & {
    ref?: Ref<HTMLDivElement> | undefined
    /**
     * The image or canvas under the glass, or a ref to it. Where WebGL2 is available the glass then
     * draws itself from it (the webgl2 tier). A ref is read when the glass mounts.
     */
    backdrop?: RefObject<BackdropSource | null> | BackdropSource | null | undefined
  }

function sourceOf(backdrop: GlassProps['backdrop']): BackdropSource | undefined {
  if (backdrop === null || backdrop === undefined) return undefined
  if (backdrop instanceof HTMLImageElement || backdrop instanceof HTMLCanvasElement) return backdrop
  return backdrop.current ?? undefined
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
    // Read here, not while rendering: a ref to a sibling is only set once React has committed.
    const source = sourceOf(backdrop)
    const glass =
      node === null
        ? null
        : createGlass(node, {
            ...(refraction === undefined ? {} : { refraction }),
            ...(bevel === undefined ? {} : { bevel }),
            ...(tint === undefined ? {} : { tint }),
            ...(source === undefined ? {} : { backdrop: source }),
            ...(live === undefined ? {} : { live }),
            ...(interactive === undefined ? {} : { interactive }),
            ...(tier === undefined ? {} : { tier }),
          })
    return () => {
      glass?.destroy()
    }
  }, [refraction, bevel, tint, backdrop, live, interactive, tier])

  return <div data-glass="" {...props} ref={setRef} />
}
