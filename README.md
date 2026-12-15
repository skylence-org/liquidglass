# liquidglass

Liquid glass UI for the web. Early work, nothing is published yet.

## Design

- **CSS first.** `@skylence-ai/liquidglass/glass.css` gives any element with `data-glass` the frosted material from CSS alone, before any script runs. It sits in the `components` cascade layer with no specificity: an unlayered class of yours and a Tailwind utility override it in any load order, and so does a cascade layer of your own that comes after `components`. Dark mode, reduced transparency, more contrast and forced colours are states of the material, and the opaque states follow the page's theme.
- **Refraction where it is drawn.** `createGlass(element)` adds a bent rim through an SVG displacement filter in `backdrop-filter`. Only Chromium-family browsers draw that; Safari and Firefox keep the frosted material.
- **The look of Liquid Glass UI, in every engine.** `createGlass(element, { backdrop })` takes an image or canvas under the glass and, where WebGL2 is available, draws the glass as [Liquid Glass UI](https://github.com/bilalgursen/liquid-glass) draws its button glass: its own shader, given the same values, so the two match pixel for pixel (`packages/core/e2e/reference`). Every glass on a page shares one WebGL context, and a backdrop is uploaded once, not on every frame.
- **Framework-free core.** The core package holds the material, the tier detection and `createGlass`. Framework bindings (React first) stay thin.
- **Behaviour from Zag.js.** Keyboard, focus and ARIA will come from Zag.js state machines, not from the glass.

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

MIT. The webgl2 tier's fragment shader (`packages/core/src/glass-shader.ts`) is copied from Liquid Glass UI, and the values it is given (`look.ts`), the page-colour resolver and the corner rule are ported from its engine: MIT, Copyright (c) 2026 Bilal Abdullah Gürşen. Its bezel bend is from Glisse, MIT, Copyright (c) 2026 Kelvin Zhang. See NOTICE.
