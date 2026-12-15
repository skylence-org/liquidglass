/**
 * How a glass surface is drawn. `css` is the floor every browser gets: the frosted material
 * from glass.css, painted before any script runs. `svg` adds refraction at the rim through an
 * SVG displacement filter in `backdrop-filter`, which only Chromium draws. `webgl2` draws a backdrop
 * the app hands over (an image, canvas or video) in a WebGL2 canvas inside the glass, in any engine.
 */
export type GlassTier = 'css' | 'svg' | 'webgl2'

/** The parts of the browser the check reads. Pass your own to test it, or to check another window. */
export type GlassEnvironment = {
  document?: unknown
  matchMedia?: ((query: string) => Pick<MediaQueryList, 'matches'>) | undefined
  CSS?: { supports(property: string, value: string): boolean } | undefined
}

/** Preferences under which the glass stays plain: the material turns opaque, or system colours take over. */
export const PLAIN_QUERY = '(prefers-reduced-transparency: reduce), (prefers-contrast: more), (forced-colors: active)'

/**
 * The best tier this environment draws. It stays on `css` during server rendering (no document),
 * when the user asks for reduced transparency, more contrast or forced colours, and when the
 * browser cannot apply an SVG filter as a backdrop filter.
 */
export function detectGlassTier(env: GlassEnvironment = globalThis): GlassTier {
  if (env.document === undefined) return 'css'
  if (env.matchMedia?.(PLAIN_QUERY).matches === true) return 'css'
  return supportsSvgBackdrop(env) ? 'svg' : 'css'
}

/**
 * Whether the browser draws an SVG filter as a backdrop filter. WebKit and Gecko accept the syntax
 * too, but neither is known to draw it, and a filter list they cannot draw may take the blur down
 * with it. So the check also asks for features of those engines (`-webkit-backdrop-filter` in
 * WebKit, `-moz-appearance` in Gecko) and keeps them on the blur that works.
 */
export function supportsSvgBackdrop(env: GlassEnvironment): boolean {
  const css = env.CSS
  if (css === undefined) return false
  return (
    css.supports('backdrop-filter', 'url(#liquidglass)') &&
    !css.supports('-webkit-backdrop-filter', 'none') &&
    !css.supports('-moz-appearance', 'none')
  )
}
