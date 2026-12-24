# @skylence-ai/liquidglass-angular

Angular binding for [liquidglass](https://github.com/skylence-org/liquidglass): glass blocks, buttons, cards, form controls, dialogs, menus, popovers, toasts, an accordion and a search field that draw themselves over an optional backdrop. Standalone components and signal inputs, for Angular 22 and later. It needs `@angular/forms` beside `@angular/core` and `@angular/common`: the form controls work with it.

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

There are three ways to hold the value. Bind it two ways (`[(checked)]`, `[(value)]`), and it is yours: a change you do not take is put back. Leave it to the control, with a `default…` input for where it starts. Or give it to Angular's forms: GlassSwitch, GlassCheckbox, GlassSlider, GlassInput, [GlassSelect](#glassselect) and [GlassDateReel](#glassdatereel) take `formControl`, `formControlName` and `ngModel`.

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

Inputs: `options` (`value`, `label`, `icon`, `disabled`, `aria-label`; a label is a text or a template, an icon a template), `value` (`null` selects none), `defaultValue`, `orientation` (`horizontal` or `vertical`; left out, as the tabs lie on the page), `activation` (`automatic`, or `manual`: Enter or Space selects), `name` (submits the value with a form), `size` (`sm`, `md`, `lg`), `tier`. Output: `valueChange`.

### GlassTabBar

A tab bar of glass: icons over labels, whose selected tab is a pill. A press lifts the pill into a lens that follows the pointer along the bar and settles on the tab it is let go over, and the bar stretches after a pointer that leaves it. It is a tab list like `GlassTabs`, with one tab stop, the arrow keys, Home and End. The panels are elements before it, each told which bar it belongs to.

```html
<ng-template #home
  ><svg><!-- your icon --></svg></ng-template
>
<ng-template #find
  ><svg><!-- your icon --></svg></ng-template
>
<div lgGlassTabBarPanel [bar]="bar" value="home">…</div>
<div lgGlassTabBarPanel [bar]="bar" value="search">…</div>
<div
  lgGlassTabBar
  #bar
  [(value)]="place"
  aria-label="Main"
  [backdrop]="photo"
  [items]="[{ value: 'home', label: 'Home', icon: home }, { value: 'search', label: 'Search', icon: find }]"
></div>
```

Give it a `backdrop` to draw the glass and the lens. Without one, without WebGL2 and under reduced motion the pill moves to the chosen tab without a lens.

Inputs: `items` (`value`, `label`, `icon`, `disabled`; a label is a text or a template, an icon a template), `value` (`null` selects none), `defaultValue`, `activation` (`automatic`, or `manual`: Enter or Space selects), `name` (submits the value with a form), `backdrop`, `tint`, `live`, `tier`. Output: `valueChange`. Restyle it with `--glass-tab-bar-accent`, `--glass-tab-bar-ink`, `--glass-tab-bar-pill` and `--glass-tab-bar-ring`.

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

## Composites

These are made of parts. The root holds the state and each part goes on a plain element inside it, the element React's part would render. A root with no element of its own (a dialog, the toaster) goes on an `<ng-container>`. The state is yours with a two-way binding (`[(value)]`, `[(open)]`, `[(expanded)]`), or the root's own with a `default…` input.

An `action` is a function you bind (`[action]="save"`), not an event, because the component waits for the promise it returns. It is called without its class, so write it as an arrow function: `save = () => this.api.save()`.

### GlassAccordion

Pills that each grow into a card, or (`variant="tiles"`) a block of tiles that part to let one open. Each trigger is a `<button>` that the component puts in your `<h3>`.

```html
<div lgGlassAccordion [defaultValue]="['salah']" [backdrop]="image">
  <span lgGlassAccordionPrevious></span>
  <span lgGlassAccordionNext></span>
  <div lgGlassAccordionList>
    <div lgGlassAccordionItem value="salah">
      <h3 lgGlassAccordionTrigger>Salah</h3>
      <div lgGlassAccordionContent>Five prayers a day.</div>
    </div>
  </div>
  <span lgGlassAccordionClose></span>
</div>
```

`lgGlassAccordionPrevious`, `lgGlassAccordionNext` and `lgGlassAccordionClose` hold glass buttons that show while a card is open. Your class and style on the `<span>` place them, `aria-label` names them, and what you put inside replaces the icon. `lgGlassAccordionItem` takes `value` and `disabled`. The tiles need no `lgGlassAccordionList`.

Inputs: `variant`, `multiple`, `collapsible` (default true), `value` (an array), `defaultValue`, `bounce`, `tempo`, `tint`, `blur`, `optics`, `backdrop`, `live`, `tier`. Output: `valueChange`.

### GlassToaster and toast

`lgGlassToaster` is the stack, placed once near the root of the app. It renders nothing there: the stack stands in the top layer. `toast()` shows a toast from anywhere, a component or not.

```html
<ng-container lgGlassToaster side="bottom" align="center" [labels]="{ close: 'Fermer' }" />
```

```ts
import { toast } from '@skylence-ai/liquidglass-angular'

toast('Event created')
toast.success({ title: 'Changes saved', description: 'Friday at 10:00' })
toast.promise(save(), { loading: 'Saving…', success: 'Saved', error: 'Could not save' })
```

`toast()` returns the toast's id, for `toast.update(id, …)` and `toast.dismiss(id)`. One asked for before there is a toaster is shown once there is. On the server `toast()` does nothing: call it in the browser.

Inputs: `side`, `align`, `offset`, `maxVisible`, `duration`, `expanded`, `defaultExpanded`, `container`, `title`, `labels`, `shortcut`, `gather` (default true: the page leans in towards a toast as it arrives), `tint`, `blur`, `optics`, `backdrop`, `live`, `tier`. Output: `expandedChange`. The toasts that are showing stay when an input changes, except for `container`, which is another stack.

### GlassActionButton

A `<button>` that runs `action` and shows how it went. Return a promise and it stays pending until that settles. A rejection returns it to idle with `errorLabel` and comes out of `actionError`.

```html
<button lgGlassActionButton label="Save" [action]="save" pendingLabel="Saving" successLabel="Saved"></button>
```

The label is an input, as the badge's is: the glass writes it letter by letter. A child with the `lgIcon` attribute replaces the arrow at rest.

Inputs: `label`, `action`, `size` (`sm`, `md`, `lg`: 32 to 48 px high, default `md`), `type` (default `button`), `pendingLabel`, `successLabel`, `errorLabel`, `resetAfter` (ms), `resetKey` (a new one cuts off a running action and returns to idle), `sweep` (`true`, or `{ change, from, colors, tune }`: the page turns behind a band on a success, and what `change` writes to a signal is on the page by the time the band shows it), `refraction`, `bevel`, `tint`, `material`, `backdrop` (also a selector), `live`, `pull`, `tier`. Output: `actionError`.

### GlassButtonGroup

Buttons joined in one body of glass, with one tab stop.

```html
<div lgGlassButtonGroup selection="single" [(value)]="align" aria-label="Alignment">
  <button lgGlassButtonGroupItem value="left" aria-label="Left">
    <svg><!-- your icon --></svg>
  </button>
  <span lgGlassButtonGroupSeparator></span>
  <button lgGlassButtonGroupItem value="right" reveal="Right">
    <svg><!-- your icon --></svg>
  </button>
</div>
```

Inputs: `selection` (`none`, `single`, `multiple`), `value` (an array of item values), `defaultValue`, `size` (`sm`, `md`, `lg`, default `md`), `orientation`, `loop`, `disabled`, `tempo` (marked on the group, for your own CSS), and the glass options (`material`, default `tinted`, `refraction`, `bevel`, `tint`, `backdrop`, `live`, `interactive`, `pull`, `tier`). Output: `valueChange`. An item takes `value` and `reveal`, a word that opens beside its icon. `lgGlassButtonGroupText` on a `<span>` is text between the buttons. A group that holds other groups is a frame: it has no body of its own, only space between them.

### GlassDialog

A native `<dialog>` with a pane of card glass.

```html
<ng-container lgGlassDialog>
  <button lgGlassButton lgGlassDialogTrigger>Rename</button>
  <dialog lgGlassDialogContent>
    <h2 lgGlassDialogTitle>Rename Board</h2>
    <p lgGlassDialogDescription>Everyone on the team will see the new name.</p>
    <div lgGlassDialogFooter>
      <button lgGlassDialogClose>Cancel</button>
      <button lgGlassDialogClose variant="solid" [action]="save">Save</button>
    </div>
  </dialog>
</ng-container>
```

`lgGlassDialog` takes `open`, `defaultOpen`, `modal` (`true`, `false` or `'trap-focus'`) and `alert`. `openChange` gives the new `open`, and `openChangeDetails` gives `{ open, reason, returnValue }`. When a router that keeps its pages (`RouteReuseStrategy`) puts the page away, a dialog that keeps its own state shuts and says so, with the reason `hidden`; one you hold open with `open` is told nothing and is shown again when the page is back. Escape closes it, and so does Command-Period on a Mac. `lgGlassDialogTrigger` goes beside `lgGlassButton`, or on a button of your own without it.

`lgGlassDialogContent` takes `dim` (0 to 1), `tint`, `blur`, `optics`, `backdrop`, `live`, `tier`, `inline`, `closeOnEscape` and `closeOnOutsidePress`; its width is a class of yours. With `[modal]="false"` it is moved to the body while it is open. `lgGlassDialogClose` takes `variant` (`quiet`, `solid`, `destructive`), `value` (the `returnValue`) and `action`, whose promise keeps the dialog open until it settles; `$event.preventDefault()` in your `(click)` keeps it open too. `lgGlassDialogIcon` on a `<div>` stands over the title, and `stack` on the footer puts the buttons under each other.

### GlassSearch

A search field that looks in several layers at once and grows over its results: a combobox on a native `<input>`.

```html
<ng-template #person
  ><svg><!-- your icon --></svg></ng-template
>
<ng-template #doc
  ><svg><!-- your icon --></svg></ng-template
>
<div
  lgGlassSearch
  label="Search"
  [layers]="[
    { value: 'people', label: 'People', icon: person, items: people() },
    { value: 'docs', label: 'Docs', icon: doc, search: findDocs },
  ]"
  [action]="open"
></div>
```

A layer has `items`, or a `search(query, signal)` that returns them, now or as a promise. The `icon` of a layer, or of one of its items, is a template, since it stands in several places at once. `action` is given the item and its layer, and a promise it returns keeps the text until it settles. It is a search box and not a form field, so it takes no `formControl`: its text is `[(query)]`.

Inputs: `layers`, `label`, `placeholder`, `name`, `disabled`, `action`, `query`, `defaultQuery`, `layer` (`null` is every layer), `defaultLayer`, `layersAfter` (ms at rest before the layers come out, default 2000), `arrive`, `empty` (a text or a template for when nothing matches), `status` (what a screen reader is told of the results, given how many there are; default `No results`, `1 result`, `2 results`), `limit` (default 50), `tempo`, `material`, `tint`, `blur`, `optics`, `backdrop` (also a selector), `tier`. Outputs: `queryChange`, `layerChange`.

## Popups, reels and slides

A popover, a menu and a dropdown menu each have a root on an `<ng-container>` that holds whether they are open: `open` (`[(open)]`) or `defaultOpen`, and `tempo` (see [Tempo](#tempo)). `openChange` gives the new `open`, and `openChangeDetails` gives `{ open, reason }`. One that keeps its own state shuts when a router puts its page away and keeps it, with the reason `hidden`. The trigger goes beside `lgGlassButton`, or on a button of your own without it. The content is a card of glass in the browser's top layer, placed against the trigger and flipped when there is no room. Escape closes it, and so does Command-Period on a Mac. It takes `side`, `align`, `sideOffset`, `alignOffset`, `closeOnEscape`, `closeOnOutsidePress` (`false` also keeps it open when focus moves on), `tint`, `blur`, `optics`, `backdrop`, `live` and `tier`. Do not make the content itself a scroll box: put one inside it.

### GlassPopover

```html
<ng-container lgGlassPopover>
  <button lgGlassButton lgGlassPopoverTrigger>Remind me</button>
  <div lgGlassPopoverContent>
    <h2 lgGlassPopoverTitle>Remind me</h2>
    <p lgGlassPopoverDescription>About this message.</p>
    <button lgGlassPopoverClose variant="solid" (click)="remind(60)">In an hour</button>
  </div>
</ng-container>
```

The content is 18rem wide until a class or a style says otherwise, and `over` (`edge` or `center`) lays it over the trigger. `lgGlassPopoverClose` takes `variant` (`quiet` or `solid`); your `(click)` runs first, and `$event.preventDefault()` in it keeps the popover open.

### GlassMenu

The items take focus one at a time: the arrow keys, Home, End, or typing the start of a word.

```html
<ng-container lgGlassMenu>
  <button lgGlassButton lgGlassMenuTrigger>View</button>
  <div lgGlassMenuContent>
    <button lgGlassMenuItem (itemSelect)="copy()">Copy <span lgGlassMenuShortcut>⌘C</span></button>
    <button lgGlassMenuCheckboxItem [(checked)]="grid">Grid</button>
    <div lgGlassMenuSeparator></div>
    <div lgGlassMenuGroup>
      <div lgGlassMenuLabel>Align</div>
      <div lgGlassMenuRadioGroup [(value)]="align">
        <button lgGlassMenuRadioItem value="left">Left</button>
        <button lgGlassMenuRadioItem value="right">Right</button>
      </div>
    </div>
    <div lgGlassMenuSub>
      <button lgGlassMenuSubTrigger>Share</button>
      <div lgGlassMenuSubContent>
        <button lgGlassMenuItem>Mail</button>
      </div>
    </div>
    <button lgGlassMenuItem destructive>Delete</button>
  </div>
</ng-container>
```

A chosen item says so with `itemSelect` and the menu closes; `$event.preventDefault()` keeps it open. An item takes `value` (told as `$event.detail.value`), `disabled` and `destructive`. A checkbox item has `checked`, `defaultChecked` and `checkedChange`, a radio group `value`, `defaultValue` and `valueChange`. A press on either leaves the menu open, unless the item has `data-close-on-select`. `lgGlassMenuContent` also takes `loop` (default true).

### GlassDropdownMenu

The same menu, centred on its button and 12 px clear of it. `over="edge"` or `over="center"` on `lgGlassDropdownMenu` lays it over the button.

```html
<ng-container lgGlassDropdownMenu>
  <button lgGlassButton lgGlassDropdownMenuTrigger>Options</button>
  <div lgGlassDropdownMenuContent>
    <button lgGlassDropdownMenuItem (itemSelect)="rename()">Rename</button>
    <div lgGlassDropdownMenuSeparator></div>
    <button lgGlassDropdownMenuItem destructive (itemSelect)="remove()">Delete</button>
  </div>
</ng-container>
```

### GlassSelect

A native `<select>` with a glass button and list in front of it, so the form, the label, `required` and `disabled` are the browser's. It takes `formControl`, `formControlName` and `ngModel`.

```html
<div
  lgGlassSelect
  [(value)]="role"
  label="Role"
  placeholder="Pick a role"
  name="role"
  [options]="[
    { value: 'admin', label: 'Admin' },
    { label: 'Guests', options: [{ value: 'guest', label: 'Guest' }] },
  ]"
></div>
```

Inputs: `options` (`value`, `label`, `disabled`, `group`, or groups of them), `label` (a text or a template), `value`, `defaultValue`, `placeholder`, `search`, `empty`, `status`, `name`, `required`, `disabled`, `sideOffset` (default 12), `tempo`, `tint`, `blur`, `backdrop`, `live`, `tier`. Outputs: `valueChange`, `openChange` (the list opened or closed). `nativeSelect` on the component is the `<select>`, as an `ElementRef`.

For a long list, give an option a `group`: the options with the same one stand together under its name, as an `<optgroup>` in the native select. `search` puts a field over the list that narrows it as you type, by an option's label or its group's name, whatever the case and accents; its text is the field's placeholder and its name. `empty` shows when nothing matches (default `No results`), and `status` is what a screen reader is told, given how many match (`[status]="found"`; default `empty`, `1 result`, `2 results`). `status` is called bare: give it an arrow function.

### GlassDateReel

Date and time on reels that turn, each with a number input over it. It is no glass, so it is the same with WebGL2 off. The reels are made in the browser: the server's markup does not depend on the date or the language. It takes `formControl`, `formControlName` and `ngModel`.

```html
<div lgGlassDateReel aria-label="Send at" [(value)]="when" min="2026-01-01" name="when"></div>
```

Inputs: `mode` (`datetime`, `date`, `time`), `value` and `defaultValue` (an ISO text: `2026-12-10T09:00`, `2026-12-10` or `09:00`; `null` is no value yet), `min`, `max`, `hourCycle` (12 or 24), `locale`, `minuteStep` (1, 5, 10, 15 or 30), `intro` (default true), `disabled`, `readOnly`, `name`, `form`. Output: `valueChange`.

### GlassSlideToConfirm

A track whose thumb is dragged to the end to run one deliberate action. A native range input inside it takes the focus and the keys.

```html
<div lgGlassSlideToConfirm label="Slide to send $240" [confirm]="send" pendingLabel="Sending" successLabel="Sent"></div>
```

`confirm` is a function you bind, as `action` is: return a promise and the track stays pending until it settles. A rejection springs the thumb back and comes out of `confirmError`. The label is an input, because the glass writes it.

Inputs: `label`, `confirm`, `pendingLabel`, `successLabel`, `errorLabel`, `threshold` (default 0.9), `resetAfter` (ms), `hint`, `shimmer`, `icon` (a template, read once as the slide is made), `size` (`sm`, `md`, `lg`, `xl`: 40 to 96 px high, default `md`), `color`, `ink`, `fill`, `mirror` (the held thumb's rim mirrors the page around the track), `disabled`, `tier`. Output: `confirmError`.

## Tempo

`setGlassTempo('quick')` plays every motion of the page in less time, and `setGlassTempo('default')` goes back. A component's own `tempo` input is over the page's. `injectGlassTempo()` gives the page's tempo as a signal, for a motion of your own. Call it where `inject()` works, such as a field of a component:

```ts
import { injectGlassTempo, setGlassTempo } from '@skylence-ai/liquidglass-angular'

readonly tempo = injectGlassTempo()
```

On the server and until the component has rendered it reads `default`, so the two render the same markup. `glassTempo()` reads the page's tempo once.

## On the server

The server renders the same markup the browser does: the glass is added after rendering, in the browser only, so hydration finds the button as the server left it. A dialog with `[modal]="false"` is in that markup too, closed. MIT.
