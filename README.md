# liquidglass

Liquid glass UI for the web. Early work, nothing is published yet.

## Design

- **CSS first.** Every surface gets a complete plain CSS look before any script runs. WebGL2 refraction goes on top where the browser supports it, and is dropped under reduced transparency or higher contrast. `detectGlassTier` in `@liquidglass/core` already makes that choice; the renderer comes next.
- **Framework-free core.** The core package will hold capability detection, the renderer and the glass primitives. Framework bindings (React first) stay thin.
- **Behaviour from Zag.js.** Keyboard, focus and ARIA will come from Zag.js state machines, not from the glass.

## Development

Requires Node `^22.18.0 || ^24.11.0 || >=26.0.0`.

```sh
npm install
npm run check   # format, lint and type check (Vite+: Oxfmt, Oxlint, tsrs)
npm run fix     # apply formatting and safe lint fixes
npm test        # Vitest
npm run build   # build every package (vp pack)
```

`npm install` installs the git hooks (lefthook) through the `prepare` script. Before a commit, staged files are formatted and linted. Before a push, the full check and the tests run. Once installed, the hooks fail instead of being skipped when lefthook is missing.

## License

MIT
