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
// A search field, as Liquid Glass UI's GlassSearch: a pill that lets its layers out as droplets
// (children marked data-glass-drop) while the host has data-glass-apart.
createGlass(field, { backdrop: heroImage, kind: 'field', restHeight: 48, optics: SEARCH_OPTICS, tint: 0.74, blur: 3.5 })

// Glass in the button's own background colour, needing no backdrop; held and dragged, it follows
// the pointer a little way, stretches along the pull and swings back.
createGlass(saveButton, { material: 'tinted', interactive: true, pull: true })
```

Clear webgl2 glass sets `data-glass-tone` (`light` or `dark`) from its own colour, for the text on it: `data-[glass-tone=dark]:text-white`. Tinted glass takes its colour from the element's CSS background (`bg-blue-500`), and your text colour stays yours.

Glass with a `backdrop` follows a CSS transition or animation that moves it or something it stands in. It does not see a script's `element.animate()`, nor a backdrop that moves behind it: pass `live: true` for those, which draws it on every frame.

`backdrop` also takes a CSS selector, as Liquid Glass UI's does: `createGlass(chip, { backdrop: 'body' })`, `<GlassButton backdrop="body">`. The glass then refracts what the DOM holds behind it in the closest ancestor that matches (the body where none does), the glass beside it included. The page picture's dom-snapshot painter draws that over the glass and what its rim reaches, when the content changes: at most once a frame, and never while the page rests (`live`: every frame). Each such glass keeps one hidden canvas of that area at up to 2× (about 550 KB for a 130 × 32 px chip at 2×, computed, not measured). It is for `createGlass` and, in every framework's package, `Glass`, `GlassButton`, `GlassCard`, `GlassActionButton`, `GlassSearch` and the glass for an element of your own (`useGlass`, Svelte's `glass`); the other components take a picture only. What the painter cannot draw (below) and what changes without the DOM saying so (a video, a canvas of your own) need `live` or a canvas as the backdrop.

The material is `glass.css` alone: any element with `data-glass` gets it before a script runs. It sits in the `components` cascade layer with no specificity, so an unlayered class of yours and a Tailwind utility override it in any load order, and so does a cascade layer of your own that comes after `components`. Dark mode, reduced transparency, more contrast and forced colours are states of the material, and the opaque states follow the page's theme.

Dark is the system's (`prefers-color-scheme`) until the page says otherwise: with `class="dark"` or `data-theme="dark"` (`light` for the other way) on an element around the glass, or with `--glass-scheme: dark` or `light` there. That property is for a site that marks its theme in a way of its own:

```css
:root {
  --glass-scheme: light;
}
:root.scheme-dark {
  --glass-scheme: dark;
}
```

It wins over the system, and the class and `data-theme` win over it. The nearest element around the glass that sets it counts; set on the glass itself it does nothing, as glass.css reads it with a style query (`@container style(--glass-scheme: dark)`, which your own CSS can use too). In a browser without style queries glass.css ignores it. The switch, the slider and the checkbox take their theme from `data-theme`, `class="dark"` on `<html>` or `--glass-scheme`, and not from the system. Glass that has been drawn hears a change of class or style on `<html>` and `<body>`, so put the switch of theme there.

`createGlass` draws on top of it, on the highest tier the browser has. `svg` bends the rim through a displacement filter in `backdrop-filter`: only Chromium-family browsers draw that, and only button glass has it (`kind`'s default). `webgl2` draws the whole glass, in every engine, from a `backdrop` or tinted. Every glass on a page shares one WebGL context and one frame loop, which stops once nothing moves, and a backdrop is uploaded once and not on every frame. Until a tier is reached, and where the visitor asks for less transparency, more contrast or forced colours, the material stays (`css`).

Tinted glass (`material: 'tinted'`) is Liquid Glass UI's tinted material: the element's own CSS background colour (a class or a style colours it, hover colours too, cross-fading), with the same light, shadow, rim and press as clear glass, and a 1 px line where the element has a solid border. It refracts nothing, so it needs no image or canvas. Drawn, it hides the element's own fill, border colour and shadow (`data-glass-material="tinted"`). A background image, a dashed border or no colour at all stays on the tier below.

Interactive glass (`interactive: true`, webgl2 tier) answers the pointer on the springs and numbers of Liquid Glass UI's buttons. It swells under the mouse, its width and height wobbling out of phase; a press grows it more, lets light in where it lands and lightens it while it is held; and the rim light leans towards the mouse. Space and Enter light the glass in the focused element. The swell is the element's CSS `scale`, so its content grows with it: leave `scale` out of any `transition` on the element. Under reduced motion it neither swells nor flashes, and the light under a press comes and goes at once.

With `pull: true` too, a held pointer drags the glass after itself: it follows a little way through a rubber band, stretches along the pull and thins across it, stays pressed while held, and swings back when let go. It moves the element with CSS `translate` (added to the element's own, from a class) and stretches it with `scale`, so leave both out of any `transition`. A press that does not move clicks as ever, the keys move nothing, and under reduced motion nothing is pulled.

A button: `data-glass-button` on a `<button>` (or a link) gives it the layout of Liquid Glass UI's GlassButton, its four sizes (`data-glass-size`: `sm`, `md`, `lg`, `xl`) and its look until the glass draws, from `glass.css` alone.

A label that changes: when the text of a glass button or of a button group's item becomes something else, the new text comes in letter by letter, each letter out of a 10 px blur and the dark (400 ms, 10 ms apart), and an icon that becomes another rises in as one piece (380 ms), after Liquid Glass UI's GlassSwap. Write the label as you always do. Your text node is never taken apart: the letters play in a layer of their own that is hidden from assistive technology and gone once the last one stands, so a screen reader has the new text at once and whole. Text in a joined script such as Arabic comes in word by word. The width changes at once, and the quick tempo takes 250 ms. Nothing plays for the first label or under reduced motion, nor in Safari for a text that has other text beside it in the same element. For a label of your own inside other glass, `createSwap(element)` does the same for whatever changes in `element`, until its `destroy()`.

A card: `kind: 'card'` draws Liquid Glass UI's GlassCard, and `data-glass-card` gives the element its CSS look and shadow. The rim pulls the backdrop towards the centre, then comes a 3 px frost (`blur`), 1.5 times as saturated, under an 85% white tint (62% of a dark grey on a dark page, with a white line inside the rim). It stays still under the pointer and takes the light of a press alone. The frost is drawn once into one picture that every card shares; it only grows (a large card at 2 device pixels per CSS pixel leaves a few MB) and is freed when the last glass on the page goes.

Droplets: a field's direct children marked `data-glass-drop` (four at most, the one nearest the body's end first) are let out of the body as one chain when it has `data-glass-apart`. The body pulls back, the first droplet swells and pinches off where it belongs, the others spread out of it, and removing the attribute takes them back in one quick motion. The one renderer draws them. Each droplet's own element is told how far it is from its place and how full it is (`--glass-drop-x`, `--glass-drop-size`, `--glass-drop-out`), so what is in it can ride along.

The search field above is a 48 px pill that rests as one body, lets its layers out as droplets, and grows over its results on a spring when the element's `--glass-search-height` (unitless px) changes. It sends `glass-settle` when it has landed. The height is written on the glass's own frame, so the glass and the box agree on every frame. The rest of the control (the combobox, its layers and its results) is `GlassSearch` in each framework's package. Each field draws into one canvas of its own (the field and its room, 440 x 148 CSS px for a field 320 px wide: 0.26 MB at 1 device pixel per CSS pixel, 1.04 MB at 2).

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

The input is the switch (it gets `role="switch"` if it has no role): focus, Space, labels, forms and `change` events are the browser's, and setting `checked` from a script moves the knob. A press anywhere on the track focuses it and toggles it once let go; a drag carries the knob, and a flick sends it the way it went. Options: `size` (`sm` 22, `md` 28, `lg` 36 px high), `color` (the track while on: hex, rgb() or a named colour), `lensScale` (default 1.55), `refraction` (default 26), `knobBounce` (0 to 0.9, default 0.3), `pressSpeed` (default 16), `pressBounce` (default 0.4), `tier`. Restyle the css tier with `--glass-switch-height`, `--glass-switch-track`, `--glass-switch-color` and `--glass-switch-knob`.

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

A picture is the viewport at the device's resolution (2 at most). Where the browser draws elements into a canvas (HTML-in-canvas, Chromium today) it is drawn from a clone of the page, one frame later; elsewhere Liquid Glass UI's dom-snapshot paints it (patched: see NOTICE), timed as it goes, so that a slow page finishes at scale 1 or over two frames, never by asking for the browser's name. dom-snapshot does not paint pseudo-elements other than a glass's shadow, inset shadows, rotation, conic gradients, iframes, cross-origin images without CORS or WebGL canvases. A `clip-path` cuts what it paints when it is an `inset()`, `path()`, `polygon()`, `circle()` or `ellipse()` in the border box; any other is painted uncut. A backdrop that is an ImageData is taken as a picture of the viewport.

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

Options: `span` (the length the field is measured by, 420 px), `keep` (an element left as it is), `soft`, `skip`, `above`, `haze`. Elements with `data-glass-skip` are always left out of the picture of the page (with everything inside them), as in Liquid Glass UI, and so is every lean's own field. `gatherPage` starts its clock once the picture is in. A scroll or a new size ends a lean (`still()` keeps it through a scroll); a second lean takes over from the first. Under reduced motion nothing moves: the ring of haze alone fades in and out. `canGather()` is false without WebGL2 or on a hidden page, and `gatherPage` and `leanPage` return null. Not in it: `warmLean`.

A dark/light theme switch that sweeps the page into the other theme: a band crosses the screen inside a view transition, the new theme revealed behind it. That is what `sweepPage` is for first of all (Liquid Glass UI's `turnTheme`, after glimm's "Toggle the theme" demo, Distortion Waves by Jakub Antalik taken whole for the wave; see NOTICE).

```ts
import { turnTheme } from '@skylence-ai/liquidglass/page-effects'

