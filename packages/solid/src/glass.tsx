import { splitProps, type ComponentProps, type JSX } from 'solid-js'

import { glassKeys, useGlass, type PlainGlassOptions } from './use-glass.ts'

export type GlassProps = ComponentProps<'div'> & PlainGlassOptions

/**
 * A div of glass. The material comes from `@skylence-ai/liquidglass/glass.css` (import it once); this
 * adds refraction where the browser draws it. That happens in an effect, which the server never
 * runs, so the server and the client render the same markup: `data-glass` only, never a tier.
 */
export function Glass(props: GlassProps): JSX.Element {
  // The null after the children, in the JSX below, makes Solid insert them before a marker.
  // A lone child is put in place through `firstChild`, which once the glass has drawn is its canvas.
  const [options, local, rest] = splitProps(props, glassKeys, ['ref', 'children'])
  let element: HTMLDivElement | undefined
  useGlass(() => element, options)
  return (
    <div
      data-glass=""
      data-glass-material={options.material === 'tinted' ? 'tinted' : undefined}
      {...rest}
      ref={(node) => {
        element = node
        if (typeof local.ref === 'function') local.ref(node)
      }}
    >
      {local.children}
      {null}
    </div>
  )
}
