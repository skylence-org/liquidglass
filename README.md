# liquidglass

Liquid glass UI for the web. Early work, nothing is published yet.

## Design

- **CSS first.** `@liquidglass/core/glass.css` gives any element with `data-glass` the frosted material from CSS alone, before any script runs. It sits in the `components` cascade layer with no specificity: an unlayered class of yours and a Tailwind utility override it in any load order, and so does a cascade layer of your own that comes after `components`. Dark mode, reduced transparency, more contrast and forced colours are states of the material, and the opaque states follow the page's theme.
- **Refraction where it is drawn.** `createGlass(element)` adds a bent rim through an SVG displacement filter in `backdrop-filter`. Only Chromium-family browsers draw that today; Safari and Firefox keep the frosted material. A WebGL2 renderer is planned.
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

MIT
