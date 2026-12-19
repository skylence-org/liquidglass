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

Options: `span` (the length the field is measured by, 420 px), `keep` (an element left as it is), `soft`, `skip`, `above`, `haze`. Elements with `data-glass-skip` are always left out of the picture of the page (with everything inside them), as in Liquid Glass UI, and so is every lean's own field. `gatherPage` starts its clock once the picture is in. A scroll or a new size ends a lean (`still()` keeps it through a scroll); a second lean takes over from the first. Under reduced motion nothing moves: the ring of haze alone fades in and out. `canGather()` is false without WebGL2 or on a hidden page, and `gatherPage` and `leanPage` return null. Not in it: `warmLean`.

A dark/light theme switch that sweeps the page into the other theme: a wave (or, where there is no WebGL2, a band) crosses the screen inside a view transition, the new theme revealed behind it. That is what `sweepPage` is for first of all (Liquid Glass UI's `turnTheme`, after glimm's "Toggle the theme" demo, Distortion Waves by Jakub Antalik taken whole for the wave; see NOTICE).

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

`turnTheme(to, control, set)` leans the page in towards the control for 620 ms, sets the theme, and a band comes down the screen with the new theme behind it (`THEME_TURN` and `THEME_PALETTE` hold that demo's numbers: orange, red, purple and indigo on the way to dark, teal, cyan, blue and indigo on the way to light). It returns whether it played. In React and Vue it is the same call in a click handler; the example apps have it in their shared header (`examples/next`, `examples/nuxt`).

`sweepPage` itself turns a page for anything else that takes a moment, with a wave:

```ts
import { sweepFrom, sweepPage } from '@skylence-ai/liquidglass/page-effects'

// `work` is what the wave waits on, `change` turns the page (it runs inside the view transition).
const played = sweepPage({ ...sweepFrom(button, 'center'), work: dataIsIn, change: () => render(next) })
if (!played) render(next) // false: nothing plays and `change` was not called
```

The wave draws with a temporary WebGL2 context of its own, made as the sweep begins and lost as it ends (`WEBGL_lose_context`, canvas removed, at most one at a time): the glass's renderer is touched by the lean only. Where there is no WebGL2 a band plays in its place (and for `look: 'band'`, which `turnTheme` uses), with the lean while the work runs. Under reduced motion the page changes inside the browser's own cross-fade, opacity only. Without view transitions or on a hidden page `sweepPage` returns false. `endSweep()` ends the one on the screen; a hidden page ends it too. `canSweep()` says whether one can play now. Numbers: `SWEEP` (and `tune` per call). An app marks what the lean must not reach with `data-sweep-above` and what it keeps with `data-sweep-keep`.

`change` runs once whenever `sweepPage` returns true: inside the view transition, or, when the sweep is ended before it got there (`endSweep()`, a hidden page), once `work` has settled, outside a transition. A `work` that rejects leaves the page as it is, and so does one that never settles. An ended sweep's `change` waits for its `work` to settle; if a newer sweep starts before that `change` has run, the deferred `change` is dropped, even when its `work` had already settled (this happens when `endSweep()` and `sweepPage()` run in the same task). `work` is not bounded: one that never settles keeps the sweep (a band's leaned page and canvas too) on the screen, and every later `sweepPage` returning false, until `endSweep()` or a hidden page. Pass a `work` that gives up (a race with a timeout) where that can happen. The Vue helper drops such a late navigation too when the route has changed since it was called, but only when the router it is given carries `currentRoute` (vue-router's and Nuxt's do). A bare `{ push }` wrapper, such as one around Nuxt's `navigateTo`, still makes the stale navigation.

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

The input is the slider: focus, the arrow keys, Page Up and Down, Home and End, labels, forms, `min`, `max` and `step` (a negative `min` too), and `input` and `change` events are the browser's, and setting `value` from a script moves the thumb. The element is the strip the thumb sits in, as wide as you lay it out (`width: 100%` by default). A press on the thumb picks it up; a press beside it jumps there first, and a drag moves the value by as much as the pointer moves. Values from the pointer land on the input's own step grid, counted from `min`. Options: `size` (`sm` 8, `md` 12, `lg` 18, `xl` 26 px track), `color` (the fill), `restFrost` (1 a white pill at rest, 0 clear glass), `lensScale` (1 down to 0.57), `refraction` (default 37), `tier`. Restyle the css tier with `--glass-slider-height`, `--glass-slider-track`, `--glass-slider-color` and `--glass-slider-thumb`. Memory (computed from the frame, not a GPU-process measurement): at rest a slider holds one canvas, the track's length plus 160 design units wide and 300 high, 167 KB at dpr 1 and 667 KB at dpr 2 for `md` on a 320 px track (`sm` 105/421 KB, `lg` 270/1082 KB, `xl` 428/1715 KB); held, about three times that (about 500 KB and 2 MB for `md` on 320 px). A wide slider grows the one surface all glass shares to its frame, as the switch does; that surface only grows, and lets go of its drawing buffer when every glass rests. No context of its own.