toggle.addEventListener('click', () => {
  const to = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'
  // `set` runs once, inside the view transition, behind the band. Where nothing can play (no view
  // transitions, a hidden page) it runs at once, as before; under reduced motion it runs inside a cross-fade.
  turnTheme(to, toggle, (theme) => {
    document.documentElement.dataset.theme = theme
  })
})
```

`turnTheme(to, control, set)` leans the page in towards the control for 620 ms, sets the theme, and a band comes down the screen with the new theme behind it (`THEME_TURN` and `THEME_PALETTE` hold that demo's numbers: orange, red, purple and indigo on the way to dark, teal, cyan, blue and indigo on the way to light). It returns whether it played. In a framework it is the same call in a click handler; every example app has it in its header.

`sweepPage` itself turns a page for anything else that takes a moment, with a wave:

```ts
import { sweepFrom, sweepPage } from '@skylence-ai/liquidglass/page-effects'

// `work` is what the wave waits on, `change` turns the page (it runs inside the view transition).
const played = sweepPage({ ...sweepFrom(button, 'center'), work: dataIsIn, change: () => render(next) })
if (!played) render(next) // false: nothing plays and `change` was not called
```

A slide that starts the turn can pull the page in first. `pullPage` leans the page in as the thumb is dragged, up to `SWEEP.drag` (0.2) of the way by the end of the track, and back with the thumb when it is let go early; the `sweepPage` its `onConfirm` calls takes the page from there, leans it on while the work runs and strikes before the wave leaves:

```ts
import { pullPage, sweepFrom, sweepPage } from '@skylence-ai/liquidglass/page-effects'

createSlideToConfirm(slide, {
  onConfirm: () => {
    const work = pay()
    const change = () => render(next)
    if (!sweepPage({ ...sweepFrom(slide, 'center'), work, change })) return work.then(change)
    return work
  },
})
const stop = pullPage(slide, 'center') // returns what stops it
```

`pullPage` takes the slide's element in any framework (the bindings' components put `data-glass-value`, how far along it is in per cent, on it), or an element of your own with `role="slider"` and `aria-valuenow`. Pass it the side the sweep will come from. `sweepFrom(slide, 'center')` aims at the end of the track, where the thumb ended, and the ring comes out from under the thumb; from a side it stays in line with the middle, as for a button. Under reduced motion `pullPage` does nothing. `tune: { sink: 1 }` has what was pressed (the slide, or the box marked `data-sweep-keep`) shrink towards the point with the leaning page; `sink` is 0 by default, and has an effect where the page leans: under a band, or after a pull.

A control with no track leans the page in under its press: `pressPage(control, { from, tune })`, called as the press begins (`pointerdown`, or `keydown` for Enter and Space), leans to `SWEEP.drag` of the way in about a third of a second, holds there, and leans back by itself once the press is let go anywhere on the page. The `sweepPage` that the click calls takes the lean from where it is. `LANDING_TURN` holds the numbers of the turn on the original's landing page (a ring, `beat: 380`, `sink: 1`), for `tune`. An action button with `sweep` uses both.

A ring (`from: 'center'`) leaves colour on the edges of the screen, and how long it stays there follows from where the ring leaves: beside an edge, the glow waits until the ring has come to the far side, as it does on the original's landing. Any of `linger`, `rimFade`, `hairlineLinger` and `hairlineFade` in `tune.wave` replaces that with the wave's own times and yours over them.

The wave draws with a temporary WebGL2 context of its own, made as the sweep begins and lost as it ends (`WEBGL_lose_context`, canvas removed, at most one at a time): the glass's renderer is touched by the lean only. Where there is no WebGL2 a band plays in its place (and for `look: 'band'`, which `turnTheme` uses), with the lean while the work runs. Under reduced motion the page changes inside the browser's own cross-fade, opacity only. Without view transitions or on a hidden page `sweepPage` returns false. `endSweep()` ends the one on the screen; a hidden page ends it too. `canSweep()` says whether one can play now. Numbers: `SWEEP` (and `tune` per call). An app marks what the lean must not reach with `data-sweep-above` and what it keeps with `data-sweep-keep`.

`change` runs once whenever `sweepPage` returns true: inside the view transition, or, when the sweep is ended before it got there (`endSweep()`, a hidden page), once `work` has settled, outside a transition. A `work` that rejects leaves the page as it is, and so does one that never settles. An ended sweep's `change` waits for its `work` to settle; if a newer sweep starts before that `change` has run, the deferred `change` is dropped, even when its `work` had already settled (this happens when `endSweep()` and `sweepPage()` run in the same task). `work` is not bounded: one that never settles keeps the sweep (a band's leaned page and canvas too) on the screen, and every later `sweepPage` returning false, until `endSweep()` or a hidden page. Pass a `work` that gives up (a race with a timeout) where that can happen. `change` may swap the document itself, as Astro's `<ClientRouter />` does (the body, what the head holds, the attributes of `<html>`): the sweep puts its canvas and its styles on the page that came. A router that starts a view transition of its own inside `change` ends the sweep's, since a page runs one at a time: the wave then plays over the new page, with no old page ahead of it. The Vue helper drops such a late navigation too when the route has changed since it was called, but only when the router it is given carries `currentRoute` (vue-router's and Nuxt's do). A bare `{ push }` wrapper, such as one around Nuxt's `navigateTo`, still makes the stale navigation.

A second, optional use is a route change. `useSweepNavigate(navigate, pathname)` in `@skylence-ai/liquidglass-react` (a Next.js App Router transition takes its picture only once the new route has committed, so the callback waits for `pathname` to change) and `sweepNavigate(router, to, control, options)` in `@skylence-ai/liquidglass-vue` (vue-router and Nuxt: waits for `router.push`, Vue's render and an optional `committed` hook, such as Nuxt's `page:finish`; leave `experimental.viewTransition` off for those routes, since only one view transition can run). A sweep waits at most 200 ms for the new page to be in inside the transition (a page later than that is swept over, the wave running over it once it is there, and a page that has not changed after 4 s is left to itself: the wave runs over whatever is on the screen); the `ready` option is what the wave waits on before it starts (code loaded, data resolved).

A slider, as Liquid Glass UI's RangeSlider: a track filled up to a frosted thumb that swells into a clear lens while it is held, and leans and stretches as it moves. Like the switch it needs no backdrop and shares the page's one context; until it draws, and where it cannot, `glass.css` draws a plain slider (the track, its fill and a white thumb).

```html
<label for="volume">Volume</label>
<span data-glass-slider><input type="range" id="volume" name="volume" min="0" max="100" value="40" /></span>
```

```ts
const volume = createSlider(element, { size: 'md', color: '#34c759' })
volume.tier // 'css' | 'webgl2'
```

The input is the slider: focus, the arrow keys, Page Up and Down, Home and End, labels, forms, `min`, `max` and `step` (a negative `min` too), and `input` and `change` events are the browser's, and setting `value` from a script moves the thumb. The element is the strip the thumb sits in, as wide as you lay it out (`width: 100%` by default). A press on the thumb picks it up; a press beside it jumps there first, and a drag moves the value by as much as the pointer moves. Values from the pointer land on the input's own step grid, counted from `min`. Options: `size` (`sm` 8, `md` 12, `lg` 18, `xl` 26 px track), `color` (the fill), `restFrost` (1 a white pill at rest, 0 clear glass), `lensScale` (1 down to 0.57), `refraction` (default 37), `pressSpeed` (default 16), `pressBounce` (default 0.4), `tier`. Restyle the css tier with `--glass-slider-height`, `--glass-slider-track`, `--glass-slider-color` and `--glass-slider-thumb`. Memory (computed from the frame, not a GPU-process measurement): at rest a slider holds one canvas, the track's length plus 160 design units wide and 300 high, 167 KB at dpr 1 and 667 KB at dpr 2 for `md` on a 320 px track (`sm` 105/421 KB, `lg` 270/1082 KB, `xl` 428/1715 KB); held, about three times that (about 500 KB and 2 MB for `md` on 320 px). A wide slider grows the one surface all glass shares to its frame, as the switch does; that surface only grows, and lets go of its drawing buffer when every glass rests. No context of its own.

`createCounter(element, options)` makes the number written in `element` (its text, as a server put it there) roll its digits to each new one, each on a drum of 0 to 9: `counter.show(1500)` writes the number with `Intl.NumberFormat` and rolls there, and `counter.set(text, value)` shows a text of your own (the slider's input value). Options: `follow` (the drum turns the way the value went, up for a larger number and down for a smaller one; without it the drum always turns onward, so one down is nine numbers round), `locales` and `format` (as `Intl.NumberFormat` takes them; pass `locales` for the same text on a server and in the browser), `value` (the number the first text is). It is the drum of their GlassCounter and the value of the slider (`follow` on): not glass, so no canvas, no renderer, no GPU memory, and the same with WebGL2 off. Under reduced motion the new number is simply there. A screen reader gets the number as one text and not the drums, unless `element` is `aria-hidden` (or inside such an element) because the page says the number itself, as the slider does. `glass.css` lays the drums out (`data-glass-counter`); `counter.destroy()` puts the text back.

```html
<span id="visitors">1,204</span>
```

```ts
const visitors = createCounter(document.querySelector('#visitors'), { locales: 'en-US' })
visitors.show(1310)
```

A checkbox, as Liquid Glass UI's Checkbox: a clear glass cap over a recessed box that fills with the accent and draws its check in when checked, and swells under a press. Like the switch it needs no backdrop, draws in the shared context, and falls back to a plain box from `glass.css` (an edged recess, the colour and a white check while checked).

```html
<label>
  <span data-glass-checkbox><input type="checkbox" name="remember" /></span>
  Remember this device
