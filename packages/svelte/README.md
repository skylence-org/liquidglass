# @skylence-ai/liquidglass-svelte

Svelte 5 binding for [liquidglass](https://github.com/skylence-org/liquidglass): a `<Glass>` div, a `<GlassButton>` and a `<GlassCard>` that draw themselves over an optional backdrop, and the form controls: `<GlassSwitch>`, `<GlassSlider>`, `<GlassCheckbox>`, `<GlassInput>`, `<GlassTabs>`, `<GlassCounter>` and `<GlassBadge>`.

```sh
npm install @skylence-ai/liquidglass-svelte
```

```svelte
<script lang="ts">
  import '@skylence-ai/liquidglass-svelte/glass.css'
  import { Glass } from '@skylence-ai/liquidglass-svelte'

  let image = $state<HTMLImageElement | null>(null)
</script>

<div class="relative">
  <img bind:this={image} src="/hero.jpg" alt="" />
  <Glass backdrop={image} class="absolute inset-x-8 bottom-8 h-20 rounded-full" />
</div>
```

The backdrop is the element itself, here the variable of a `bind:this`: the glass is made when the element is set. `<Glass>`, `<GlassButton>`, `<GlassCard>` and the `glass` attachment also take a CSS selector, as Liquid Glass UI's components do: `backdrop="body"` refracts what the page holds behind the glass, in the closest ancestor that matches. `<Glass interactive>` swells under the mouse and lights up under a press, as Liquid Glass UI's buttons do (webgl2 tier); with `pull` too, a held pointer drags it a little way, stretched, and it swings back. The glass sets `data-glass-tone` to `light` or `dark`, so its text can follow: `class="data-[glass-tone=dark]:text-white"`. `<Glass material="tinted">` is glass in its own background colour, with no backdrop.

`<GlassButton>` is a real `<button type="button">` that is the glass, interactive by default, after Liquid Glass UI's GlassButton. Its sizes and its look before the glass draws come from `glass.css`, so it needs no Tailwind; your own classes override them. Its text follows the glass's tone by itself. The label is its content and the icon is a snippet.

```svelte
<GlassButton backdrop={image} size="xl" tint={0} iconPosition="start" onclick={play}>
  {#snippet icon()}<PlayIcon />{/snippet}
  Play
</GlassButton>
```

Tinted, it needs no backdrop: the glass is the button's own background colour.

```svelte
<GlassButton material="tinted" class="bg-blue-500 text-white">Save</GlassButton>
```

Props: `size` (`sm`, `md`, `lg`, `xl`: 32 to 64 px high, default `md`), `icon` (a snippet), `iconPosition` (`start` or `end`, default `end`), `material` (`clear` or `tinted`, default `clear`), `backdrop`, `interactive` (default true), `pull` (hold and drag: it follows the pointer a little way, stretches along the pull and swings back when let go; default true, as theirs), `tint`, `refraction`, `tier`, `live`, `bind:ref` for the element; everything else goes to the `<button>`. A `style` that changes is applied declaration by declaration, so it leaves what the glass writes on the element alone.

For glass on an element of your own, such as a router link, use the `glass` attachment and give the element `data-glass` and `data-glass-button` (and `data-glass-material="tinted"` for tinted glass's first paint):

```svelte
<a href="/docs" data-glass data-glass-button data-glass-size="lg" {@attach glass({ backdrop: image, interactive: true })}>Docs</a>
```

`glass(options)` is made again when an option changes and taken off when the element goes. `glassAction` is the same as an action (`use:glassAction={{ backdrop: image }}`), for code that has no attachments. Attachments need Svelte 5.29 or later.

`<GlassCard>` is a `<div data-glass-card>` your content sits on, after Liquid Glass UI's GlassCard: it frosts and tints what lies behind it (`backdrop`) and its rim pulls it in; `material="tinted"` is the card's own background colour. It stays still under the pointer; a press only lights it. Props: `material`, `tint` (default 0.85, 0.62 on a dark page), `blur` (the frost, default 3 px), `live`, `optics` (lines along the rim, frost mix, bend, saturation), `backdrop`, `tier`; everything else goes to the `<div>`. Size and padding are yours.

```svelte
<GlassCard backdrop={image} class="w-64 p-5">Istanbul, 16°</GlassCard>
```

## Form controls

Each of these is a native element inside its glass, so focus, the keys, labels and forms are the browser's. Bind the prop that holds the value, or leave the control its own value with a `default…` prop; the callback hears a change either way. `class` and `style` go to the outside of the control and everything else to its `<input>`, which `bind:ref` has.

A plain `checked={on}` or `value={text}` sets the control whenever it changes, and the user can still move it away, as with Svelte's own inputs. To have the last word on every change, bind a pair of functions: a change the setter does not take is put back.

```svelte
<GlassSwitch bind:checked={() => on, (next) => { if (allowed) on = next }} />
```

### GlassSwitch

A real `<input type="checkbox" role="switch">` inside a glass track.

```svelte
<label><GlassSwitch bind:checked={wifi} name="wifi" /> Wi-Fi</label>
```

Props: `checked` (bindable), `defaultChecked`, `onCheckedChange`, `size` (`sm`, `md`, `lg`: 22 to 36 px high, default `md`), `color` (a hex, rgb() or named colour), `lensScale`, `refraction`, `knobBounce`, `pressSpeed`, `pressBounce`, `tier`.

### GlassSlider

A real `<input type="range">` inside a glass track. `label` (text or a snippet) and `showValue` add a row above it: the label, and the value on rolling drums.

```svelte
<GlassSlider bind:value={volume} label="Volume" showValue name="volume" />
```

Props: `value` (bindable), `defaultValue`, `onValueChange`, `label`, `showValue`, `size` (`sm`, `md`, `lg`, `xl`: 8 to 26 px high, default `md`), `color`, `restFrost`, `lensScale`, `refraction`, `pressSpeed`, `pressBounce`, `tier`. `min`, `max` and `step` are the input's.

### GlassCheckbox

A real `<input type="checkbox">` covering a box under a glass cap.

```svelte
<label><GlassCheckbox bind:checked={remember} name="remember" /> Remember me</label>
```

Props: `checked` (bindable), `defaultChecked`, `onCheckedChange`, `size` (`sm`, `md`, `lg`: 18 to 28 px, default `md`), `shape` (`rounded` or `circle`), `color`, `swell`, `pressSpeed`, `pressBounce`, `tier`.

### GlassInput and GlassInputError

A real `<input>` in a pill of glass. `start` and `end` (text or a snippet) stand before and after the text, and pressing them focuses it.

```svelte
<form>
  <GlassInput bind:value={email} type="email" name="email" required aria-label="Email">
    {#snippet start()}<MailIcon />{/snippet}
  </GlassInput>
  <GlassInputError match="valueMissing">Enter your email.</GlassInputError>
</form>
```

Props: `value` (bindable, always text once the user has typed), `defaultValue`, `onValueChange`, `start`, `end`, `size` (`sm`, `md`, `lg`: 32 to 48 px high, default `md`), `clearable` (default true), `clearLabel` (default `Clear`: say it in your page's language), `shake`, `tint`, `blur`, `optics`, `backdrop` (an element), `live`, `tier`, `inputClass`. The field is 18rem wide until a class or a style says otherwise.

`<GlassInputError>` goes right after the field, in the same parent, and takes no room there. `match` says which problem it is the message for: a validity flag, `true` for an error of your own (`aria-invalid` on the input), or none for any. `hideAfter` is how long the pill stays in ms (default 2000, `0` keeps it while the value is wrong), and `onShownChange` hears it come and go.

### GlassTabs

A tab list whose selected tab is a pill that slides to the chosen one as a lens. It has one tab stop, and the arrow keys, Home and End move between the tabs. The panels go inside, a `<GlassTabPanel>` for each tab that has one.

```svelte
<GlassTabs
  bind:value={range}
  aria-label="Range"
  options={[
    { value: 'day', label: 'Day' },
    { value: 'week', label: 'Week' },
  ]}
>
  {#snippet icon(option)}<RangeIcon name={option.value} />{/snippet}
  <GlassTabPanel value="day">…</GlassTabPanel>
  <GlassTabPanel value="week">…</GlassTabPanel>
</GlassTabs>
```

Props: `options` (`value`, `label`, `disabled`, `aria-label`), `value` (bindable; `null` selects none), `defaultValue`, `onValueChange`, `orientation`, `activation` (`automatic`, or `manual`: Enter or Space selects), `name` (submits the value with a form), `size` (`sm`, `md`, `lg`), `tier`. The `icon` and `label` snippets get the option. Everything else goes to the tab list.

### GlassCounter

A number whose digits roll to each new `value`. It is no glass, so it is the same with WebGL2 off. The number is on the page before any script has run and is read out as one text.

```svelte
<GlassCounter value={visitors} locales="en-US" format={{ maximumFractionDigits: 0 }} />
```

Props: `value`, `follow` (the drums turn the way the value went; without it, always onward), `locales` and `format` (as `Intl.NumberFormat` takes them). Pass `locales` for the same text on the server and in the browser.

### GlassBadge

A `label` that flows through the badge, a `count` or a `dot`. Its text is in the page for assistive technology. The label is a prop and not the badge's content: the glass draws it, and a snippet has no text to read.

```svelte
<GlassBadge label="New" />
<GlassBadge count={unread} max={99} hideZero announce aria-label={`${unread} unread messages`} color="#ef4444" />
<GlassBadge variant="dot" aria-label="Online" />
```

Props: `variant`, `label`, `count`, `max` (default 99: over it, "99+"), `hideZero` (hides it at 0), `speed`, `tint`, `dotColor`, `color`, `announce` (makes it a live region), `tier`.

## Markup

The components render the same markup on the server and the client; the glass is added after mount, so there is no tier in server-rendered HTML. MIT.
