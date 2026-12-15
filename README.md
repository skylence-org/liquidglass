# liquidglass

Liquid glass UI for the web. Early work, nothing is published yet.

## How it is built

- **CSS first.** Every surface has a complete plain CSS look before any script runs. WebGL2 refraction is added on top where the browser supports it, and dropped again under reduced transparency or higher contrast.
- **Framework-free core.** `@liquidglass/core` holds capability detection, the renderer and the glass primitives. Framework bindings (React first) stay thin.
- **Behaviour from Zag.js.** Keyboard, focus and ARIA come from tested state machines, not from the glass.

## Development

Requires Node `^22.18.0 || ^24.11.0 || >=26.0.0`.

```sh
npm install
npm run check   # format, lint and type check (Vite+: Oxfmt, Oxlint, tsrs)
npm run fix     # apply formatting and safe lint fixes
npm test        # Vitest
npm run build   # build every package (vp pack)
```

## License

MIT