</label>
```

```ts
const remember = createCheckbox(element, { size: 'md', shape: 'rounded' })
remember.tier // 'css' | 'webgl2'
```

The input is the checkbox and covers the box, so a click, Space, labels, forms, `disabled` (a disabled fieldset too) and `change` events are the browser's, and setting `checked` from a script fills or empties the box. Their Checkbox has no indeterminate state and neither does this one. Options: `size` (`sm` 18, `md` 22, `lg` 28 px), `shape` (`rounded` or `circle`), `color` (the box while checked), `swell` (default 1.18), `pressSpeed` (default 16), `pressBounce` (default 0.4), `tier`. Restyle the css tier with `--glass-checkbox-size`, `--glass-checkbox-well`, `--glass-checkbox-edge`, `--glass-checkbox-color` and `--glass-checkbox-mark`. Memory (computed from the frame, not a GPU-process measurement): at rest a checkbox holds one canvas, 180 design units wide and 260 high, 9 KB at dpr 1 and 36 KB at dpr 2 for `md` (it scales with the square of `sm` 18, `lg` 28 px); held, its box layer and the mipmapped texture made from it are there too, about 30 KB and 120 KB for `md`. The shared surface the glass is drawn on grows to this frame only if no glass is larger (it only grows, and lets go of its drawing buffer when every glass rests, as the switch's does). No context of its own.

A text field, as Liquid Glass UI's GlassInput: a native `<input>` in a pill of clear glass that frosts and bends what lies behind it, leans its light to the pointer, holds still under a press (it only lights where it lands), and shakes when its value fails a check.

```html
<div data-glass-input>
  <span data-glass-start>https://</span>
  <input name="site" placeholder="example.com" />
  <button type="button" data-glass-clear data-glass-drop aria-label="Clear"><svg>…</svg></button>
</div>
<div data-glass-error>Enter a web address.</div>
```

```ts
const field = createInput(element, { size: 'md', backdrop: photo })
field.tier // 'css' | 'webgl2'
field.clear() // as the clear button does
createInputError(document.querySelector('[data-glass-error]'), { match: 'valueMissing' })
```

The input is the field: typing, focus, `name`, `type`, `required`, `disabled` (a disabled fieldset too), `readonly`, autofill, forms and `input` events are the browser's, and a value set from a script shows or hides the clear button. `[data-glass-start]` and `[data-glass-end]` are laid out beside the text (an icon, `https://`); pressing them focuses the field. The clear button is out only while there is text and the field takes input; the page gives it its label (`aria-label`). It carries `data-glass-drop`, as Liquid Glass UI makes a droplet of it; that droplet is not ported, so here it is a plain button. The field is 18rem wide unless a class or style of yours says otherwise, and `sm` 32, `md` 40 or `lg` 48 px high. Options: `size`, `backdrop`, `live`, `tier`, `tint` (default 0.74), `blur` (3.5), `optics` (a `GlassOptics`, merged over theirs: the field glass Search is drawn with) and `shake` (default true: a failed submit, or `aria-invalid` coming on, shakes the field, or the nearest `[data-glass-shake]` around it with its label and message; not under reduced motion). Without WebGL2, or a `backdrop`, it is the css tier: a 1px edge, a frosted white (dark: grey) face, a small shadow, and a focus ring (`#3291ff`, 2px; theirs has none) on the field while the text has the focus. `createInputError(anchor, { match, hideAfter, onShownChange })` is their GlassInputError: the message in `anchor` stays in the page for screen readers (the input is described by it) while the value is wrong, and a pill rises in under the field on their spring, goes up and out of a blur after `hideAfter` (default 2000 ms), and comes in anew on every failed submit; it takes no room, so `onShownChange` is how what lies below it makes room. Memory (computed from the frame, not a GPU-process measurement, and not counting the textures the frost pass and the backdrop upload keep): one canvas per field, 288 px wide, `md` 390 × 125 px, 190 KB at dpr 1 and 762 KB at dpr 2 (`sm` 374 × 104: 152 and 608 KB; `lg` 408 × 148: 236 and 944 KB); the surface all glass shares grows to the largest of these frames only if no glass is larger. No context of its own.

Tabs, as Liquid Glass UI's GlassTabs: a track of tabs whose selected one is a pill that slides to the chosen tab as a lens of clear glass, bending and magnifying the labels it passes, and settles back into the flat pill. The behaviour is the WAI-ARIA tabs pattern's, which theirs (a radio group) is not. The lens needs no backdrop and no snapshot of the page: the tabs paint their own track and labels into a canvas, which the glass reads. It draws in the shared context, and until it does, and where it cannot (no WebGL2, reduced transparency, more contrast, forced colours, reduced motion), `glass.css` draws the track and the pill, from the same elements: the pill slides flat to the chosen tab on the lens's spring, as a Web Animation, and is there at once under reduced motion or when a key chose the tab.

