# @skylence-ai/liquidglass-svelte

Svelte 5 binding for [liquidglass](https://github.com/skylence-org/liquidglass): a `<Glass>` div, a `<GlassButton>` and a `<GlassCard>` that draw themselves over an optional backdrop.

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

The backdrop is the element itself, here the variable of a `bind:this`: the glass is made when the element is set. `<Glass interactive>` swells under the mouse and lights up under a press, as Liquid Glass UI's buttons do (webgl2 tier); with `pull` too, a held pointer drags it a little way, stretched, and it swings back. The glass sets `data-glass-tone` to `light` or `dark`, so its text can follow: `class="data-[glass-tone=dark]:text-white"`. `<Glass material="tinted">` is glass in its own background colour, with no backdrop.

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

The components render the same markup on the server and the client; the glass is added after mount, so there is no tier in server-rendered HTML. MIT.
