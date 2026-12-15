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
```

Any element with `data-glass` gets the material from the stylesheet alone, before any script runs. See the [repository](https://github.com/skylence-org/liquidglass) for the details. MIT; see NOTICE for the code ported from Liquid Glass UI and Glisse.
