# @skylence-ai/liquidglass-vue

Vue binding for [liquidglass](https://github.com/skylence-org/liquidglass): a `<Glass>` div, a `<GlassButton>` and a `<GlassCard>` that draw themselves over an optional backdrop. It needs Vue 3.5 or later.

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

`backdrop` is an image or canvas element, or a ref to one. In a template, `:backdrop="image"` passes the element once it is mounted, and the glass is made again when it arrives. A ref passed whole (from `h()` or a render function) is read after mounting.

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

Both components render the same markup on the server and the client, the same markup as the React package's; the glass is added after mounting, never while rendering. MIT.
