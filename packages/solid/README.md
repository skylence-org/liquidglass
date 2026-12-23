# @skylence-ai/liquidglass-solid

Solid binding for [liquidglass](https://github.com/skylence-org/liquidglass): a `<Glass>` div, a `<GlassButton>` and a `<GlassCard>` that draw themselves over an optional backdrop, and the form controls: `<GlassSwitch>`, `<GlassSlider>`, `<GlassCheckbox>`, `<GlassInput>`, `<GlassTabs>`, `<GlassCounter>` and `<GlassBadge>`. It renders the same markup as the React package and takes the same props.

```sh
npm install @skylence-ai/liquidglass-solid
```

It needs Solid 1.9 (`solid-js@^1.9`). Solid 2 is not supported yet: its compiler is still a release candidate.

```tsx
import '@skylence-ai/liquidglass-solid/glass.css'
import { Glass } from '@skylence-ai/liquidglass-solid'

function Hero() {
  let image!: HTMLImageElement
  return (
    <div class="relative">
      <img ref={image} src="/hero.jpg" alt="" />
      <Glass backdrop={image} class="absolute inset-x-8 bottom-8 h-20 rounded-full" />
    </div>
  )
}
```

`backdrop` is an image or a canvas, or a function that returns one (a signal, or `() => image`). Passing `image` as above works because a component's props are read when the glass mounts, after the `<img>` has its ref. `<Glass>`, `<GlassButton>`, `<GlassCard>` and `useGlass` also take a CSS selector, as Liquid Glass UI's components do: `backdrop="body"` refracts what the page holds behind the glass, in the closest ancestor that matches.

`<Glass interactive>` swells under the mouse and lights up under a press, as Liquid Glass UI's buttons do (webgl2 tier); with `pull` too, a held pointer drags it a little way, stretched, and it swings back. The glass sets `data-glass-tone` to `light` or `dark`, so its text can follow. `<Glass material="tinted">` is glass in its own background colour, with no backdrop.

`<GlassButton>` is a real `<button type="button">` that is the glass, interactive by default, after Liquid Glass UI's GlassButton. Its sizes and its look before the glass draws come from `glass.css`, so it needs no Tailwind; your own classes override them. Its text follows the glass's tone by itself.

```tsx
<GlassButton backdrop={image} size="xl" tint={0} icon={<PlayIcon />} iconPosition="start" onClick={play}>
  Play
</GlassButton>
```

Tinted, it needs no backdrop: the glass is the button's own background colour.

```tsx
<GlassButton material="tinted" class="bg-blue-500 text-white">
  Save
</GlassButton>
```

Props: `size` (`sm`, `md`, `lg`, `xl`: 32 to 64 px high, default `md`), `icon`, `iconPosition` (`start` or `end`, default `end`), `material` (`clear` or `tinted`, default `clear`), `backdrop`, `interactive` (default true), `pull` (hold and drag: it follows the pointer a little way, stretches along the pull and swings back when let go; default true, as theirs), `tint`, `refraction`, `tier`, `live`; everything else goes to the `<button>`. For glass on an element of your own, such as a router link, use `useGlass(element, options)` and give the element `data-glass` and `data-glass-button` (and `data-glass-material="tinted"` for tinted glass's first paint):

```tsx
const [link, setLink] = createSignal<HTMLAnchorElement>()
useGlass(link, () => ({ backdrop: image, interactive: true }))

<a ref={setLink} href="/docs" data-glass="" data-glass-button="" data-glass-size="lg">Docs</a>
```

`useGlass` takes the element as a function (a signal, or `() => element`) and the options as a function or an object. The glass is made after the element mounts and taken off when the component unmounts. When a signal an option reads changes, it is made again.

`<GlassCard>` is a `<div data-glass-card>` your content sits on, after Liquid Glass UI's GlassCard: it frosts and tints what lies behind it (`backdrop`) and its rim pulls it in; `material="tinted"` is the card's own background colour. It stays still under the pointer; a press only lights it. Props: `material`, `tint` (default 0.85, 0.62 on a dark page), `blur` (the frost, default 3 px), `live`, `optics` (lines along the rim, frost mix, bend, saturation), `backdrop`, `tier`; everything else goes to the `<div>`. Size and padding are yours.

```tsx
<GlassCard backdrop={image} class="w-64 p-5">
  Istanbul, 16°
</GlassCard>
```

## Form controls

Each of these is a native element inside its glass, so focus, the keys, labels and forms are the browser's. Give it its value and a callback (`checked` with `onCheckedChange`, `value` with `onValueChange`), or leave it its own with a `default…` prop. A change you do not take is put back.

`class`, `classList` and `style` go to the outside of the control and everything else to its `<input>`, `ref` included. `onInput` and `onChange` are the browser's events, as everywhere in Solid, and the callbacks are called after them.

### GlassSwitch

A real `<input type="checkbox" role="switch">` inside a glass track.

```tsx
const [wifi, setWifi] = createSignal(true)

<label>
  <GlassSwitch checked={wifi()} onCheckedChange={setWifi} name="wifi" /> Wi-Fi
</label>
```

Props: `checked`, `defaultChecked`, `onCheckedChange`, `size` (`sm`, `md`, `lg`: 22 to 36 px high, default `md`), `color` (a hex, rgb() or named colour), `lensScale`, `refraction`, `knobBounce`, `pressSpeed`, `pressBounce`, `tier`.

### GlassSlider

A real `<input type="range">` inside a glass track. `label` (text or an element) and `showValue` add a row above it: the label, and the value on rolling drums.

```tsx
<GlassSlider value={volume()} onValueChange={setVolume} label="Volume" showValue name="volume" />
```

Props: `value`, `defaultValue`, `onValueChange`, `label`, `showValue`, `size` (`sm`, `md`, `lg`, `xl`: 8 to 26 px high, default `md`), `color`, `restFrost`, `lensScale`, `refraction`, `pressSpeed`, `pressBounce`, `tier`. `min`, `max` and `step` are the input's.

### GlassCheckbox

A real `<input type="checkbox">` covering a box under a glass cap.

```tsx
<label>
  <GlassCheckbox checked={remember()} onCheckedChange={setRemember} name="remember" /> Remember me
</label>
```

Props: `checked`, `defaultChecked`, `onCheckedChange`, `size` (`sm`, `md`, `lg`: 18 to 28 px, default `md`), `shape` (`rounded` or `circle`), `color`, `swell`, `pressSpeed`, `pressBounce`, `tier`.

### GlassInput and GlassInputError

A real `<input>` in a pill of glass. `start` and `end` (text or an element) stand before and after the text, and pressing them focuses it.

```tsx
<form>
  <GlassInput
    value={email()}
    onValueChange={setEmail}
    type="email"
    name="email"
    required
    aria-label="Email"
    start={<MailIcon />}
  />
  <GlassInputError match="valueMissing">Enter your email.</GlassInputError>
</form>
```

Props: `value`, `defaultValue`, `onValueChange` (always given text), `start`, `end`, `size` (`sm`, `md`, `lg`: 32 to 48 px high, default `md`), `clearable` (default true), `clearLabel` (default `Clear`: say it in your page's language), `shake`, `tint`, `blur`, `optics`, `backdrop` (an element, or a function that returns one), `live`, `tier`, `inputClass`. The field is 18rem wide until a class or a style says otherwise.

`<GlassInputError>` goes right after the field, in the same parent, and takes no room there. `match` says which problem it is the message for: a validity flag, `true` for an error of your own (`aria-invalid` on the input), or none for any. `hideAfter` is how long the pill stays in ms (default 2000, `0` keeps it while the value is wrong), and `onShownChange` hears it come and go.

### GlassTabs

A tab list whose selected tab is a pill that slides to the chosen one as a lens. It has one tab stop, and the arrow keys, Home and End move between the tabs. The panels go inside, a `<GlassTabPanel>` for each tab that has one.

```tsx
<GlassTabs
  value={range()}
  onValueChange={setRange}
  aria-label="Range"
  options={[
    { value: 'day', label: 'Day', icon: <SunIcon /> },
    { value: 'week', label: 'Week' },
  ]}
>
  <GlassTabPanel value="day">…</GlassTabPanel>
  <GlassTabPanel value="week">…</GlassTabPanel>
</GlassTabs>
```

Props: `options` (`value`, `label`, `icon`, `disabled`, `aria-label`), `value` (`null` selects none), `defaultValue`, `onValueChange`, `orientation`, `activation` (`automatic`, or `manual`: Enter or Space selects), `name` (submits the value with a form), `size` (`sm`, `md`, `lg`), `tier`. Everything else goes to the tab list.

### GlassCounter

A number whose digits roll to each new `value`. It is no glass, so it is the same with WebGL2 off. The number is on the page before any script has run and is read out as one text.

```tsx
<GlassCounter value={visitors()} locales="en-US" format={{ maximumFractionDigits: 0 }} />
```

Props: `value`, `follow` (the drums turn the way the value went; without it, always onward), `locales` and `format` (as `Intl.NumberFormat` takes them). Pass `locales` for the same text on the server and in the browser.

### GlassBadge

A label that flows through the badge, a `count` or a `dot`. Its text is in the page for assistive technology. The label is the badge's content or its `label`, and it is text either way: the glass draws it, so an element inside it would have nothing to show.

```tsx
<GlassBadge>New</GlassBadge>
<GlassBadge count={unread()} max={99} hideZero announce aria-label={`${unread()} unread messages`} color="#ef4444" />
<GlassBadge variant="dot" aria-label="Online" />
```

Props: `variant`, `label`, `count`, `max` (default 99: over it, "99+"), `hideZero` (hides it at 0), `speed`, `tint`, `dotColor`, `color`, `announce` (makes it a live region), `tier`.

## Markup

The components render the same markup on the server and the client; the glass is added after hydration, because Solid runs effects on the client only. The package ships a browser build, a server build and, under the `solid` export condition, its source with the JSX kept, as Solid libraries do. MIT.
