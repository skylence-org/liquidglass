# liquidglass

Liquid glass UI for the web. Early work, nothing is published yet.

## Design

- **CSS first.** `@skylence-ai/liquidglass/glass.css` gives any element with `data-glass` the frosted material from CSS alone, before any script runs. It sits in the `components` cascade layer with no specificity: an unlayered class of yours and a Tailwind utility override it in any load order, and so does a cascade layer of your own that comes after `components`. Dark mode, reduced transparency, more contrast and forced colours are states of the material, and the opaque states follow the page's theme.
- **Refraction where it is drawn.** `createGlass(element)` adds a bent rim through an SVG displacement filter in `backdrop-filter`. Only Chromium-family browsers draw that; Safari and Firefox keep the frosted material.
- **The look of Liquid Glass UI, in every engine.** `createGlass(element, { backdrop })` takes an image or canvas under the glass and, where WebGL2 is available, draws the glass as [Liquid Glass UI](https://github.com/bilalgursen/liquid-glass) draws its button glass: its own shader, given the same values, so the two match pixel for pixel (`packages/core/e2e/reference`). Every glass on a page shares one WebGL context, and a backdrop is uploaded once, not on every frame.
- **Interactive glass, opt-in.** `createGlass(element, { backdrop, interactive: true })` makes webgl2 glass answer the pointer as Liquid Glass UI's buttons do, on the same springs and numbers: it swells under the mouse, its width and height wobbling out of phase; a press grows it more, lets light in where it lands and lightens it while it is held; and the rim light leans towards the mouse. Space and Enter light the glass in the focused element. The swell is the element's CSS `scale`, so its content grows with it (leave `scale` out of any `transition` on the element). Under reduced motion it neither swells nor flashes, and the light under a press comes and goes at once, as in their kit. Every glass of a page draws on one frame loop, which stops once nothing moves.
- **Light or dark glass.** Webgl2 glass sets `data-glass-tone` to `light` (white glass, on a light page) or `dark` (black glass, on a dark one), so its text can follow, for example with Tailwind: `data-[glass-tone=dark]:text-white`.
- **Buttons.** `data-glass-button` on a `<button>` (or a link) gives it Liquid Glass UI's GlassButton layout, its four sizes (`data-glass-size`: `sm`, `md`, `lg`, `xl`) and its look until the glass draws, from glass.css alone. In React, `<GlassButton>` renders that button with the glass on it, interactive by default; focus, the keyboard, `disabled` and forms are the browser's own.
- **Framework-free core.** The core package holds the material, the tier detection and `createGlass`. Framework bindings (React first) stay thin.
- **Behaviour from Zag.js.** Keyboard, focus and ARIA will come from Zag.js state machines where a component needs more than the native element, not from the glass.

## Development

Requires Node `^22.18.0 || ^24.11.0 || >=26.0.0`.

```sh
npm install
npm run check   # format, lint and type check (Vite+: Oxfmt, Oxlint, tsrs)
npm run fix     # apply formatting and safe lint fixes
npm test        # unit tests (Vitest)
npm run test:browser  # browser tests; first run: npx playwright install chromium firefox webkit
npm run build   # build every package (vp pack)
```

`npm install` installs the git hooks (lefthook) through the `prepare` script. Before a commit, staged files are formatted and linted. Before a push, the full check and the tests run. Once installed, the hooks fail instead of being skipped when lefthook is missing.

## License

MIT. The webgl2 tier's fragment shader (`packages/core/src/glass-shader.ts`) is copied from Liquid Glass UI, and the values it is given (`look.ts`), the page-colour resolver, the corner rule and the hover and press of interactive glass (`motion.ts`, `pose.ts`) are ported from its engine; the button's props, sizes and fallback look come from its GlassButton: MIT, Copyright (c) 2026 Bilal Abdullah Gürşen. Its bezel bend is from Glisse, MIT, Copyright (c) 2026 Kelvin Zhang. See NOTICE.
