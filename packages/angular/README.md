# @skylence-ai/liquidglass-angular

Angular binding for [liquidglass](https://github.com/skylence-org/liquidglass): glass blocks, buttons, cards and form controls that draw themselves over an optional backdrop. Standalone components and signal inputs, for Angular 22 and later. It needs `@angular/forms` beside `@angular/core` and `@angular/common`: the form controls work with it.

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

Inputs: `size` (`sm`, `md`, `lg`, `xl`: 32 to 64 px high, default `md`), `iconPosition` (`start` or `end`, default `end`), `material` (`clear` or `tinted`, default `clear`), `backdrop`, `interactive` (default true), `pull` (hold and drag: it follows the pointer a little way, stretches along the pull and swings back when let go; default true, as theirs), `tint`, `refraction`, `tier`, `live`, `type` (default `button`). A backdrop is an `<img>` or `<canvas>`: a template reference to one, the element itself or an `ElementRef` to it. A string is a CSS selector: the glass then draws from what the closest ancestor that matches holds behind it. For glass on an element of your own, such as a router link, put the `lgGlass` directive on it (`GlassDirective`, with the same inputs) and give the element `data-glass` and `data-glass-button` (and `data-glass-material="tinted"` for tinted glass's first paint).

Attributes you write plainly stay on the element as they are: `size="xl"` sets the size and also leaves a `size="xl"` attribute (so do `iconPosition` and `material`), which the React button never has. Bind them for React's exact markup: `[size]="'xl'"`, `[iconPosition]="'start'"`, `[material]="'tinted'"`. The `lgGlassButton` attribute stays either way.

To reach the element, give it a template reference and read it with `viewChild` and `ElementRef`: `<button lgGlassButton #play>` and `readonly play = viewChild('play', { read: ElementRef })`, then `this.play()?.nativeElement` is the button (for `<lg-glass #card>`, the glass).

`GlassCard` goes on a real `<div>`, which becomes the card glass, after Liquid Glass UI's GlassCard: it frosts and tints what lies behind it (`backdrop`) and its rim pulls it in; `material="tinted"` is the card's own background colour. It stays still under the pointer; a press only lights it. Inputs: `material`, `tint` (default 0.85, 0.62 on a dark page), `blur` (the frost, default 3 px), `live`, `optics` (lines along the rim, frost mix, bend, saturation), `backdrop`, `tier`; its attributes, classes, style and events stay on the `<div>`. Size and padding are yours. As with the button, bind the inputs (`[tint]="0.3"`): a plain attribute stays on the element as you wrote it.

```html
<div lgGlassCard [backdrop]="image" class="w-64 p-5">Istanbul, 16°</div>
```

## Form controls

Each of these goes on a plain element, a `<span>` or a `<div>`, and puts a native `<input>` inside it, so focus, the keys, labels and forms are the browser's. The markup is the React package's, with no element of Angular's own around it.

There are three ways to hold the value. Bind it two ways (`[(checked)]`, `[(value)]`), and it is yours: a change you do not take is put back. Leave it to the control, with a `default…` input for where it starts. Or give it to Angular's forms: GlassSwitch, GlassCheckbox, GlassSlider and GlassInput take `formControl`, `formControlName` and `ngModel`.

Class, style and listeners stay on the element you wrote. `id`, `name`, `disabled`, `required`, `title`, `tabindex`, `aria-label`, `aria-labelledby`, `aria-describedby` and `aria-invalid` are moved to the input, and `inputAttributes` takes any other by name: `[inputAttributes]="{ form: 'settings' }"`. The input's `input` and `change` events bubble, so `(change)` on the element hears them; `focus` and `blur` do not, so listen to `focusin` and `focusout`. `nativeInput` on the component is the input itself, as an `ElementRef`.

### GlassSwitch

A real `<input type="checkbox" role="switch">` inside a glass track.

```html
<label><span lgGlassSwitch [(checked)]="wifi" name="wifi"></span> Wi-Fi</label>
```

Inputs: `checked`, `defaultChecked`, `value`, `size` (`sm`, `md`, `lg`: 22 to 36 px high, default `md`), `color` (a hex, rgb() or named colour), `lensScale`, `refraction`, `knobBounce`, `pressSpeed`, `pressBounce`, `tier`. Output: `checkedChange`. A switch or a checkbox that must be on takes `Validators.requiredTrue` in a form: to Angular's `required`, off is a value like any other.

### GlassCheckbox

A real `<input type="checkbox">` covering a box under a glass cap.

```html
<label><span lgGlassCheckbox [(checked)]="remember" name="remember"></span> Remember me</label>
```

Inputs: `checked`, `defaultChecked`, `value`, `size` (`sm`, `md`, `lg`: 18 to 28 px, default `md`), `shape` (`rounded` or `circle`), `color`, `swell`, `pressSpeed`, `pressBounce`, `tier`. Output: `checkedChange`.

### GlassSlider

A real `<input type="range">` inside a glass track. `label` (a text or a template) and `showValue` add a row above it: the label, and the value on rolling drums.

```html
<div lgGlassSlider [(value)]="volume" label="Volume" showValue name="volume"></div>
```

Inputs: `value`, `defaultValue`, `min`, `max`, `step`, `label`, `showValue`, `size` (`sm`, `md`, `lg`, `xl`: 8 to 26 px high, default `md`), `color`, `restFrost`, `lensScale`, `refraction`, `pressSpeed`, `pressBounce`, `tier`. Output: `valueChange`.

### GlassInput and GlassInputError

A real `<input>` in a pill of glass. `start` and `end` (a text or a template) stand before and after the text, and pressing them focuses it.

```html
<ng-template #mail
  ><svg><!-- your icon --></svg></ng-template
>
<form>
  <div lgGlassInput [(value)]="email" type="email" name="email" required aria-label="Email" [start]="mail"></div>
  <div lgGlassInputError match="valueMissing">Enter your email.</div>
</form>
```

Inputs: `value`, `defaultValue`, `type`, `placeholder`, `autocomplete`, `inputmode`, `readonly`, `start`, `end`, `size` (`sm`, `md`, `lg`: 32 to 48 px high, default `md`), `clearable` (default true), `clearLabel` (default `Clear`: say it in your page's language), `shake`, `tint`, `blur`, `optics`, `backdrop`, `live`, `tier`, `inputClass`. Output: `valueChange`, always a text, also for `type="number"` and in a form. The field is 18rem wide until a class or a style says otherwise.

`lgGlassInputError` goes right after the field, in the same parent, and takes no room there. `match` says which problem it is the message for: a validity flag, `true` for an error of your own (`aria-invalid` on the input), or none for any. `hideAfter` is how long the pill stays in ms (default 2000, `0` keeps it while the value is wrong), and `shownChange` hears it come and go.

### GlassTabs

A tab list whose selected tab is a pill that slides to the chosen one as a lens. It has one tab stop, and the arrow keys, Home and End move between the tabs. The panels are elements after it, each told which tabs it belongs to.

```html
<ng-template #sun
  ><svg><!-- your icon --></svg></ng-template
>
<div
  lgGlassTabs
  #tabs
  [(value)]="range"
  aria-label="Range"
  [options]="[{ value: 'day', label: 'Day', icon: sun }, { value: 'week', label: 'Week' }]"
></div>
<div lgGlassTabPanel [tabs]="tabs" value="day">…</div>
<div lgGlassTabPanel [tabs]="tabs" value="week">…</div>
```

Inputs: `options` (`value`, `label`, `icon`, `disabled`, `aria-label`; a label is a text or a template, an icon a template), `value` (`null` selects none), `defaultValue`, `orientation`, `activation` (`automatic`, or `manual`: Enter or Space selects), `name` (submits the value with a form), `size` (`sm`, `md`, `lg`), `tier`. Output: `valueChange`.

### GlassCounter

A number whose digits roll to each new `value`. It is no glass, so it is the same with WebGL2 off. The number is on the page before any script has run and is read out as one text.

```html
<span lgGlassCounter [value]="visitors()" locales="en-US" [format]="{ maximumFractionDigits: 0 }"></span>
```

Inputs: `value`, `follow` (the drums turn the way the value went; without it, always onward), `locales` and `format` (as `Intl.NumberFormat` takes them). Pass `locales` for the same text on the server and in the browser.

### GlassBadge

A `label` that flows through the badge, a `count` or a `dot`. Its text is in the page for assistive technology. The label is an input and not the span's content: the glass draws it, so an element inside it would have nothing to show.

```html
<span lgGlassBadge label="New"></span>
<span
  lgGlassBadge
  [count]="unread()"
  max="99"
  hideZero
  announce
  [aria-label]="unread() + ' unread messages'"
  color="#ef4444"
></span>
<span lgGlassBadge variant="dot" aria-label="Online"></span>
```

Inputs: `variant`, `label`, `count`, `max` (default 99: over it, "99+"), `hideZero` (hides it at 0), `speed`, `tint`, `dotColor`, `announce` (a new count is read out), `aria-label`, `color`, `tier`.

## On the server

The server renders the same markup the browser does: the glass is added after rendering, in the browser only, so hydration finds the button as the server left it. MIT.
