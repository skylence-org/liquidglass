# @skylence-ai/liquidglass-solid

Solid binding for [liquidglass](https://github.com/skylence-org/liquidglass): a `<Glass>` div, a `<GlassButton>` and a `<GlassCard>` that draw themselves over an optional backdrop. It renders the same markup as the React package and takes the same props.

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

`backdrop` is an image or a canvas, or a function that returns one (a signal, or `() => image`). Passing `image` as above works because a component's props are read when the glass mounts, after the `<img>` has its ref.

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

The components render the same markup on the server and the client; the glass is added after hydration, because Solid runs effects on the client only. The package ships a browser build, a server build and, under the `solid` export condition, its source with the JSX kept, as Solid libraries do. MIT.