```html
<div id="range" data-glass-tabs aria-label="Range">
  <button type="button" role="tab" data-value="day" aria-controls="day-panel">Day</button>
  <button type="button" role="tab" data-value="week" aria-controls="week-panel">Week</button>
  <button type="button" role="tab" data-value="month" aria-controls="month-panel">Month</button>
</div>
<div id="day-panel">…</div>
<div id="week-panel">…</div>
<div id="month-panel">…</div>
```

```ts
const tabs = createTabs(document.querySelector('#range'), {
  value: 'week',
  onValueChange: (value) => console.log(value),
})
tabs.value // 'week'
tabs.select('day') // does not call onValueChange
tabs.tier // 'css' | 'webgl2'
```

The element gets `data-glass-tabs` (glass.css's mark, unless it has it) and `role="tablist"`, and the tabs `aria-selected`, ids and a roving `tabindex` (one tab stop); a tab's `aria-controls` names its panel, which gets `role="tabpanel"`, `aria-labelledby`, `tabindex="0"` and `hidden` unless selected. Without an `orientation` the tabs take the list's `aria-orientation` or `data-orientation`, else how they lie: a list your styles lay out as a column is vertical, and turns when they do. Arrow keys (up and down when `orientation` is `vertical`, reversed in right-to-left text), Home and End move focus and wrap, skipping disabled tabs; with `activation: 'manual'` Enter or Space selects the focused tab instead of focus alone. Controlled: pass `controlled: true` and move the selection yourself with `select` (a tab chosen only calls `onValueChange`). A `name` adds a hidden input that holds the value for a form. Options: `value`, `controlled`, `onValueChange`, `orientation`, `activation`, `name`, `size` (`sm` 28, `md` 32, `lg` 40 px tabs), `tier`. Restyle the css tier with `--glass-tabs-track`, `--glass-tabs-highlight`, `--glass-tabs-ink`, `--glass-tabs-dim`, `--glass-tabs-ring`, `--glass-tabs-height`, `--glass-tabs-pad`, `--glass-tabs-font`, `--glass-tabs-gap` and `--glass-tabs-corner`; the lens takes its colour from the selected tab's background. A press opens the lens where it lands; a press held on another tab (or dragged) has glass appear under it, a drag moves it, and letting go chooses the tab it is over. A tab that cannot be chosen opens no lens. Differences from theirs: tablist, tab and tabpanel in place of their radiogroup (their lens accepts both); the surroundings the rim mirrors are the colour the tabs sit on, in place of a picture of the page (so the pill is not seen reflecting a page behind it); a disabled tab takes no press. Memory (computed from the frame, not a GPU-process measurement): none at rest, as every canvas of the tabs is emptied to no size and its textures are freed when the lens goes in; while it is out, for `md` tabs with `Day`, `Week` and `Month` (a picture 228 × 99 CSS px, the list plus 16 px each side and the room the lens swells into): the lens's canvas, which is as large as the lens and goes along with it (49 KB at dpr 1, 169 KB at dpr 2), the painted track and labels and the same labels again in the selected colour (two canvases of 90 KB at dpr 1, 361 KB at dpr 2), the two painted pictures again as mipmapped textures (about 120 KB each at dpr 1, 480 KB at dpr 2) and the picture of the surroundings at a fifth of a pixel per CSS px (about 20 KB at most), so about 0.5 MB at dpr 1 and 2.1 MB at dpr 2. The shared surface grows to this frame only if no glass is larger. No context of its own.

An action button, as Liquid Glass UI's GlassActionButton: a button that runs one action and shows where it is. Pressed, it goes pending (the label changes letter by letter, a spinner takes the icon's place, `aria-busy` and `aria-disabled` are set and a second press does nothing, not even a form submit); when the action resolves it shows a drawn check, and the glass answers with a pulse: light at its centre, a swell, and the content stretching with the glass (`--glass-bend` on the element). It takes the button glass as it is (`createGlass`, interactive), so it needs a backdrop for the full glass and falls back to the button's look from `glass.css` without WebGL2; there the pulse is a CSS swell (the Web Animations API, none under reduced motion).

```html
<button type="submit" data-glass-action-button>Save</button>
```

```ts
const save = createActionButton(element, {
  size: 'md',
  pendingLabel: 'Saving',
  successLabel: 'Saved',
  onAction: () => fetch('/save', { method: 'POST' }),
  onActionError: (error) => report(error),
})
save.state // 'idle' | 'pending' | 'success'
save.reset() // back to idle; the result of an action still running no longer reaches the button
```

The element stays a native button: Enter, Space, `disabled`, `type`, `form` and `name` are the browser's, and the form submits as it would (once; a press while pending is cancelled). `data-state` (`idle`, `pending`, `success`) carries the state for your own CSS, and a visually hidden `role="status"` line says the pending, success and error labels aloud. A rejected or throwing `onAction` returns the button to idle, shows `errorLabel` and calls `onActionError`. `resetAfter` (ms) takes a success back to idle. Options: `size` (`sm` 32, `md` 40, `lg` 48 px high), `label`, `pendingLabel`, `successLabel`, `errorLabel`, `resetAfter`, `refraction`, `bevel`, `tint`, `material`, `backdrop`, `pull`, `tier`; `set()` changes the callbacks and labels afterwards. Restyle with `--glass-merged` (the padding after the label, which the icon slot takes), `--glass-apart`, `--glass-drop`, `--glass-letter-time` and `--glass-swap-time`. A `style` you pass (a `min-width`, say) leaves the padding alone.
Memory: nothing new. The button's glass is the only canvas, and the pulse lights, swells and bends that glass with the springs it already has (no allocation, no second context). `glass.pulse(hold?)` is the same pulse for any interactive glass; it returns false on the CSS tier and on a surface-drawn glass.
`sweep` turns the page on a success, as theirs does: `sweep: true` is the turn alone, `{ change, from, colors, tune }` are `sweepPage`'s own options (see Page effects). The turn is that of the original's landing page (`LANDING_TURN`): the page leans in from the press on (pointer, Enter or Space) and while the action runs, then a ring opens out of the button and the success lands behind it, inside `change`. A press let go beside the button lets the page lean back. The page is given its time to lean in, so it turns about two seconds after the click at the soonest. `tune` goes over those numbers, and `tune: { drag: 0, beat: 0 }` leaves the lean out: the wave then leaves as soon as the action is done and its pending label has come in (about a third of a second). Under reduced motion the page cross-fades instead, with the success and `change` inside the fade. Where nothing can play (no view transitions, no WebGL, a hidden page, a sweep already on the screen, or a press before the page effects have loaded), `change` is still called and the success lands as the action settles. A rejected action lets the page lean back and tells the button. Clear glass is crossed by the ring (`under: null`); a tinted button is kept clear of it. The page effects load on demand (`action-sweep.ts`), so a build that never sweeps carries none.

The droplet splits off the button at rest (`data-glass-droplet="apart"`) and melts into it while it runs and once it is done (`"merged"`), as in Liquid Glass UI: one round droplet of the button's own glass (`createGlass` `droplet: true`, which `createActionButton` sets), drawn by the same pass on the one renderer, so it adds no pass and no canvas. It reads `data-glass-droplet` and the `[data-glass-drop]` slot; the body pulls back for it (`uBodyX`) and the droplet is `uDrop`. Where nothing draws it (the css tier) the CSS divider in `glass.css` stands in for it. Labels are strings here (theirs take any node).

