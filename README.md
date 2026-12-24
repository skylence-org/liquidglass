# liquidglass

Liquid glass for web pages: buttons, cards, form controls, menus, dialogs and toasts made of glass that bends what lies behind it. There is a package for React, Vue, Svelte, Solid and Angular, and a core without a framework that does the work for all five.

The look is that of [Liquid Glass UI](https://github.com/bilalgursen/liquid-glass) by Bilal Abdullah Gürşen. Its shader and its numbers are ported here, and [NOTICE](NOTICE) says which file comes from where.

A browser without WebGL2 gets the same components with the same behaviour, in a frosted material from plain CSS. That material is also what a visitor sees before any script has run.

What npm has today, version 0.5.0, is the block of glass, the button, the card and the page pictures, and a switch in the core and in React. The other components and the page effects are on `main`, and come with the next version.

## Start

In React 19:

```sh
npm install @skylence-ai/liquidglass-react
```

```tsx
'use client'

import '@skylence-ai/liquidglass-react/glass.css'
import { GlassButton } from '@skylence-ai/liquidglass-react'

export function SaveButton() {
  return (
    <GlassButton
      material="tinted"
      style={{ backgroundColor: '#3291ff', color: 'white' }}
      onClick={() => {
        alert('Saved')
      }}
    >
      Save
    </GlassButton>
  )
}
```

Tinted glass is made of the button's own background colour, so it needs nothing behind it. Clear glass is the default, and it has to know what it bends: pass an image or a canvas, or a ref to one, as `backdrop`. The [React README](packages/react/README.md) has an example of that and of every other component. (`'use client'` is for Next.js, because of the `onClick`. Elsewhere it does nothing.)

The same button with the other packages. Each has its stylesheet at `<package>/glass.css`, to import once.

| For                                      | Install                                        | The button                                                                                          |
| ---------------------------------------- | ---------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| [Vue](packages/vue/README.md) 3.5        | `npm install @skylence-ai/liquidglass-vue`     | `<GlassButton material="tinted" style="background: #3291ff; color: white">Save</GlassButton>`       |
| [Svelte](packages/svelte/README.md) 5.29 | `npm install @skylence-ai/liquidglass-svelte`  | `<GlassButton material="tinted" style="background: #3291ff; color: white">Save</GlassButton>`       |
| [Solid](packages/solid/README.md) 1.9    | `npm install @skylence-ai/liquidglass-solid`   | `<GlassButton material="tinted" style="background: #3291ff; color: white">Save</GlassButton>`       |
| [Angular](packages/angular/README.md) 22 | `npm install @skylence-ai/liquidglass-angular` | `<button lgGlassButton material="tinted" style="background: #3291ff; color: white">Save</button>`   |
| [No framework](packages/core/README.md)  | `npm install @skylence-ai/liquidglass`         | `createGlass(button, { material: 'tinted', interactive: true })`, on a `<button data-glass-button>` |

## Components

The five framework packages have the same components under the same names. In Angular most of them go on an element of your own, as `lgGlassButton` does above.

- **Glass:** `Glass` (a block of it), `GlassButton` and `GlassCard`. For an element of your own there is `useGlass` in React, Vue and Solid, the `glass` attachment in Svelte and the `lgGlass` directive in Angular.
- **Controls:** `GlassSwitch`, `GlassSlider`, `GlassCheckbox`, `GlassInput` with `GlassInputError`, `GlassTabs`, `GlassCounter` and `GlassBadge`.
- **Put together from those:** `GlassAccordion`, `GlassToaster` with `toast()`, `GlassActionButton`, `GlassButtonGroup`, `GlassDialog` and `GlassSearch`. `GlassSwap` is for a label of your own that changes inside glass, as a button's does by itself.
- **What opens, turns and slides:** `GlassPopover`, `GlassMenu`, `GlassDropdownMenu`, `GlassSelect`, `GlassDateReel` and `GlassSlideToConfirm`.

The core has a function for each (`createSwitch`, `createDialog` and so on), except for the search field: there it has the glass, and the packages have the control. Two more modules of the core work on the whole page. `@skylence-ai/liquidglass/page-effects` turns the page behind a band or a wave, for a dark and light theme switch or a change of route, and leans it in towards a point. `@skylence-ai/liquidglass/page-picture` takes a picture of the page, for effects of your own.

[`examples/`](examples) holds six apps that use the packages: Next.js, Nuxt, SvelteKit, SolidStart, Angular and Astro. The source of the docs site, with every component and its props, is in [liquidglass-docs](https://github.com/skylence-org/liquidglass-docs).

## Design

- **CSS first.** `glass.css` gives any element with `data-glass` the frosted material. It sits in the `components` cascade layer with no specificity, so your own classes and Tailwind's utilities override it. Dark mode, reduced transparency, more contrast and forced colours are states of the material. Dark is the system's, or the page's by `class="dark"`, `data-theme="dark"` or, for a class of your own, `.scheme-dark { --glass-scheme: dark }`.
- **Refraction where it can be drawn.** With WebGL2 and a `backdrop`, or tinted, the glass is drawn by Liquid Glass UI's own shader, and the tests compare it with [pictures of the original](packages/core/e2e/reference). Without them, Chromium still bends the rim of a block or a button through an SVG filter. Safari and Firefox keep the frosted material.
- **One renderer.** Every glass on a page shares one WebGL context and one frame loop, and the loop stops once nothing moves.
- **Native elements first.** A switch is a checkbox, a dialog is a `<dialog>` and a select keeps its `<select>`, so focus, the keyboard, labels and forms are the browser's. Where HTML has no such element (tabs, menus, the search field), the keys and roles follow the WAI-ARIA patterns.
- **Motion you can turn off.** A block of glass keeps still unless you ask (`interactive`, `pull`), and a button moves unless you say no. Under reduced motion the glass does not swell and the page does not lean.
- **Thin packages.** The core has the material, the drawing and the behaviour. A framework's package renders the markup, on the server too, and adds the glass in the browser.

The [core README](packages/core/README.md) has the details: how tinted, interactive and card glass work, and what each control costs in memory.

## What it costs

Measured on 2026-12-23 on a desktop: an Apple M-series Mac, Chromium 160 with the GPU, 2 device pixels per CSS pixel, CPU in percent of one core. Nothing here was measured on a phone.

- **At rest, what a blank tab costs.** A page with six glasses and a switch, left alone for three minutes, runs no frame callback and draws nothing; its GPU process and its renderer use 0.0 %, as a blank tab does, and the GPU process gives memory back (127 MB to 91 MB; the blank tab went from 82 to 71).
- **Scrolling.** Three minutes of wheel scrolling over that page hold 60 frames a second. The GPU process uses 10 to 11 % and the renderer 4 to 5 % (a blank page that scrolls: 1.2 to 1.4 % and 2.3 to 2.7 %), and the GPU process holds 112 to 113 MB from the first minute to the last.
- **Glass that moves holds memory.** Each glass has a canvas of its own, and Chromium keeps four to five buffers of a canvas that is drawn on every frame. A glass of 200 × 200 CSS px (a canvas of 432 × 748 device px) holds 18 to 26 MB of GPU memory, as the GPU process counts it, while it is drawn on every frame.
- **A `label` badge never rests.** Its label flows for as long as the badge is on screen, and each frame of that is drawn: one badge costs about 14 % in the GPU process and 7 % in the renderer. It stops off screen, at `speed` 0 and under reduced motion; a `count` or a `dot` badge is still. With that badge off the page, the components page of the Next.js example costs 0.0 % and 0.2 % at rest.
- **Engines.** The glass is drawn on one shared WebGL canvas and copied to its own canvas with `drawImage`. For a picture of 580 × 580 px that copy takes 0.014 ms of script in Chromium and 0.005 ms in WebKit. Firefox 162 reads the picture back from the GPU for it ([bug 1163426](https://bugzilla.mozilla.org/show_bug.cgi?id=1163426)) and takes 7.6 to 7.9 ms. The renderer times its own copies, and where they are that slow it keeps the shared canvas as small as the glass, and draws moving glass at one device pixel per CSS pixel until it rests. Twelve glasses of 200 × 200 CSS px under a moving pointer then take 19 ms of script a frame there in place of 62, and the median frame comes after 16.7 ms in place of 58.
- **Phones, in-app WebViews, React Native.** No number above is from mobile Safari, Android Chrome or a WebView. Safari and WKWebView on iOS run WebKit, which was measured here in a desktop build only. Where there is no WebGL2 the glass stays the CSS material. React Native has no DOM, so the library runs there inside a WebView or not at all.

## Development

Requires Node `^22.18.0 || ^24.11.0 || >=26.0.0`.

```sh
npm install
npm run check   # format, lint and type check (Vite+: Oxfmt, Oxlint, tsrs)
npm run fix     # apply formatting and safe lint fixes
npm test        # unit tests (Vitest)
npm run build   # build every package
npm run test:browser  # builds, then the browser tests; first run: npx playwright install chromium firefox webkit
```

The example apps have a smoke test each (`npm run test:examples`, once they are built); [examples/README.md](examples/README.md) says how to run and build them. CI runs all of this, and types the Svelte components with `npm run check --workspace packages/svelte`.

`npm install` installs the git hooks (lefthook) through the `prepare` script. Before a commit, staged files are formatted and linted. Before a push, the full check and the unit tests run. Once installed, the hooks fail instead of being skipped when lefthook is missing.

## License

MIT. The shader is copied from Liquid Glass UI, and its values, its motion and the look of the components are ported from it: MIT, Copyright (c) 2026 Bilal Abdullah Gürşen. By its account, its bezel bend is from Glisse (MIT, Copyright (c) 2026 Kelvin Zhang), and its light under a press and its pull are from Glass HQ's liquid-glass (MIT). The wave of the page effects is Distortion Waves (MIT, Copyright (c) 2026 Jakub Antalik). See [NOTICE](NOTICE).
