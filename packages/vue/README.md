# @skylence-ai/liquidglass-vue

Vue binding for [liquidglass](https://github.com/skylence-org/liquidglass): a `<Glass>` div, a `<GlassButton>` and a `<GlassCard>` that draw themselves over an optional backdrop, and the form controls: `<GlassSwitch>`, `<GlassSlider>`, `<GlassCheckbox>`, `<GlassInput>`, `<GlassTabs>`, `<GlassCounter>` and `<GlassBadge>`. It needs Vue 3.5 or later.

```sh
npm install @skylence-ai/liquidglass-vue
```

```vue
<script setup lang="ts">
import '@skylence-ai/liquidglass-vue/glass.css'
import { Glass } from '@skylence-ai/liquidglass-vue'
import { useTemplateRef } from 'vue'

const image = useTemplateRef<HTMLImageElement>('image')
</script>

<template>
  <div class="relative">
    <img ref="image" src="/hero.jpg" alt="" />
    <Glass :backdrop="image" class="absolute inset-x-8 bottom-8 h-20 rounded-full" />
  </div>
</template>
```

`<Glass interactive>` swells under the mouse and lights up under a press, as Liquid Glass UI's buttons do (webgl2 tier); with `pull` too, a held pointer drags it a little way, stretched, and it swings back. The glass sets `data-glass-tone` to `light` or `dark`, so its text can follow: `class="data-[glass-tone=dark]:text-white"`. `<Glass material="tinted">` is glass in its own background colour, with no backdrop.

`<GlassButton>` is a real `<button type="button">` that is the glass, interactive by default, after Liquid Glass UI's GlassButton. Its sizes and its look before the glass draws come from `glass.css`, so it needs no Tailwind; your own classes override them. Its text follows the glass's tone by itself. The label is the default slot and the icon is the `icon` slot.

```vue
<GlassButton :backdrop="image" size="xl" :tint="0" icon-position="start" @click="play">
  <template #icon><PlayIcon /></template>
  Play
</GlassButton>
```

Tinted, it needs no backdrop: the glass is the button's own background colour.

```vue
<GlassButton material="tinted" class="bg-blue-500 text-white">Save</GlassButton>
```

Props: `size` (`sm`, `md`, `lg`, `xl`: 32 to 64 px high, default `md`), `iconPosition` (`start` or `end`, default `end`), `material` (`clear` or `tinted`, default `clear`), `backdrop`, `interactive` (default true), `pull` (hold and drag: it follows the pointer a little way, stretches along the pull and swings back when let go; default true, as theirs), `tint`, `refraction`, `tier`, `live`; everything else (`class`, `style`, `disabled`, `type`, listeners) goes to the `<button>`.

`<GlassCard>` is a `<div data-glass-card>` your content sits on, after Liquid Glass UI's GlassCard: it frosts and tints what lies behind it (`backdrop`) and its rim pulls it in; `material="tinted"` is the card's own background colour. It stays still under the pointer; a press only lights it. Props: `material`, `tint` (default 0.85, 0.62 on a dark page), `blur` (the frost, default 3 px), `live`, `optics` (lines along the rim, frost mix, bend, saturation), `backdrop`, `tier`; everything else goes to the `<div>`. Size and padding are yours. The content is the default slot.

```vue
<GlassCard :backdrop="image" class="w-64 p-5">Istanbul, 16°</GlassCard>
```

## Form controls

Each of these is a native element inside its glass, so focus, the keys, labels and forms are the browser's. Use them with `v-model` on the prop that holds the value, with that prop and its event, or on their own with a `default…` prop. `class` and `style` go to the outside of the control and every other attribute and listener to its `<input>`, which a template ref has as `ref.value.input`.

### GlassSwitch

A real `<input type="checkbox" role="switch">` inside a glass track.

```vue
<label><GlassSwitch v-model:checked="wifi" name="wifi" /> Wi-Fi</label>
```

Props: `checked` (with `@checked-change` or `v-model:checked`), `defaultChecked`, `size` (`sm`, `md`, `lg`: 22 to 36 px high, default `md`), `color` (a hex, rgb() or named colour), `lensScale`, `refraction`, `knobBounce`, `pressSpeed`, `pressBounce`, `tier`.

### GlassSlider

A real `<input type="range">` inside a glass track. `label` (a prop or a slot) and `showValue` add a row above it: the label, and the value on rolling drums.

```vue
<GlassSlider v-model:value="volume" label="Volume" show-value name="volume" />
```

Props: `value` (with `@value-change` or `v-model:value`), `defaultValue`, `label`, `showValue`, `size` (`sm`, `md`, `lg`, `xl`: 8 to 26 px high, default `md`), `color`, `restFrost`, `lensScale`, `refraction`, `pressSpeed`, `pressBounce`, `tier`. `min`, `max` and `step` are the input's.

### GlassCheckbox

A real `<input type="checkbox">` covering a box under a glass cap.

```vue
<label><GlassCheckbox v-model:checked="remember" name="remember" /> Remember me</label>
```

Props: `checked` (with `@checked-change` or `v-model:checked`), `defaultChecked`, `size` (`sm`, `md`, `lg`: 18 to 28 px, default `md`), `shape` (`rounded` or `circle`), `color`, `swell`, `pressSpeed`, `pressBounce`, `tier`.

### GlassInput and GlassInputError

A real `<input>` in a pill of glass. The `start` and `end` slots stand before and after the text, and pressing them focuses it.

```vue
<form>
  <GlassInput v-model:value="email" type="email" name="email" required aria-label="Email">
    <template #start><MailIcon /></template>
  </GlassInput>
  <GlassInputError match="valueMissing">Enter your email.</GlassInputError>
</form>
```

Props: `value` (with `@value-change` or `v-model:value`), `defaultValue`, `size` (`sm`, `md`, `lg`: 32 to 48 px high, default `md`), `clearable` (default true), `clearLabel` (default `Clear`: say it in your page's language), `shake`, `tint`, `blur`, `optics`, `backdrop`, `live`, `tier`, `inputClass`. The field is 18rem wide until a class or a style says otherwise.

`<GlassInputError>` goes right after the field, in the same parent, and takes no room there. `match` says which problem it is the message for: a validity flag, `true` for an error of your own (`aria-invalid` on the input), or none for any. `hideAfter` is how long the pill stays in ms (default 2000, `0` keeps it while the value is wrong), and `@shown-change` hears it come and go.

### GlassTabs

A tab list whose selected tab is a pill that slides to the chosen one as a lens. It has one tab stop, and the arrow keys, Home and End move between the tabs. The panels go in the default slot, a `<GlassTabPanel>` for each tab that has one.

```vue
<GlassTabs
  v-model:value="range"
  aria-label="Range"
  :options="[
    { value: 'day', label: 'Day' },
    { value: 'week', label: 'Week' },
  ]"
>
  <template #icon="{ option }"><RangeIcon :name="option.value" /></template>
  <GlassTabPanel value="day">…</GlassTabPanel>
  <GlassTabPanel value="week">…</GlassTabPanel>
</GlassTabs>
```

Props: `options` (`value`, `label`, `disabled`, `aria-label`), `value` (with `@value-change` or `v-model:value`; `null` selects none), `defaultValue`, `orientation`, `activation` (`automatic`, or `manual`: Enter or Space selects), `name` (submits the value with a form), `size` (`sm`, `md`, `lg`), `tier`. The `icon` and `label` slots get the `option`. Attributes go to the tab list.

### GlassCounter

A number whose digits roll to each new `value`. It is no glass, so it is the same with WebGL2 off. The number is on the page before any script has run and is read out as one text.

```vue
<GlassCounter :value="visitors" locales="en-US" :format="{ maximumFractionDigits: 0 }" />
```

Props: `value`, `follow` (the drums turn the way the value went; without it, always onward), `locales` and `format` (as `Intl.NumberFormat` takes them). Pass `locales` for the same text on the server and in the browser.

### GlassBadge

A `label` (the default slot's text, or the prop) that flows through the badge, a `count` or a `dot`. Its text is in the page for assistive technology.

```vue
<GlassBadge>New</GlassBadge>
<GlassBadge :count="unread" :max="99" hide-zero announce :aria-label="`${unread} unread messages`" color="#ef4444" />
<GlassBadge variant="dot" aria-label="Online" />
```

Props: `variant`, `label`, `count`, `max` (default 99: over it, "99+"), `hideZero` (hides it at 0), `speed`, `tint`, `dotColor`, `color`, `announce` (makes it a live region), `tier`.

## The backdrop

`backdrop` is an image or canvas element, or a ref to one. `<Glass>`, `<GlassButton>` and `<GlassCard>` also take a CSS selector, as Liquid Glass UI's components do: `backdrop="body"` refracts what the page holds behind the glass, in the closest ancestor that matches. In a template, `:backdrop="image"` passes the element once it is mounted, and the glass is made again when it arrives. A ref passed whole (from `h()` or a render function) is read after mounting.

For glass on an element of your own, such as a router link, use `useGlass(target, options)` and give the element `data-glass` and `data-glass-button` (and `data-glass-material="tinted"` for tinted glass's first paint). `target` is a template ref, an element or a getter; `options` is an object (plain, reactive or a ref) or a getter, so the glass is made again when an option changes.

```vue
<script setup lang="ts">
import { useGlass } from '@skylence-ai/liquidglass-vue'
import { useTemplateRef } from 'vue'

const link = useTemplateRef<HTMLAnchorElement>('link')
useGlass(link, { interactive: true })
</script>

<template>
  <a ref="link" href="/docs" data-glass data-glass-button data-glass-size="lg">Read the docs</a>
</template>
```

The components render the same markup on the server and the client, the same markup as the React package's; the glass is added after mounting, never while rendering. MIT.
