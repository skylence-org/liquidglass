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

Any element with `data-glass` gets the material from the stylesheet alone, before any script runs. See the [repository](https://github.com/skylence-org/liquidglass) for the details. MIT; see NOTICE for the code ported from Liquid Glass UI and Glisse.
