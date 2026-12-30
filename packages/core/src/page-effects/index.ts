/**
 * Page effects: the page itself moves under glass, drawn from a picture of it (page-picture) by the
 * webgl2 tier's one renderer. Opt-in: import it from `@skylence-ai/liquidglass/page-effects`; the
 * core bundle has none of it.
 */
import { createGlass } from '../index.ts'

export { GATHER } from './lean-math.ts'
export { canGather, gatherPage, leanPage, type GatherOptions, type PageLean } from './lean.ts'
export {
  canSweep,
  endSweep,
  SWEEP,
  SWEEP_CSS,
  sweepFrom,
  sweepPage,
  type SweepFrom,
  type SweepLook,
  type SweepNumbers,
  type SweepOptions,
  type SweepWave,
} from './sweep.ts'
export { LANDING_TURN } from './sweep-numbers.ts'
export { pressPage } from './sweep-press.ts'
export { pullPage } from './sweep-pull.ts'
export { THEME_PALETTE, THEME_TURN, turnTheme, type ThemeName } from './sweep-theme.ts'

// Core through its own entry, so that the bundler keeps core's modules (the one renderer the lean
// draws with) in dist/index.mjs and this bundle imports them from there: one renderer, one copy of
// core. A bundler keeps an import only for a binding that is used; this is that use.
if (typeof createGlass !== 'function') throw new TypeError('page-effects: the core bundle is missing')
