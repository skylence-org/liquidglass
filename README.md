# liquidglass

Liquid glass UI for the web. Early work, nothing is published yet.

## Design

- **CSS first.** `@skylence-ai/liquidglass/glass.css` gives any element with `data-glass` the frosted material from CSS alone, before any script runs. It sits in the `components` cascade layer with no specificity: an unlayered class of yours and a Tailwind utility override it in any load order, and so does a cascade layer of your own that comes after `components`. Dark mode, reduced transparency, more contrast and forced colours are states of the material, and the opaque states follow the page's theme.
- **Refraction where it is drawn.** `createGlass(element)` adds a bent rim through an SVG displacement filter in `backdrop-filter`. Only Chromium-family browsers draw that; Safari and Firefox keep the frosted material.
- **The look of Liquid Glass UI, in every engine.** `createGlass(element, { backdrop })` takes an image or canvas under the glass and, where WebGL2 is available, draws the glass as [Liquid Glass UI](https://github.com/bilalgursen/liquid-glass) draws its button glass: its own shader, given the same values, so the two match pixel for pixel (`packages/core/e2e/reference`). Every glass on a page shares one WebGL context, and a backdrop is uploaded once, not on every frame.
- **Tinted glass, no backdrop needed.** `createGlass(element, { material: 'tinted' })` draws Liquid Glass UI's tinted material: glass in the element's own CSS background colour (a class or a style colours it, hover colours too, cross-fading), with the same light, shadow, rim and press as clear glass and a 1 px line where the element has a solid border. It refracts nothing, so it reaches the webgl2 tier wherever WebGL2 is there, with no image or canvas. Drawn, it hides the element's own fill, border colour and shadow (`data-glass-material="tinted"`); a background image, a dashed border or no colour at all stays on the tier below.
- **Interactive glass, opt-in.** `createGlass(element, { backdrop, interactive: true })` makes webgl2 glass answer the pointer as Liquid Glass UI's buttons do, on the same springs and numbers: it swells under the mouse, its width and height wobbling out of phase; a press grows it more, lets light in where it lands and lightens it while it is held; and the rim light leans towards the mouse. Space and Enter light the glass in the focused element. The swell is the element's CSS `scale`, so its content grows with it (leave `scale` out of any `transition` on the element). Under reduced motion it neither swells nor flashes, and the light under a press comes and goes at once, as in their kit. Every glass of a page draws on one frame loop, which stops once nothing moves.
- **Pull, opt-in.** `createGlass(element, { interactive: true, pull: true })` lets a held pointer drag the glass after itself, as Liquid Glass UI's buttons do: it follows a little way through a rubber band, stretches along the pull and thins across it, stays pressed while held, and swings back like gel when let go, on their numbers (`PULL`, after Glass HQ's liquid-glass). It moves the element with CSS `translate` (added to the element's own, from a class) and stretches it with `scale`, so leave both out of any `transition`. A press that does not move clicks as ever, the keys move nothing, and under reduced motion nothing is pulled.
- **Light or dark glass.** Webgl2 glass sets `data-glass-tone` to `light` (white glass, on a light page) or `dark` (black glass, on a dark one), so its text can follow, for example with Tailwind: `data-[glass-tone=dark]:text-white`.
- **Buttons.** `data-glass-button` on a `<button>` (or a link) gives it Liquid Glass UI's GlassButton layout, its four sizes (`data-glass-size`: `sm`, `md`, `lg`, `xl`) and its look until the glass draws, from glass.css alone. In React, `<GlassButton>` renders that button with the glass on it, interactive and pulled by default (`pull={false}` keeps it in place), clear over a `backdrop` or tinted (`material="tinted"` with a background colour of yours); focus, the keyboard, `disabled` and forms are the browser's own.
- **Cards.** `createGlass(element, { backdrop, kind: 'card' })` draws Liquid Glass UI's GlassCard: the rim pulls the backdrop towards the centre, then a 3 px frost (`blur`), 1.5 times as saturated, under an 85% white tint (62% of a dark grey on a dark page, with a white line inside the rim), unlit, with a soft CSS shadow from glass.css (`data-glass-card`). It stays still under the pointer and takes the light of a press alone. In React, Vue, Solid and Svelte `<GlassCard>` is that div, and in Angular `<div lgGlassCard>` is, clear over a `backdrop` or tinted. The frost is drawn once into one picture that every card shares; it only grows (a large card at 2 device pixels per CSS pixel leaves a few MB) and is freed when the last glass on the page goes, as in theirs.
- **Page pictures, opt-in.** `@skylence-ai/liquidglass/page-picture` takes a picture of the viewport (a canvas, or an ImageData) for effects that move the whole page under glass: `createGlass(pane, { backdrop: picture.source })`. HTML-in-canvas draws it in Chromium; elsewhere Liquid Glass UI's dom-snapshot paints it, patched, timed per picture so a slow page drops to scale 1 or two frames. `packages/core/e2e/page-lean.ts` is a demo.
- **Page effects, opt-in.** `@skylence-ai/liquidglass/page-effects` leans the page in towards a point and ripples (`gatherPage`, `leanPage`), from Liquid Glass UI's glass-gather, drawn by the glass's own renderer from a page picture: no second WebGL context.
- **Svelte.** `@skylence-ai/liquidglass-svelte` (Svelte 5) has `<Glass>`, `<GlassButton>` and `<GlassCard>` with the same markup and props as React's (the icon is a snippet), and the glass as an attachment for any element of your own: `<a {@attach glass({ backdrop })}>`.
- **Angular.** `@skylence-ai/liquidglass-angular` does the same in Angular: `<button lgGlassButton>` makes a real button the glass, `<div lgGlassCard>` a real div the card glass, `<lg-glass>` is a block of glass, and the `lgGlass` directive puts glass on an element of your own.
- **Framework-free core.** The core package holds the material, the tier detection and `createGlass`. Framework bindings (React first) stay thin.
- **Vue.** `@skylence-ai/liquidglass-vue` has the same `<Glass>`, `<GlassButton>` and `<GlassCard>` for Vue 3.5 and later, and `useGlass(target, options)` for an element of your own: the same markup as React's, with the glass added after mounting.
- **Solid.** `@skylence-ai/liquidglass-solid` has the same `<Glass>`, `<GlassButton>` and `<GlassCard>` and a `useGlass(element, options)` primitive, rendering the same DOM as the React package; see `packages/solid`.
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

[`examples/`](examples) holds a Next.js app and a Nuxt app that use the React and Vue packages, with a smoke test each (`npm run test:examples`); see [examples/README.md](examples/README.md) for running them.

`npm install` installs the git hooks (lefthook) through the `prepare` script. Before a commit, staged files are formatted and linted. Before a push, the full check and the tests run. Once installed, the hooks fail instead of being skipped when lefthook is missing.

## License

MIT. The webgl2 tier's fragment shader (`packages/core/src/glass-shader.ts`) is copied from Liquid Glass UI, and the values it is given (`look.ts`), the page-colour resolver, the corner rule, the tinted material (`tinted.ts`), the hover and press of interactive glass (`motion.ts`, `pose.ts`) and the pull of a held button (`pull.ts`) are ported from its engine and GlassLayer; the button's props, sizes and fallback look come from its GlassButton, and the card's from its GlassCard: MIT, Copyright (c) 2026 Bilal Abdullah Gürşen. Its bezel bend is from Glisse, MIT, Copyright (c) 2026 Kelvin Zhang; its light under a press and its pull follow Glass HQ's liquid-glass, MIT. See NOTICE.
