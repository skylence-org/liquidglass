# @skylence-ai/liquidglass-react

React binding for [liquidglass](https://github.com/skylence-org/liquidglass): a `<Glass>` div that draws itself over an optional backdrop.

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

It renders the same markup on the server and the client; the glass is added after hydration. MIT.