`createCounter(element)` makes the number written in `element` roll its digits to each new one it is given (`counter.set(text, value)`), the way the value went: the drum their RangeSlider shows its value with.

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

The input is the checkbox and covers the box, so a click, Space, labels, forms, `disabled` (a disabled fieldset too) and `change` events are the browser's, and setting `checked` from a script fills or empties the box. Their Checkbox has no indeterminate state and neither does this one. Options: `size` (`sm` 18, `md` 22, `lg` 28 px), `shape` (`rounded` or `circle`), `color` (the box while checked), `swell` (default 1.18), `tier`. Restyle the css tier with `--glass-checkbox-size`, `--glass-checkbox-well`, `--glass-checkbox-edge`, `--glass-checkbox-color` and `--glass-checkbox-mark`. Memory (computed from the frame, not a GPU-process measurement): at rest a checkbox holds one canvas, 180 design units wide and 260 high, 9 KB at dpr 1 and 36 KB at dpr 2 for `md` (it scales with the square of `sm` 18, `lg` 28 px); held, its box layer and the mipmapped texture made from it are there too, about 30 KB and 120 KB for `md`. The shared surface the glass is drawn on grows to this frame only if no glass is larger (it only grows, and lets go of its drawing buffer when every glass rests, as the switch's does). No context of its own.

Tabs, as Liquid Glass UI's GlassTabs: a track of tabs whose selected one is a pill that slides to the chosen tab as a lens of clear glass, bending and magnifying the labels it passes, and settles back into the flat pill. The behaviour is the WAI-ARIA tabs pattern's, which theirs (a radio group) is not. The lens needs no backdrop and no snapshot of the page: the tabs paint their own track and labels into a canvas, which the glass reads. It draws in the shared context, and until it does, and where it cannot (no WebGL2, reduced transparency, more contrast, forced colours, reduced motion), `glass.css` draws the track and a pill that jumps to the chosen tab, from the same elements.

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

The element gets `role="tablist"` and the tabs `aria-selected`, ids and a roving `tabindex` (one tab stop); a tab's `aria-controls` names its panel, which gets `role="tabpanel"`, `aria-labelledby`, `tabindex="0"` and `hidden` unless selected. Arrow keys (up and down when `orientation` is `vertical`, reversed in right-to-left text), Home and End move focus and wrap, skipping disabled tabs; with `activation: 'manual'` Enter or Space selects the focused tab instead of focus alone. Controlled: pass `controlled: true` and move the selection yourself with `select` (a tab chosen only calls `onValueChange`). A `name` adds a hidden input that holds the value for a form. Options: `value`, `controlled`, `onValueChange`, `orientation`, `activation`, `name`, `size` (`sm` 28, `md` 32, `lg` 40 px tabs), `tier`. Restyle the css tier with `--glass-tabs-track`, `--glass-tabs-highlight`, `--glass-tabs-ink`, `--glass-tabs-dim`, `--glass-tabs-ring`, `--glass-tabs-height`, `--glass-tabs-pad`, `--glass-tabs-font`, `--glass-tabs-gap` and `--glass-tabs-corner`; the lens takes its colour from the selected tab's background. A press opens the lens where it lands; a press held on another tab (or dragged) has glass appear under it, a drag moves it, and letting go chooses the tab it is over. A tab that cannot be chosen opens no lens. Differences from theirs: tablist, tab and tabpanel in place of their radiogroup (their lens accepts both); the surroundings the rim mirrors are the colour the tabs sit on, in place of a picture of the page (so the pill is not seen reflecting a page behind it); a disabled tab takes no press. Memory (computed from the frame, not a GPU-process measurement): none at rest, as every canvas of the tabs is emptied to no size and its textures are freed when the lens goes in; while it is out, for `md` tabs with `Day`, `Week` and `Month` (a picture 228 × 99 CSS px, the list plus 16 px each side and the room the lens swells into): the lens's canvas, the painted track and labels and the same labels again in the selected colour (three canvases of 90 KB at dpr 1, 361 KB at dpr 2), the two painted pictures again as mipmapped textures (about 120 KB each at dpr 1, 480 KB at dpr 2) and the picture of the surroundings at a fifth of a pixel per CSS px (about 20 KB at most), so about 0.5 MB at dpr 1 and 2.1 MB at dpr 2. The shared surface grows to this frame only if no glass is larger. No context of its own.

Any element with `data-glass` gets the material from the stylesheet alone, before any script runs. See the [repository](https://github.com/skylence-org/liquidglass) for the details. MIT; see NOTICE for the code ported from Liquid Glass UI and Glisse.
