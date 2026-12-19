# @skylence-ai/liquidglass-react

React binding for [liquidglass](https://github.com/skylence-org/liquidglass): a `<Glass>` div, a `<GlassButton>` and a `<GlassCard>` that draw themselves over an optional backdrop, a `<GlassSwitch>`, a `<GlassSlider>`, a `<GlassCheckbox>` and a `<GlassToaster>`.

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

`<Glass interactive>` swells under the mouse and lights up under a press, as Liquid Glass UI's buttons do (webgl2 tier); with `pull` too, a held pointer drags it a little way, stretched, and it swings back. The glass sets `data-glass-tone` to `light` or `dark`, so its text can follow: `className="data-[glass-tone=dark]:text-white"`. `<Glass material="tinted">` is glass in its own background colour, with no backdrop.

`<GlassButton>` is a real `<button type="button">` that is the glass, interactive by default, after Liquid Glass UI's GlassButton. Its sizes and its look before the glass draws come from `glass.css`, so it needs no Tailwind; your own classes override them. Its text follows the glass's tone by itself.

```tsx
<GlassButton backdrop={image} size="xl" tint={0} icon={<PlayIcon />} iconPosition="start" onClick={play}>
  Play
</GlassButton>
```

Tinted, it needs no backdrop: the glass is the button's own background colour.

```tsx
<GlassButton material="tinted" className="bg-blue-500 text-white">
  Save
</GlassButton>
```

Props: `size` (`sm`, `md`, `lg`, `xl`: 32 to 64 px high, default `md`), `icon`, `iconPosition` (`start` or `end`, default `end`), `material` (`clear` or `tinted`, default `clear`), `backdrop`, `interactive` (default true), `pull` (hold and drag: it follows the pointer a little way, stretches along the pull and swings back when let go; default true, as theirs), `tint`, `refraction`, `tier`, `live`; everything else goes to the `<button>`. For glass on an element of your own, such as a router link, use `useGlass(ref, options)` and give the element `data-glass` and `data-glass-button` (and `data-glass-material="tinted"` for tinted glass's first paint).

`<GlassCard>` is a `<div data-glass-card>` your content sits on, after Liquid Glass UI's GlassCard: it frosts and tints what lies behind it (`backdrop`) and its rim pulls it in; `material="tinted"` is the card's own background colour. It stays still under the pointer; a press only lights it. Props: `material`, `tint` (default 0.85, 0.62 on a dark page), `blur` (the frost, default 3 px), `live`, `optics` (lines along the rim, frost mix, bend, saturation), `backdrop`, `tier`; everything else goes to the `<div>`. Size and padding are yours.

```tsx
<GlassCard backdrop={image} className="w-64 p-5">
  Istanbul, 16°
</GlassCard>
```

`<GlassSwitch>` is Liquid Glass UI's Switch, a real `<input type="checkbox" role="switch">` inside a glass track. Use it controlled (`checked` with `onChange` or `onCheckedChange`) or not (`defaultChecked`); `name` and `value` submit with a form while it is on.

```tsx
<label className="flex items-center gap-3">
  <GlassSwitch checked={wifi} onCheckedChange={setWifi} name="wifi" />
  Wi-Fi
</label>
```

Props: `size` (`sm`, `md`, `lg`: 22 to 36 px high, default `md`), `color`, `lensScale`, `refraction`, `knobBounce`, `tier`, `onCheckedChange`; `className` and `style` go to the track, everything else to the `<input>`, `ref` included.

`<GlassSlider>` is Liquid Glass UI's RangeSlider, a real `<input type="range">` inside a glass track. Use it controlled (`value` with `onChange` or `onValueChange`) or not (`defaultValue`); `min`, `max`, `step` and `name` are the input's. `label` and `showValue` add their row above the track: the label, and the value on rolling drums.

```tsx
<GlassSlider label="Volume" showValue value={volume} onValueChange={setVolume} name="volume" />
```

Props: `size` (`sm`, `md`, `lg`, `xl`: an 8 to 26 px track, default `md`), `color`, `restFrost`, `lensScale`, `refraction`, `tier`, `label`, `showValue`, `onValueChange`; `className` and `style` go to the slider's column, everything else to the `<input>`, `ref` included.

`<GlassCheckbox>` is Liquid Glass UI's Checkbox, a real `<input type="checkbox">` covering a box under a glass cap. Use it controlled (`checked` with `onChange` or `onCheckedChange`) or not (`defaultChecked`); `name` and `value` submit with a form while it is checked.

```tsx
<label className="flex items-center gap-3">
  <GlassCheckbox checked={remember} onCheckedChange={setRemember} name="remember" />
  Remember this device
</label>
```

Props: `size` (`sm`, `md`, `lg`: 18 to 28 px, default `md`), `shape` (`rounded` or `circle`), `color`, `swell`, `tier`, `onCheckedChange`; `className` and `style` go to the box, everything else to the `<input>`, `ref` included.

`<GlassCounter>` is Liquid Glass UI's GlassCounter: a number whose digits roll to each new `value`, each on a drum of 0 to 9. Not glass, so it draws no canvas and is the same with WebGL2 off. The number is written with `Intl.NumberFormat` (`locales`, `format`), is on the page before any script has run, and is read out as one text (the drums are `aria-hidden`). Pass `locales` for the same text on the server and in the browser; a page prerendered in one language and hydrated in another does not report a hydration error, and says the browser's text.

```tsx
<GlassCounter value={visitors} locales="en-US" format={{ maximumFractionDigits: 0 }} />
<GlassCounter value={volume} follow />
```

Props: `value`, `follow` (the drum turns the way the value went; without it always onward, like a counter), `locales`, `format`; the drums are made again when `follow`, `locales` or `format` change (by what they say, not by the object); `className`, `style`, `ref` and the rest go to the outer span.

`<GlassAccordion>` is Liquid Glass UI's GlassAccordion: pills that each grow into a card, or (`variant="tiles"`) a block of tiles that part to let one open. Use it controlled (`value` with `onValueChange`) or not (`defaultValue`); `multiple` and `collapsible` as in core. Each trigger is a `<button>` in an `<h3>`.

```tsx
<GlassAccordion backdrop={scene}>
  <GlassAccordionPrevious />
  <GlassAccordionNext />
  <GlassAccordionList>
    <GlassAccordionItem value="salah">
      <GlassAccordionTrigger>Salah</GlassAccordionTrigger>
      <GlassAccordionContent>Five prayers a day.</GlassAccordionContent>
    </GlassAccordionItem>
  </GlassAccordionList>
  <GlassAccordionClose />
</GlassAccordion>
```

Parts: `GlassAccordionList` (pills), `GlassAccordionItem` (`value`, `disabled`; without a `value` it gets an id, so the up and down buttons still reach it), `GlassAccordionTrigger`, `GlassAccordionContent`, and the up, down and close buttons `GlassAccordionPrevious`, `GlassAccordionNext` and `GlassAccordionClose` (glass buttons that show while a card is open; place them with classes). Props of `GlassAccordion`: `variant`, `multiple`, `collapsible`, `value`, `defaultValue`, `onValueChange`, `bounce`, `tempo`, `tint`, `blur`, `optics`, `backdrop`, `live`, `tier`; `className` and `style` go to the accordion's root.

`<GlassToaster />` is the stack of toasts, mounted once near the root, and `toast()` shows one from anywhere. It renders nothing in place: the stack stands in the top layer.

```tsx
;<GlassToaster side="bottom" align="center" labels={{ close: 'Fermer' }} />

toast('Event created')
toast.success({ title: 'Changes saved', description: 'Friday at 10:00' })
toast.promise(save(), { loading: 'Saving…', success: 'Saved', error: 'Could not save' })
```

`toast()` returns the toast's id (`toast.update(id, …)`, `toast.dismiss(id)`); one asked for before a toaster has mounted is shown when it does. Props are `createToaster`'s: `side`, `align`, `offset`, `maxVisible`, `duration`, `title`, `labels`, `shortcut`, `tint`, `blur`, `optics`, `backdrop`, `tier`. The list is controlled with `expanded` and `onExpandedChange`, or uncontrolled (`defaultExpanded`). Changing a prop keeps the toasts that are showing. Toasts are plain text (a title, a description and an action); a toast of your own markup is not supported yet.

`<GlassDateReel>` is Liquid Glass UI's GlassDateReel: reels of the date and the time that turn through one flat band (drag, flick, tap, wheel, keys), after their numbers. Not glass, so it draws no canvas and is the same with WebGL2 off. Every reel is a number input over it (a spinbutton), so the arrow keys, Page Up and Down, Home and End, typing, focus, forms and screen readers are the browser's; the group takes `aria-label` or `aria-labelledby`. The reels are made in the browser, after hydration, so the markup of the server is one empty group whatever the date and the language of the page (their review 34: a server in December and a browser in April, or a browser in another language, no longer disagree). The value is an ISO string.

```tsx
<GlassDateReel aria-label="Send at" defaultValue="2026-12-10T09:00" />
<GlassDateReel aria-label="Born" mode="date" min="1900-01-01" max="2026-12-31" value={born} onValueChange={setBorn} />
<GlassDateReel aria-label="Alarm" mode="time" minuteStep={5} hourCycle={24} name="alarm" />
```

Props: `mode` (`datetime`, `date`, `time`), `value` (controlled) or `defaultValue`, `onValueChange` (once a reel has come to rest on a new entry, and at once on a key; a value you pass in does not run it), `min`, `max`, `hourCycle`, `locale`, `minuteStep`, `intro`, `disabled`, `readOnly`, `name` (a hidden input carries the ISO value into a form) and `form`. A controlled picker shows what `value` says: if the parent does not follow what the user turned, the reels turn back. The reels are made again when one of the settings changes (an uncontrolled picker keeps its value); a `value` that changes while a reel still glides leaves that glide alone (their review 10: it snapped back and lost the flick). `className`, `style`, `ref` and the rest go to the outer `div`. The unavailable dates, `required` and the controller of their version are not here (see the core README).

All nine render the same markup on the server and the client; the glass is added after hydration, and the package entry is marked `'use client'`. MIT.