An accordion, as Liquid Glass UI's GlassAccordion: `createAccordion(root, options)` makes glass pills that each grow into a card (`variant: 'pills'`, the default), or a block of glass tiles that part to let one open (`variant: 'tiles'`). The behaviour is the WAI-ARIA accordion's on native elements: a `<button>` in a heading opens the region it controls (so Enter, Space and `disabled` are the browser's), the arrow keys, Home and End move between the buttons, Escape hands a pill's card back, and `aria-expanded`, `aria-controls` and `aria-labelledby` are written. Each item gets card glass (`createGlass`, `kind: 'card'`, the accordion's own tint, frost and optics): over a `backdrop` it draws on the webgl2 tier in the shared context, and without one, or without WebGL2, `glass.css` is the whole look (the css tier, a tint and a frost, in light and dark). The size of a pill or a tile while it moves is written on the engine's frame, so the glass draws at the size its item has on that frame; at rest the item gives its size back to CSS. Under reduced motion nothing moves.

```html
<div id="faq">
  <div data-glass-accordion-list>
    <div data-glass-accordion-item data-value="hours">
      <h3 data-glass-accordion-heading>
        <button type="button" data-glass-accordion-trigger>When does the fast begin?</button>
      </h3>
      <div data-glass-accordion-panel><div data-glass-accordion-content>From dawn until sunset.</div></div>
    </div>
  </div>
</div>
```

```ts
const faq = createAccordion(document.getElementById('faq'), {
  variant: 'tiles',
  multiple: true,
  onValueChange: (open) => {},
})
faq.value // the open items: [] here, ['hours'] once it is opened
faq.setValue([]) // as a controlled accordion is answered
faq.step(1) // the item below the open one, without closing the card
```

Pills add a `<div data-glass-accordion-clip>` inside each item around the heading and the panel (it cuts what the pill shows to its shape); the panel's first child holds the content. Options: `variant`, `multiple`, `collapsible` (default true: `false` keeps one open), `value` (controlled: the accordion only asks, through `onValueChange`, and you answer with `setValue`) or `defaultValue`, `tempo` (`'quick'`: a pill grows in 300 ms and shrinks in 250, Emil Kowalski's budget; default the page's, `setGlassTempo`), `bounce` (tiles, default true), `tint` (0.6), `blur` (10.25 px), `optics`, `backdrop`, `live`, `tier`. An item without `data-value` is named by its place, so the steps still reach it (theirs dropped it: review 21). Pills grow over 450 ms on cubic-bezier(0.645, 0.045, 0.355, 1); tiles part on a spring of stiffness 300 and damping 20 (11% past its size at about 240 ms, settled by 650 ms), whose numbers are the ones their source records from Skiper UI's Bouncy accordion. Memory (page bookkeeping, not a GPU-process measurement): no context, program or texture of its own; on the webgl2 tier each item is one card glass with a canvas of its size plus a margin, which for three closed tiles of 500 × 40 CSS px is 124 KB each at dpr 1 and 495 KB each at dpr 2 (the card's pictures are given back at rest, as the card's are).
A badge, as Liquid Glass UI's GlassBadge: a pill of glass over its own colour with a label that flows through it, a count, or a dot. It is the button's lens (the same shader and pass), so it needs no backdrop of its own and nothing of the page behind it: the glass bends a small picture the badge paints itself, its colour with the text on it. It falls back to a plain pill from `glass.css` with the label flowing as a CSS marquee (still and centred under reduced motion).

```html
<span data-glass-badge style="--glass-badge-color: #ef4444"></span>
```

```ts
const unread = createBadge(element, { count: 120, announce: true, ariaLabel: '120 unread messages' })
unread.update({ count: 3 })
unread.tier // 'css' | 'webgl2'
```

Options: `variant` (`label`, `count` or `dot`; a `count` makes it a count, else a `label` makes it a label, else it is a dot), `label`, `count`, `max` (default 99: over it "99+"), `hideZero` (a count of 0 hides the badge with the `hidden` attribute and takes its glass off), `speed` (loops per second, 0.4), `tint` (how much of the colour covers the picture, 0.82), `dotColor`, `ariaLabel`, `announce` (a live region), `tier`. The colour is `--glass-badge-color` (default #3291ff) and the text's is `color`; the glass paints the badge, so a `background` of yours is not read. The text is always in the page, as text for assistive technology; a dot with no name is hidden from it. A label flows only while the glass draws it, the badge is on screen and motion is not reduced, and flows faster while the pointer is over its parent. The pointer leans its rim light, as theirs does. Memory (computed from the frame, not a GPU-process measurement): a `64 × 22` badge holds its picture, a 76 × 56 px canvas (17 KB at dpr 1, 68 KB at dpr 2), and, while it draws, the glass's canvas of the same size and the mipmapped texture made from the picture (about 23 KB and 91 KB): about 57 KB at dpr 1 and 227 KB at dpr 2 in all while it flows, and the picture alone once the glass rests. The shared surface the glass is drawn on grows to this frame only if no glass is larger. No context of its own: a page of badges makes one.

A stack of toasts, after Liquid Glass UI's GlassToast: notices that arrive over the page, each a card of glass (their tint, frost and line) that frosts whatever lies behind it. `createToaster` puts the stack in the top layer at a corner or an edge of the screen and returns what drives it.

```ts
const toaster = createToaster({ side: 'top', align: 'end' })
toaster.show('Event created')
toaster.show({ title: 'Message archived', type: 'success', action: { label: 'Undo', onAction: restore } })
toaster.promise(save(), { loading: 'Saving…', success: 'Saved', error: 'Could not save' })
toaster.dismiss() // every toast
toaster.destroy()
```

Behaviour: toasts beyond `maxVisible` (3) wait for room; each goes after `duration` (5000 ms, `0` or `loading`: it stays), and the timers wait while the pointer or the keyboard's focus is on the stack. Several toasts are a pile, the newest in front and the others 10 px past it and 5% smaller; pressing the pile, or tabbing into it, opens it into a list under a header with a `Show less` and a `Clear` button (`expanded` and `onExpandedChange` make that yours). `Clear` is a cross until the pointer or the keyboard's focus is on it: then it opens into its word and `Show less` folds into an arrow, as in Liquid Glass UI's list. Both keep their names for a screen reader, and where there is no hover both show their word. A toast is swiped away towards the edge it stands on or the side it is aligned to. Each toast is a live region: `role="alert"` for `error` and `warning`, `role="status"` for the rest. F6 moves the focus into the stack, Escape folds the list or dismisses the toast the focus is in. `labels` (`close`, `less`, `clear`, `region`) put every word the stack says in the page's language. `configure(settings)` changes a stack that is up; glass options (`tint`, `blur`, `optics`, `backdrop`, `tier`) reach the toasts that arrive after.

The toast's glass is the css tier, backdrop-filter over whatever is behind it, and it draws as webgl2 only when you pass a `backdrop`. `gather` (default `true`; `false` leaves the page still): as a toast arrives the page leans in towards where it will stand and ripples as it lets go (`gatherPage` of `@skylence-ai/liquidglass/page-effects`, as in Liquid Glass UI's GlassToast). The toast comes up once the page is half way in (228 ms), and the lean begins 48 ms after the toast is shown, for the newest toast and only if it is still there, so toasts that are shown and taken away at once make the page lean for nobody; a toast that goes ends its lean, and a pile leans once for each arrival. The page effects are a module of their own that `createToaster` loads when it is made, so the core bundle holds none of it; a toast shown before the module is in, without WebGL2, on a hidden page or under reduced motion comes up at once and the page stays still. GPU memory: while a lean runs it holds one texture of the picture of the page around the toast and one overlay canvas of the same size (the field, at most 966 × 966 CSS px at the default span of 420, times the device scale up to 2, so about 4 MB each at scale 1 and 15 MB at scale 2: from reading the code, not measured in bytes), both given back when the lean ends or its toast goes (measured: no texture is left, `packages/core/e2e/page-effects.spec.ts`). Draw cost: a toast without a backdrop has no canvas and no GPU memory; with one, each toast owns a canvas the size of the toast plus its shadow room, as every card does. Styles are `data-glass-toaster` and `data-glass-toast` in `glass.css`.

A slide to confirm, as Liquid Glass UI's GlassSlideToConfirm: a track with a thumb that is dragged to the end to run one deliberate action, and springs back when let go early. It is built into the element you give it (its text is the instruction), and `glass.css` draws it (the css tier: a white thumb, the track and the fill the thumb pulls behind it, in the springs and shapes of theirs). The thumb is glass where WebGL2 draws: their lens (the shader of the switch and the slider) over a picture of the track, its label and its fill; with `tier: 'css'`, with WebGL2 off, under reduced motion and until the painter of that picture has loaded it is `glass.css`'s white disc. `slide.tier` says which.

```html
<div id="send" style="width: 320px">Slide to send $240</div>
```

```ts
const send = createSlideToConfirm(element, {
  onConfirm: () => pay(), // a promise keeps the track pending until it settles
  onConfirmError: (error) => report(error),
  pendingLabel: 'Sending',
  successLabel: 'Sent',
  errorLabel: 'Try again',
})
send.state // 'idle' | 'pending' | 'success'
```

Behaviour is a native slider's: the markup holds an unseen `<input type="range">` that takes focus, the arrow keys (tenths of the way; Page Up and Down quarters), Home and End (the end confirms) and the accessibility tree; an assistive technology that adjusts it moves the thumb the same way. Holding Space or Enter glides the thumb to the end in 0.9 s and letting go early springs it back; with reduced motion the thumb steps along instead of gliding, so one tap never confirms (theirs does). The pointer picks the thumb up only (a press elsewhere on the track does nothing), a finger may pass the start (the thumb leans into the wall), the end confirms as it is reached with the finger still down, and letting go confirms past `threshold` (0.9 of the way) or, past half way, at 0.6 px per ms or faster (a flick). A cancelled touch springs back. `onConfirm` runs once; its failure sends the thumb home, shows `errorLabel` until the next slide and calls `onConfirmError`. `resetAfter` (ms) opens a success again. Options: `size` (`sm` 40, `md` 48, `lg` 56, `xl` 96 px), `color` and `ink` (the fill and the text on it), `fill: false` (a bare track), `mirror` (default false), `icon` (a node for the thumb's chevron; it fades to the check instead of bending into it), `shimmer`, `hint`, `disabled`, `tier`; `set()` changes them (and `text`), all but `icon` and `tier`, which are read as the slide is made; `reset()` opens a success. Restyle with `--glass-slide-color`, `--glass-slide-ink` and the sizes in `glass.css`. Where the glass draws, the thumb rests as clear glass with a dark icon (a white one on a dark page: `data-glass-tone` on the element says which), opens deeper while it is held, and turns white once it has confirmed. `data-glass-value` on the element is how far along it is, in per cent (`pullPage` of the page effects reads it). With `mirror` (theirs, off by default) the thumb's rim mirrors the page around the track: a colourful neighbour lights the rim that faces it, and the icon glows while the glass is clear. The painter that paints the track paints that picture too, as the thumb is first drawn and again when a hold begins: the thumb's canvas and 24 to 96 px past it (by size; at least 84 px for the thumb at rest on a light page, whose own light looks that far). The css tier has no rim, so there `mirror` changes nothing. The success light is theirs (a flash of the lens that settles to a steady glow) written for this thumb alone (`slide-flash.ts`). The label's shimmer is a CSS effect on the label and is not in the picture the lens refracts (the comparisons are made with `shimmer: false`).

The thumb's glass is their numbers, not a look-alike: against their component in Chromium, a page of ours differs from theirs in at most 1 of 255 in each channel at rest, hovered, focused, pressed, dragged, let go and on success, light and dark, at 1 and 2 device px per CSS px (a drag, 3 px at the track's rounded end that differ by 2 or 3), and the uniforms the shader is given match on every frame of a drag, a release and a held key (`packages/core/e2e/slide-glass.spec.ts`, the fixtures in `e2e/reference`). Its picture of the track is made by the page picture's painter, which is a chunk of its own (`dom-snapshot-*.mjs` beside the module, about 15 KB gzipped), loaded when the first slide asks and not by a page without one; serve it beside the module. Memory (computed from the frame, not a GPU-process measurement): the thumb draws into one canvas of the track's length plus 116 px wide and 118 high for `md` on a 320 px track (436 × 118 px, 201 KB at dpr 1, 803 KB at dpr 2), and keeps a picture canvas of the same size beside it; with them the texture the glass reads in the shared context: about 0.6 MB at dpr 1 and 2.4 MB at dpr 2 at rest. While the slide is held, pending or done the canvas grows by 72 px on every side for the lens's shadow and the success light (580 × 262 px, 594 KB each, about 1.8 MB at dpr 1 and 7.1 MB at dpr 2 for the three), and goes back to its size when it rests. The one surface all glass shares grows to the largest frame and only grows, as the slider's does, and lets go of its drawing buffer when every glass rests. A mixed page counts the same glass work as before: a slide adds at most one pass a frame while it moves, and none at rest (`work.spec.ts`). With `mirror` one more canvas holds the page around the track at half a pixel per CSS px, painted as the thumb is first drawn and as a hold begins: 242 × 83 px for `md` on a 320 px track (80 KB, and about 107 KB more for its texture), 302 × 143 px at rest on a light page (173 KB, and 230 KB), the same at any dpr, kept until the slide is destroyed. No context of its own.

