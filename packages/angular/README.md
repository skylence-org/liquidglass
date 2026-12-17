# @skylence-ai/liquidglass-angular

Angular binding for [liquidglass](https://github.com/skylence-org/liquidglass): an `<lg-glass>` block, a `<button lgGlassButton>` and a `<div lgGlassCard>` that draw themselves over an optional backdrop. Standalone components and signal inputs, for Angular 22 and later.

```sh
npm install @skylence-ai/liquidglass-angular
```

Add `@skylence-ai/liquidglass-angular/glass.css` to your global styles (the `styles` of `angular.json`, or an `@import` in `styles.css`), then import the components where you use them:

```ts
import { Component } from '@angular/core'
import { Glass } from '@skylence-ai/liquidglass-angular'

@Component({
  selector: 'app-hero',
  imports: [Glass],
  template: `
    <div class="relative">
      <img #image src="/hero.jpg" alt="" />
      <lg-glass [backdrop]="image" class="absolute inset-x-8 bottom-8 h-20 rounded-full" />
    </div>
  `,
})
export class Hero {}
```

`<lg-glass>` is a block element with `data-glass`. `<lg-glass [interactive]="true">` swells under the mouse and lights up under a press, as Liquid Glass UI's buttons do (webgl2 tier); with `pull` too, a held pointer drags it a little way, stretched, and it swings back. The glass sets `data-glass-tone` to `light` or `dark`, so its text can follow: `class="data-[glass-tone=dark]:text-white"`. `<lg-glass material="tinted">` is glass in its own background colour, with no backdrop.

`GlassButton` goes on a real `<button>`, which becomes the glass: type `button` unless you give it another, interactive by default, after Liquid Glass UI's GlassButton. Its attributes, classes and events stay yours, as on any button. Its sizes and its look before the glass draws come from `glass.css`, so it needs no Tailwind; your own classes override them. Its text follows the glass's tone by itself. An icon is a child with the `lgIcon` attribute.

```html
<button lgGlassButton [backdrop]="image" size="xl" [tint]="0" iconPosition="start" (click)="play()">
  <svg lgIcon><!-- your icon --></svg>
  Play
</button>
```

Tinted, it needs no backdrop: the glass is the button's own background colour.

```html
<button lgGlassButton material="tinted" class="bg-blue-500 text-white">Save</button>
```

Inputs: `size` (`sm`, `md`, `lg`, `xl`: 32 to 64 px high, default `md`), `iconPosition` (`start` or `end`, default `end`), `material` (`clear` or `tinted`, default `clear`), `backdrop`, `interactive` (default true), `pull` (hold and drag: it follows the pointer a little way, stretches along the pull and swings back when let go; default true, as theirs), `tint`, `refraction`, `tier`, `live`, `type` (default `button`). A backdrop is an `<img>` or `<canvas>`: a template reference to one, the element itself or an `ElementRef` to it. For glass on an element of your own, such as a router link, put the `lgGlass` directive on it (`GlassDirective`, with the same inputs) and give the element `data-glass` and `data-glass-button` (and `data-glass-material="tinted"` for tinted glass's first paint).

Attributes you write plainly stay on the element as they are: `size="xl"` sets the size and also leaves a `size="xl"` attribute (so do `iconPosition` and `material`), which the React button never has. Bind them for React's exact markup: `[size]="'xl'"`, `[iconPosition]="'start'"`, `[material]="'tinted'"`. The `lgGlassButton` attribute stays either way.

To reach the element, give it a template reference and read it with `viewChild` and `ElementRef`: `<button lgGlassButton #play>` and `readonly play = viewChild('play', { read: ElementRef })`, then `this.play()?.nativeElement` is the button (for `<lg-glass #card>`, the glass).

`GlassCard` goes on a real `<div>`, which becomes the card glass, after Liquid Glass UI's GlassCard: it frosts and tints what lies behind it (`backdrop`) and its rim pulls it in; `material="tinted"` is the card's own background colour. It stays still under the pointer; a press only lights it. Inputs: `material`, `tint` (default 0.85, 0.62 on a dark page), `blur` (the frost, default 3 px), `live`, `optics` (lines along the rim, frost mix, bend, saturation), `backdrop`, `tier`; its attributes, classes, style and events stay on the `<div>`. Size and padding are yours. As with the button, bind the inputs (`[tint]="0.3"`): a plain attribute stays on the element as you wrote it.

```html
<div lgGlassCard [backdrop]="image" class="w-64 p-5">Istanbul, 16°</div>
```

The server renders the same markup the browser does: the glass is added after rendering, in the browser only, so hydration finds the button as the server left it. MIT.
