/**
 * How a glass surface is drawn. `css` is the floor every browser gets: a frosted panel from
 * plain CSS, painted before any script runs. `webgl2` adds refraction on top of it.
 */
export type GlassTier = 'css' | 'webgl2'

/** The parts of the browser the check reads. Pass your own to test it, or to check another window. */
export type GlassEnvironment = {
  document?: Pick<Document, 'createElement'> | undefined
  matchMedia?: ((query: string) => Pick<MediaQueryList, 'matches'>) | undefined
}

/**
 * The best tier this environment supports. It stays on `css` during server rendering (no
 * document), when the user asks for reduced transparency or more contrast, and when a WebGL2
 * context cannot be created. The context made for the test is released straight away: a page
 * may only hold a limited number of them.
 */
export function detectGlassTier(env: GlassEnvironment = globalThis): GlassTier {
  const { document, matchMedia } = env
  if (!document) return 'css'
  if (matchMedia?.('(prefers-reduced-transparency: reduce), (prefers-contrast: more)').matches === true) return 'css'
  let gl: WebGL2RenderingContext | null = null
  try {
    gl = document.createElement('canvas').getContext('webgl2')
  } catch {
    return 'css'
  }
  if (!gl) return 'css'
  gl.getExtension('WEBGL_lose_context')?.loseContext()
  return 'webgl2'
}