A dialog, as Liquid Glass UI's GlassDialog: a pane of card glass frosted further (tint 0.6, blur 10.25, 38 px corners) that rises over a dim in the middle of the page, laid out as the Alerts page of Apple's Human Interface Guidelines. It is a native `<dialog>`, so the top layer, the inert page, `::backdrop`, focus return and the `close` event are the browser's; the core adds the held scroll, Escape and Command-Period as requests, and the press on the dim. It needs no new pass: the pane is the card pass with the dialog's values, drawn on the shared renderer (no second context), and only while the dialog is open. A closed dialog holds no canvas and does no work.

```html
<dialog id="rename">
  <h2 data-glass-dialog-title>Rename Board</h2>
  <p data-glass-dialog-description>Everyone on the team will see the new name.</p>
  <div data-glass-dialog-footer>
    <button data-glass-dialog-close value="cancel">Cancel</button>
    <button data-glass-dialog-close data-variant="solid" value="save">Save</button>
  </div>
</dialog>
```

```ts
const rename = createDialog(element, { backdrop: pictureOfThePage, onDismiss: ({ reason, returnValue }) => {} })
rename.show() // showModal(); rename.close('save') closes it with a return value
rename.tier // 'css' | 'webgl2'
```

Without a `backdrop` (over arbitrary page content) the pane is the css material from `glass.css`, the same frosted white or black at 60%; the webgl2 pass draws only from a backdrop you hand it, as a card does (a declared difference from theirs, which has the page behind it). With WebGL2 off it is the css material either way. Everything else is the same on both tiers. On the way in focus goes to an `autofocus` element, else to what Tab reaches first (a text field with its text selected), else to the pane, as theirs does. Options: `alert` (role `alertdialog`, 20rem wide, focus on the first `[data-glass-dialog-close]`, a press on the dim does not close it), `modal` (`true`, `false` for beside the page with no dim, `'trap-focus'` for a live page with Tab held inside), `inline` (inside the positioned box around it, with a dim of its own that takes the pointer while open, so a press on the frame outside the pane is a press outside, for an app preview), `dim` (a number from 0 to 1, default 0.3), `tint`, `blur`, `optics`, `closeOnEscape`, `closeOnOutsidePress`, `ignore`, `portal`, `onDismiss`, `backdrop`, `live`, `tier`. The width is a `:where()` default, so a width of yours (a class, `--glass-dialog-width`) wins. The pane is not a scroll box; long content scrolls in an element of its own.

Parts are found by attribute: `data-glass-dialog-title` and `-description` name and describe the dialog (`aria-labelledby` and `aria-describedby` are set from them), `-icon` sits over the title, `-footer` holds the answers (one or two side by side, three stacked with the main one on top, or `data-stack="true"` to stack two), and `-close` closes the dialog and reports its `value` (`data-variant` `solid` or `destructive`; add `data-glass-dialog-hold` and close it yourself, from a form or a request). Inside a `<form method="dialog">` a submit button closes it the browser's way and `onDismiss` hears reason `form`. `onDismiss(dismissal)` is a request: return `false` and it stays open, which is how a controlled component holds it. `show()` and `close()` never call it. Memory (computed from the pane, not a GPU-process measurement): while open, one canvas the size of the pane, 4 bytes a pixel and the dpr squared, about 285 KB at dpr 1 and 1.1 MB at dpr 2 for the 448 × 159 pane of the pictures; it is made when the dialog opens and removed when its exit ends. The backdrop picture is yours and is the same one the page's other glass uses.

