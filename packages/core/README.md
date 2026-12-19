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

The input is the checkbox and covers the box, so a click, Space, labels, forms, `disabled` (a disabled fieldset too) and `change` events are the browser's, and setting `checked` from a script fills or empties the box. Their Checkbox has no indeterminate state and neither does this one. Options: `size` (`sm` 18, `md` 22, `lg` 28 px), `shape` (`rounded` or `circle`), `color` (the box while checked), `swell` (default 1.18), `tier`. Restyle the css tier with `--glass-checkbox-size`, `--glass-checkbox-well`, `--glass-checkbox-edge`, `--glass-checkbox-color` and `--glass-checkbox-mark`. Memory (computed from the frame, not a GPU-process measurement): at rest a checkbox holds one canvas, 180 design units wide and 260 high, 9 KB at dpr 1 and 36 KB at dpr 2 for `md` (it scales with the square of `sm` 18, `lg` 28 px); held, its box layer and the mipmapped texture made from it are there too, about 30 KB and 120 KB for `md`. The shared surface the glass is drawn on grows to this frame only if no glass is larger (it only grows, and lets go of its drawing buffer when every glass rests, as the switch's does). No context of its own.

An accordion, as Liquid Glass UI's GlassAccordion: `createAccordion(root, options)` makes glass pills that each grow into a card (`variant: 'pills'`, the default), or a block of glass tiles that part to let one open (`variant: 'tiles'`). The behaviour is the WAI-ARIA accordion's on native elements: a `<button>` in a heading opens the region it controls (so Enter, Space and `disabled` are the browser's), the arrow keys, Home and End move between the buttons, Escape hands a pill's card back, and `aria-expanded`, `aria-controls` and `aria-labelledby` are written. Each item gets card glass (`createGlass`, `kind: 'card'`, the accordion's own tint, frost and optics): over a `backdrop` it draws on the webgl2 tier in the shared context, and without one, or without WebGL2, `glass.css` is the whole look (the css tier, a tint and a frost, in light and dark). The size of a pill or a tile while it moves is written on the engine's frame, so the glass draws at the size its item has on that frame; at rest the item gives its size back to CSS. Under reduced motion nothing moves.

```html
<div id="faq">
  <div data-glass-accordion-item data-value="hours">
    <h3 data-glass-accordion-heading>
      <button type="button" data-glass-accordion-trigger>When does the fast begin?</button>
    </h3>
    <div data-glass-accordion-panel><div data-glass-accordion-content>From dawn until sunset.</div></div>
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

Pills add a `<div data-glass-accordion-clip>` inside each item around the heading and the panel (it cuts what the pill shows to its shape); the panel's first child holds the content. Options: `variant`, `multiple`, `collapsible` (default true: `false` keeps one open), `value` (controlled: the accordion only asks, through `onValueChange`, and you answer with `setValue`) or `defaultValue`, `tempo: 'quick'` (a pill grows in 300 ms and shrinks in 250, Emil Kowalski's budget), `bounce` (tiles, default true), `tint` (0.6), `blur` (10.25 px), `optics`, `backdrop`, `live`, `tier`. An item without `data-value` is named by its place, so the steps still reach it (theirs dropped it: review 21). Pills grow over 450 ms on cubic-bezier(0.645, 0.045, 0.355, 1); tiles part on a spring of stiffness 300 and damping 20 (11% past its size at about 240 ms, settled by 650 ms), whose numbers are the ones their source records from Skiper UI's Bouncy accordion. Memory (page bookkeeping, not a GPU-process measurement): no context, program or texture of its own; on the webgl2 tier each item is one card glass with a canvas of its size plus a margin, which for three closed tiles of 500 × 40 CSS px is 124 KB each at dpr 1 and 495 KB each at dpr 2 (the card's pictures are given back at rest, as the card's are).

A stack of toasts, after Liquid Glass UI's GlassToast: notices that arrive over the page, each a card of glass (their tint, frost and line) that frosts whatever lies behind it. `createToaster` puts the stack in the top layer at a corner or an edge of the screen and returns what drives it.

```ts
const toaster = createToaster({ side: 'top', align: 'end' })
toaster.show('Event created')
toaster.show({ title: 'Message archived', type: 'success', action: { label: 'Undo', onAction: restore } })
toaster.promise(save(), { loading: 'Saving…', success: 'Saved', error: 'Could not save' })
toaster.dismiss() // every toast
toaster.destroy()
```

Behaviour: toasts beyond `maxVisible` (3) wait for room; each goes after `duration` (5000 ms, `0` or `loading`: it stays), and the timers wait while the pointer or the keyboard's focus is on the stack. Several toasts are a pile, the newest in front and the others 10 px past it and 5% smaller; pressing the pile, or tabbing into it, opens it into a list under a header with a `Show less` and a `Clear` button (`expanded` and `onExpandedChange` make that yours). A toast is swiped away towards the edge it stands on or the side it is aligned to. Each toast is a live region: `role="alert"` for `error` and `warning`, `role="status"` for the rest. F6 moves the focus into the stack, Escape folds the list or dismisses the toast the focus is in. `labels` (`close`, `less`, `clear`, `region`) put every word the stack says in the page's language. `configure(settings)` changes a stack that is up; glass options (`tint`, `blur`, `optics`, `backdrop`, `tier`) reach the toasts that arrive after.

The toast's glass is the css tier, backdrop-filter over whatever is behind it, and it draws as webgl2 only when you pass a `backdrop`. The page does not lean towards an arriving toast: that needs the page picture. Draw cost: a toast without a backdrop has no canvas and no GPU memory; with one, each toast owns a canvas the size of the toast plus its shadow room, as every card does. Styles are `data-glass-toaster` and `data-glass-toast` in `glass.css`.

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

Any element with `data-glass` gets the material from the stylesheet alone, before any script runs. See the [repository](https://github.com/skylence-org/liquidglass) for the details. MIT; see NOTICE for the code ported from Liquid Glass UI and Glisse.
