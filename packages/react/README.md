# @skylence-ai/liquidglass-react

React binding for [liquidglass](https://github.com/skylence-org/liquidglass): a `<Glass>` div and a `<GlassButton>` that draw themselves over an optional backdrop.

```sh
npm install @skylence-ai/liquidglass-react
```

```tsx
import '@skylence-ai/liquidglass-react/glass.css'
import { Glass } from '@skylence-ai/liquidglass-react'

function Hero() {
  const image = useRef<HTMLImageElement>(null)
  return (
    <div className="relative">
      <img ref={image} src="/hero.jpg" alt="" />
      <Glass backdrop={image} className="absolute inset-x-8 bottom-8 h-20 rounded-full" />
    </div>
  )
}
```

`<Glass interactive>` swells under the mouse and lights up under a press, as Liquid Glass UI's buttons do (webgl2 tier). The glass sets `data-glass-tone` to `light` or `dark`, so its text can follow: `className="data-[glass-tone=dark]:text-white"`.

`<GlassButton>` is a real `<button type="button">` that is the glass, interactive by default, after Liquid Glass UI's GlassButton. Its sizes and its look before the glass draws come from `glass.css`, so it needs no Tailwind; your own classes override them. Its text follows the glass's tone by itself.

```tsx
<GlassButton backdrop={image} size="xl" tint={0} icon={<PlayIcon />} iconPosition="start" onClick={play}>
  Play
</GlassButton>
```

Props: `size` (`sm`, `md`, `lg`, `xl`: 32 to 64 px high, default `md`), `icon`, `iconPosition` (`start` or `end`, default `end`), `backdrop`, `interactive` (default true), `tint`, `refraction`, `tier`, `live`; everything else goes to the `<button>`. For glass on an element of your own, such as a router link, use `useGlass(ref, options)` and give the element `data-glass` and `data-glass-button`.

Both render the same markup on the server and the client; the glass is added after hydration, and the package entry is marked `'use client'`. MIT.