The overlay behind it is a module of its own, `createOverlay(element, options)`, for the popups built on the same ground (a popover, a menu, a sheet). It takes the element (a `<dialog>`, a `popover` element or any element) and returns `{ open, show(), hide(returnValue?), dismiss(reason, returnValue?), destroy() }`. A `<dialog>` opens with `showModal()` (`modal: true`, the default), `show()` (`false`, and `'trap-focus'`, which also holds Tab inside and leaves the page live); an element with `popover="manual"` with `showPopover()`; anything else is shown by its `hidden` attribute. It holds the scroll still while a modal is open (a count per document, the scrollbar's width kept so the page does not shift), sends focus back to what opened it when focus is in it or nowhere (a visitor who went on to another control of the page keeps their place, as the browser has it for a popover), moves the element to `portal` while open and puts it back, and asks to close on Escape or Command-Period and on a press outside (`ignore` names elements that are not outside, such as the trigger). Only the topmost overlay answers either. The answers are `onDismiss({ reason, returnValue })` with `reason` one of `escape`, `outside`, `close`, `form` (a `method="dialog"` form submitted it) and `browser` (the browser closed it some other way: `dialog.close()` from a script, a `popover="auto"` light dismiss); the type has `hidden` too, which only the Vue and Angular packages give, when the page a popup is on is put away and kept. Returning `false` keeps it open, and `onHidden` runs after it has closed whoever closed it. `destroy()` lets go of every listener and the held scroll; `opener` names where focus goes when that happens while it is open and nothing had focus before it (Safari on macOS gives a pressed button none).

A popup family, as Liquid Glass UI's GlassPopover, GlassMenu, GlassDropdownMenu and GlassSelect: a popover, a menu, a dropdown menu and a select whose list is glass. Each is a `popover="manual"` element in the top layer, placed against its button by `position.ts` (`side`, `align`, `sideOffset`, `alignOffset`, flipped when there is no room on the side asked for, slid along the edge, `--glass-available-height` and `--glass-origin` written for your own CSS; all of it comes off as the popup goes), its button's glass held still while it is open, as theirs is, and drawn as the dialog's pane is: the card glass with tint 0.6, blur 10.25 and 24 px corners (the popover's are 26), a spring in and a quick way out. It is built on `createOverlay`, so Escape, Command-Period and a press outside reach only the top one, focus goes back to the button, and a close the browser makes (`popover="auto"` light dismiss, `dialog.close()`) is heard as `browser` (a form that submits it as `form`).

```html
<button id="remind">Remind me</button>
<div id="pop">
  <h2 data-glass-popover-title>Remind me</h2>
  <p data-glass-popover-description>Pick a time.</p>
  <button data-glass-popover-close>In an hour</button>
  <button data-glass-popover-close data-variant="solid">Tomorrow morning</button>
</div>
```

```ts
const pop = createPopover(popElement, {
  trigger: remind,
  side: 'bottom',
  align: 'center',
  onDismiss: ({ reason }) => {},
})
pop.show() // pop.close(), pop.tier, pop.destroy()
```

