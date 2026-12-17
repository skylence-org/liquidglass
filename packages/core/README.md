# @skylence-ai/liquidglass

Liquid glass for the web. A CSS material first, refraction on top: an SVG filter where Chromium draws one, and WebGL2 in every engine over an image or canvas you pass in, drawn as [Liquid Glass UI](https://github.com/bilalgursen/liquid-glass) draws its button glass.

```sh
npm install @skylence-ai/liquidglass
```

```ts
import '@skylence-ai/liquidglass/glass.css'
import { createGlass } from '@skylence-ai/liquidglass'

const glass = createGlass(element, { backdrop: heroImage })
glass.tier // 'css' | 'svg' | 'webgl2'
glass.destroy()

// Swells under the mouse and lights up under a press, as Liquid Glass UI's buttons do.
createGlass(button, { backdrop: heroImage, interactive: true })

// A card, as Liquid Glass UI's GlassCard: a frosted face, the rim pulling the backdrop in.
createGlass(card, { backdrop: heroImage, kind: 'card' })

// Glass in the button's own background colour, needing no backdrop; held and dragged, it follows
// the pointer a little way, stretches along the pull and swings back.
createGlass(saveButton, { material: 'tinted', interactive: true, pull: true })
```

Clear webgl2 glass sets `data-glass-tone` (`light` or `dark`) from its own colour, for the text on it: `data-[glass-tone=dark]:text-white`. Tinted glass takes its colour from the element's CSS background (`bg-blue-500`), and your text colour stays yours.

A switch, as Liquid Glass UI's Switch: a frosted knob that swells into a clear lens while it is pressed, dragged or crossing the track. It needs no backdrop and draws where WebGL2 does, in the one context every glass of the page shares; until then, and where it cannot (no WebGL2, reduced transparency, more contrast, forced colours), `glass.css` draws a plain switch of the same size and colours from the same element.

```html
<label>
  <span data-glass-switch><input type="checkbox" name="wifi" /></span>
  Wi-Fi
</label>
```

```ts
const wifi = createSwitch(element, { size: 'md', color: '#34c759' })
wifi.tier // 'css' | 'webgl2'
```

The input is the switch (it gets `role="switch"` if it has no role): focus, Space, labels, forms and `change` events are the browser's, and setting `checked` from a script moves the knob. A press anywhere on the track focuses it and toggles it once let go; a drag carries the knob, and a flick sends it the way it went. Options: `size` (`sm` 22, `md` 28, `lg` 36 px high), `color` (the track while on: hex, rgb() or a named colour), `lensScale` (default 1.55), `refraction` (default 26), `knobBounce` (0 to 0.9, default 0.3), `tier`. Restyle the css tier with `--glass-switch-height`, `--glass-switch-track`, `--glass-switch-color` and `--glass-switch-knob`.

Page pictures, for effects that move the whole page under glass. Opt-in, in a module of its own (`@skylence-ai/liquidglass/page-picture`), so the core bundle has none of it:

```ts
import { createGlass, redrawBackdrop } from '@skylence-ai/liquidglass'
import { createPagePicture } from '@skylence-ai/liquidglass/page-picture'

const pictures = createPagePicture({ skip: (el) => el === pane })
const picture = await pictures.take() // { source: canvas or ImageData, scale, engine }
const glass = createGlass(pane, { backdrop: picture.source, kind: 'card' })
// A part of the page changed under the effect: draw it again there, then tell the glass.
await pictures.retake(button.getBoundingClientRect())
redrawBackdrop(picture.source)
glass.destroy()
pictures.dispose()
```

A picture is the viewport at the device's resolution (2 at most). Where the browser draws elements into a canvas (HTML-in-canvas, Chromium today) it is drawn from a clone of the page, one frame later; elsewhere Liquid Glass UI's dom-snapshot paints it (patched: see NOTICE), timed as it goes, so that a slow page finishes at scale 1 or over two frames, never by asking for the browser's name. dom-snapshot does not paint pseudo-elements other than a glass's shadow, inset shadows, rotation, conic gradients, iframes, cross-origin images without CORS or WebGL canvases. A backdrop that is an ImageData is taken as a picture of the viewport.

Known limits: the html-in-canvas clone is made outside the page, so a custom element is pictured as a plain element of the same display (its shadow content and the styles its tag name selects are left out) and a cloned radio joins no group. A take whose top half runs over 8 ms at scale 2 paints the whole page again at scale 1 in that same frame, and the next take measures afresh: nothing is remembered from one take to the next.

Page effects, opt-in, in a module of their own (`@skylence-ai/liquidglass/page-effects`; the core bundle has none of it): the page leans in towards a point and ripples, from Liquid Glass UI's glass-gather. It draws a picture of the page (page-picture's) with the glass's own renderer, so there is no second WebGL context.

```ts
import { canGather, gatherPage, leanPage } from '@skylence-ai/liquidglass/page-effects'

// Leans in for 360 ms, lets go, and one crest runs out of the point. Returns what ends it at once.
const stop = gatherPage({ x: event.clientX, y: event.clientY }, { keep: button })

// The lean alone, for as long as you say (a page waiting on something): you keep the time.
const lean = leanPage({ x, y }, { span: 420 }) // null: no WebGL2, a hidden page, a field too small
await lean?.ready // the picture is in (false if it ended first)
lean?.lean(1) // 0 to 1 (2: further in); lean.ripple(along, strength) runs a crest; lean.end()
```

Options: `span` (the length the field is measured by, 420 px), `keep` (an element left as it is), `soft`, `skip`, `above`, `haze`. Elements with `data-glass-skip` are always left out of the picture of the page (with everything inside them), as in Liquid Glass UI, and so is every lean's own field. `gatherPage` starts its clock once the picture is in. A scroll or a new size ends a lean (`still()` keeps it through a scroll); a second lean takes over from the first. Under reduced motion nothing moves: the ring of haze alone fades in and out. `canGather()` is false without WebGL2 or on a hidden page, and `gatherPage` and `leanPage` return null. Not in it: `warmLean`, and the sweep (`sweepPage`).

Any element with `data-glass` gets the material from the stylesheet alone, before any script runs. See the [repository](https://github.com/skylence-org/liquidglass) for the details. MIT; see NOTICE for the code ported from Liquid Glass UI and Glisse.