`createPopover` takes `trigger`, `side`, `align`, `sideOffset` (8), `alignOffset`, `over` (`'edge'` or `'center'`: lies over the button instead of beside it), `tint`, `blur`, `optics`, `backdrop`, `live`, `tier`, `tempo`, `closeOnEscape`, `closeOnOutsidePress` (`false` also keeps it open when focus moves to another control and when Tab leaves it: Escape, Command-Period and its close parts still close it), `onDismiss` (return `false` to keep it open: controlled use), `onHidden` and `onToggle` (the button's press asks; return `false` to leave the answer to you). Shift+Tab at the popover's start goes back to the button and leaves it open, as theirs does, and Tab goes in again. The button gets `aria-haspopup`, `aria-expanded` and `aria-controls`; the popover is a `dialog` named by its title and described by its description (read again each time it opens). `data-glass-popover-close` closes it.

`createMenu(element, { trigger })` makes a menu, named by its trigger (`aria-labelledby`) unless it has an `aria-label` or `aria-labelledby` of its own. Its markup is yours: `data-glass-menu-item`, `data-glass-menu-checkbox-item` (`aria-checked`), `data-glass-menu-radio-item` inside a `data-glass-menu-radio-group`, `data-glass-menu-group` with a `data-glass-menu-label`, `data-glass-menu-separator`, `data-glass-menu-shortcut` and a submenu as `<div data-glass-menu-sub>` holding a `data-glass-menu-sub-trigger` row and its `data-glass-menu-sub-content`; `data-disabled` and `data-destructive` on an item. Roles and `tabindex` are written where you left them out and taken off by `destroy()`. Keys: the arrows on the button open it on the first or last item; in it the arrows, Home and End move over the items that are not disabled (round at the ends unless `loop: false`), typing a word finds one (a repeated letter cycles), Enter or Space choose, ArrowRight or the pointer resting 120 ms opens a submenu (ArrowLeft in right to left text), ArrowLeft or Escape close it, Tab leaves the menu. A press on an item is a cancelable `glass-menu-select` event on it (`listenSelect(element, handler)` types it: `detail` is `{ kind, value, checked }`, `value` the item's `data-value`); unless you `preventDefault()`, a checkbox flips, a radio is chosen, and an action (or an item with `data-close-on-select`) closes the whole menu. `createDropdownMenu` is the same with the dropdown's placement: centred on the button and 12 px clear of it, or `over` it.

`createSelect(select)` keeps the native `<select>` where it is, out of sight: it is what the form submits, what a `<label for>` names (a press on the label reaches the button), what `disabled`, `required` and `form.reset()` act on, and where `input` then `change` are heard, once, when the value changed. A `role="combobox"` button after it shows the value (an empty option's words, in the text colour as theirs: the placeholder) and opens a `listbox` made from the `<option>`s and `<optgroup>`s each time it opens, as wide as the button, 12 px below it (`sideOffset`), scrolling inside at 18rem. A press lets the options in one after another, 60 ms apart, up to the eighth, and the rest with that one, as theirs do (at once when a key opened the list, and under reduced motion); a long list scrolls from the start. A `hidden` option or `<optgroup>` is not listed, as in a native list: the placeholder `<option value="" disabled hidden>` shows on the button only. Changes to the `<select>` as markup are seen on their own; call `sync()` on what `createSelect` returns after setting `select.value` from script, and `setTempo()` to change its `tempo`. `open: true` starts it with its list open and tells `onOpenChange` nothing (a select made again with another look while its list was open). Keys as a native select has them, and typing on the shut button chooses what it finds (a disabled or hidden option is not found). A select that takes several choices throws. The button is a glass host as a GlassButton is (`data-glass-button`, `interactive` and `pull`): over a `backdrop` it draws on the webgl2 tier, swells under the mouse and is pulled under a press; until it draws, and where it cannot, it is their select's plain pill, the button material's border and fill without its blur or shadow. With a backdrop it owns one button canvas of its own. **For the list to swell out of its button, the select needs that backdrop**: `createSelect(select, { backdrop: 'body' })` refracts what the page holds behind it, and a picture or canvas under it does the same. `createSelect(select)` alone keeps the css look and opens on the CSS spring; there is no default backdrop, because one would change the button at rest and have every select paint a picture of the page.

With `search: 'Search cities'` a text field lies over the list (the words are its placeholder and its name) and narrows it as you type to the options whose label, or whose group's name, contains them, whatever the case and accents. The letters that match stand out, the chosen option has a check, `empty` shows when there are none (default `No results`), and `status(results)` is what a screen reader is told of how many there are (default `empty`, `1 result`, `2 results`). Focus stays in the field; the arrows go round the options, and Enter takes the one they are on: the first match, while you type. The popup is then a `dialog` with a combobox and its listbox in it (theirs calls it a listbox and focuses a text field inside). `groupOptions(options)` gathers options that name a `group` into `{ label, options }`, one for each name, as the bindings do for their `<optgroup>`s.

The tempo is Liquid Glass UI's: `setGlassTempo('quick')` plays the page's popups, accordions and search fields on Emil Kowalski's timings, and `setGlassTempo('default')` puts them back. A popup opens in 250 ms instead of 400 (it always closes in 100), a pill grows in 300 ms and shrinks in 250. What is already on the page follows, and a motion under way finishes as it began. A `tempo` option (`'default'` or `'quick'`) on a popup, a select or an accordion wins over the page's for that one; a submenu takes its menu's. `glassTempo()` reads the page's, `onGlassTempo(listener)` hears it change and returns what stops it. The page is marked `<html data-glass-tempo="quick">` for your own CSS.

On every tier the surface is the css material from `glass.css`; the webgl2 pass draws only from a `backdrop` you hand it, as a card's does (the same declared difference as the dialog's). Without WebGL2 everything works on the css or svg tier. A menu, a dropdown menu and a select are the exception: where the button's glass is drawn, the popup is that glass, as theirs is. For a menu the button's outline is thrown towards it, swells into it, lands a little past it and comes back, the label goes with it and the rows come into focus under the glass; closing shrinks it back into the button. A popup with no `backdrop` of its own is then drawn from the picture its button is drawn from (or in a tinted button's colour), and past the edge of that picture it shows the colour of the page: give it `backdrop: 'body'` where a popup reaches far past it. Without a drawn button (no `backdrop` on it, another tier, no WebGL2) it opens on the CSS spring. Opened by a key, or under reduced motion, it is there at once. A dropdown menu and a select whose list is glass swell out of their button in the same way of drawing: the list holds on by a neck that thins and snaps, both halves take the jolt, the options come in one after another, and closing is the same backwards. The light of the press goes with the list. Their popover, and a dropdown menu that lies `over` its button, are the button itself becoming the surface. That one is not ported yet: its surface is the dialog's pane. Measured against their popover (a 288 × 152 pane, over four quadrants, 440 × 300 crop in `e2e/reference/popover-light.png`) the pictures differ by 5.8 of 255 on average on the css and svg tiers (203 at most, on the pane's edge) and by 1.8 on webgl2 over the same four quadrants (29 at most); `popover.spec.ts` keeps them as ceilings. Glass work: a shut popup has no glass, no canvas and no listeners beyond the button's; an open one on the css or svg tier costs no GPU memory; with a `backdrop` it owns one canvas for as long as it is open (the pane plus the card's shadow room, 288 × 152 at 2x is 0.7 MB before the room, computed and not measured), taken off when its way out ends. A submenu is a popup of its own. The glass counted on a page with other glass is unchanged (`work.spec.ts`).

A button group, as Liquid Glass UI's GlassButtonGroup: buttons joined in one body of glass (the same glass a `GlassButton` has: it swells under a hover, grows under a press and follows a held pointer), with a separator, text or a nested group between them. The items are plain buttons with no glass of their own. Needs a `backdrop` for the webgl2 tier; `glass.css` draws the body without one.

The body is tinted white by default, in the dark too, as theirs is. Give it a background per theme and it follows the page:

```css
.toolbar {
  background: #fff;
  color: #171717;
}
.scheme-dark .toolbar {
  background: #262626;
  color: #fff;
}
```

```html
<div data-glass data-glass-button-group aria-label="Alignment">
  <button type="button" aria-label="Left">L</button>
  <span role="separator" data-glass-separator></span>
  <button type="button" aria-label="Right">R</button>
</div>
```

```ts
const group = createButtonGroup(element, { backdrop: heroImage, selection: 'single', orientation: 'horizontal' })
group.value // the picked values, ['left']
group.setValue(['right'])
```

The group is a toolbar (`role="toolbar"`; a `radiogroup` when `selection` is `single`): one tab stop, and the arrow keys, Home and End move between the items (the keys of the other axis with `orientation: 'vertical'`, mirrored in a right-to-left page, wrapping unless `loop: false`). Items with a `disabled` attribute are skipped; `disabled: true` stops every item but keeps them reachable by the arrow keys. `selection` is `none` (actions), `single` (radios: one is picked, the arrow keys pick as they move, a click on the picked one keeps it) or `multiple` (toggle buttons with `aria-pressed`); an item's value is its `data-value`, else its `value` attribute, else its place, and `data-state` is `on` or `off`. Picking dispatches a bubbling `change` event and calls `onValueChange`. Give an item a word that opens beside its icon with `data-glass-reveal` and `<span data-glass-word><span>Back</span></span>` in it (it opens under a hover or focus, 320 ms; the neighbours move aside and their glass follows). A group that holds other groups is only their frame, with no glass of its own, and each group inside has a body. Sizes: `data-glass-size="sm|md|lg"`. Options: `orientation`, `selection`, `value`, `loop`, `disabled`, `onValueChange` and `createGlass`'s `refraction`, `bevel`, `tint`, `material` (default `tinted`, as theirs: white, or the group's own background colour, with no backdrop needed; `clear` bends and tints a `backdrop`), `backdrop`, `live`, `interactive` (default true), `pull` (default true), `tier`. An item whose text or icon changes shows it as a button does (above); one with `data-glass-reveal` does not, as in theirs. Memory (computed from the frame, not a GPU-process measurement): the body is one button glass, so a group holds one canvas, 8 px wider than the group on each side, 10 above it and 0.8 of its height plus 4 below: 204 × 90 px, 73 KB at dpr 1 and 294 KB at dpr 2 for three `md` icons and a separator (188 × 42 px). It adds no program, no pass and no context of its own to the shared renderer: a group is counted as any other glass (work.spec.ts), and the items cost nothing.

A date and time picker of wheels, as Liquid Glass UI's GlassDateReel: `createDateReel(element, options)` turns the date and the time into reels that run through one flat band, and every reel is a number input the keyboard, typing, focus and assistive technology use (a spinbutton: Arrow Up and Down, Page Up and Down, Home and End, a typed number, a focus ring), so the picker is a group of spinbuttons named Month, Day, Year, Hour, Minute and AM/PM, read out as the entry (`aria-valuetext`: "Dec"). Drag a reel, flick it and it glides on and lands on an entry; drag it past its first or last entry (the year) and it stretches and comes back; tap above or below the band and that entry turns in; the wheel turns it too. The month, the day, the hour and the minute go round; the year and AM/PM end. The value is an ISO string (`"2026-12-10T09:00"`, `"2026-12-10"` for `mode: 'date'`, `"09:00"` for `mode: 'time'`), and the day stays inside its month. Not glass: the band is a flat fill and there is no renderer, no canvas and no picture of the page, so it holds no GPU memory and is the same with WebGL2 off. The drum, the drag, the flick and the settle are their numbers, measured on Arc UI's Date reel (`DATE_REEL` in date-reel-model.ts: 20° a row, a radius of 3.36 rows, a spring of ω 17.5 and ζ 1.04, a rubber band of 3 rows). Under reduced motion a reel is simply there.

```html
<div id="when" aria-label="Send at"></div>
```

```ts
const when = createDateReel(document.getElementById('when'), {
  value: '2026-12-10T09:00',
  min: '2026-01-01T00:00',
  minuteStep: 5,
  name: 'when', // a hidden input of this name holds the ISO value, for a form
  onValueChange: (value) => console.log(value), // once a reel has come to rest on a new entry, and at once on a key
})
when.setValue('2027-03-04T17:30') // the reels turn to it on a softer spring; onValueChange does not run
when.value // '2027-03-04T17:30' (null while none was given or chosen)
```

Options: `mode` (`datetime`, `date`, `time`), `value`, `onValueChange`, `min` and `max` (ISO; they also bound the year reel, by default 100 years back and 20 ahead), `hourCycle` (12 or 24, default the locale's), `locale` (month names, AM/PM and the order of the reels; default the page's `<html lang>`, followed while the picker is on the page), `minuteStep` (1, 5, 10, 15, 30), `intro` (the reels turn in, one after another, the first time half of the picker is seen), `disabled`, `readOnly`, `name` and `form`. The element is the group (`role="group"`: give it `aria-label` or `aria-labelledby`) and what it holds is replaced; `destroy()` puts it back. The names of the reels are English, and the unavailable dates, `required` and the controller of their version (it needs UI SDK's Date Input) are not here: the reels are native inputs and a hidden input carries the value. `glass.css` lays it out (`data-glass-date-reel`; `--glass-date-reel-band`, `--glass-date-reel-ink`, `--glass-date-reel-faint` and `--glass-date-reel-focus` restyle it).

See the [repository](https://github.com/skylence-org/liquidglass) for the packages for React, Vue, Svelte, Solid and Angular, and for the example apps. MIT; see NOTICE for the code ported from Liquid Glass UI and Glisse.
