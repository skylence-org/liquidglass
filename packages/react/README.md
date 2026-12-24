# @skylence-ai/liquidglass-react

React binding for [liquidglass](https://github.com/skylence-org/liquidglass): a `<Glass>` div, a `<GlassButton>` and a `<GlassCard>` that draw themselves over an optional backdrop, and the controls: `<GlassSwitch>`, `<GlassSlider>`, `<GlassCheckbox>`, `<GlassInput>`, `<GlassTabs>`, `<GlassTabBar>`, `<GlassCounter>` and `<GlassBadge>`. `<GlassAccordion>`, `<GlassToaster>` with `toast()`, `<GlassActionButton>`, `<GlassButtonGroup>`, `<GlassDialog>` and `<GlassSearch>` are put together from them, and `<GlassPopover>`, `<GlassMenu>`, `<GlassDropdownMenu>`, `<GlassSelect>`, `<GlassDateReel>` and `<GlassSlideToConfirm>` open, turn and slide.

```sh
npm install @skylence-ai/liquidglass-react
```

```tsx
import '@skylence-ai/liquidglass-react/glass.css'
import { Glass } from '@skylence-ai/liquidglass-react'
import { useRef } from 'react'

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

`backdrop` is an image or a canvas, or a ref to one. `<Glass>`, `<GlassButton>`, `<GlassCard>`, `<GlassActionButton>`, `<GlassSearch>` and `useGlass` also take a CSS selector, as Liquid Glass UI's components do: `backdrop="body"` refracts what the page holds behind the glass, in the closest ancestor that matches.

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

Props: `size` (`sm`, `md`, `lg`: 22 to 36 px high, default `md`), `color`, `lensScale`, `refraction`, `knobBounce`, `pressSpeed`, `pressBounce`, `tier`, `onCheckedChange`; `className` and `style` go to the track, everything else to the `<input>`, `ref` included.

`<GlassSlider>` is Liquid Glass UI's RangeSlider, a real `<input type="range">` inside a glass track. Use it controlled (`value` with `onChange` or `onValueChange`) or not (`defaultValue`); `min`, `max`, `step` and `name` are the input's. `label` and `showValue` add their row above the track: the label, and the value on rolling drums.

```tsx
<GlassSlider label="Volume" showValue value={volume} onValueChange={setVolume} name="volume" />
```

Props: `size` (`sm`, `md`, `lg`, `xl`: an 8 to 26 px track, default `md`), `color`, `restFrost`, `lensScale`, `refraction`, `pressSpeed`, `pressBounce`, `tier`, `label`, `showValue`, `onValueChange`; `className` and `style` go to the slider's column, everything else to the `<input>`, `ref` included.

`<GlassCheckbox>` is Liquid Glass UI's Checkbox, a real `<input type="checkbox">` covering a box under a glass cap. Use it controlled (`checked` with `onChange` or `onCheckedChange`) or not (`defaultChecked`); `name` and `value` submit with a form while it is checked.

```tsx
<label className="flex items-center gap-3">
  <GlassCheckbox checked={remember} onCheckedChange={setRemember} name="remember" />
  Remember this device
</label>
```

Props: `size` (`sm`, `md`, `lg`: 18 to 28 px, default `md`), `shape` (`rounded` or `circle`), `color`, `swell`, `pressSpeed`, `pressBounce`, `tier`, `onCheckedChange`; `className` and `style` go to the box, everything else to the `<input>`, `ref` included.

`<GlassSlideToConfirm>` is Liquid Glass UI's slide to confirm: drag the thumb to the end to run `onConfirm` (a promise keeps the track pending), let go early and it springs back. Its text is the instruction and the slider's name; a native range input inside it takes focus and the keys (arrows in tenths, Home, End, a held Space or Enter). `pendingLabel`, `successLabel`, `errorLabel`, `threshold`, `resetAfter`, `hint`, `shimmer`, `icon`, `size`, `color`, `ink`, `fill`, `mirror` and `disabled` are the options of `createSlideToConfirm`; the latest `onConfirm` and `onConfirmError` are called, without making the glass again. Until it is on the page the instruction is its text. The thumb is glass where WebGL2 draws, with the memory and the painter chunk the core README states, and `glass.css`'s white disc where not.

```tsx
<GlassSlideToConfirm onConfirm={send} pendingLabel="Sending" successLabel="Sent">
  Slide to send $240
</GlassSlideToConfirm>
```

`<GlassTabs>` is Liquid Glass UI's GlassTabs: a tab list whose selected tab is a pill that slides to the chosen one as a lens of clear glass. Its behaviour is the WAI-ARIA tabs pattern's (a tab list, one tab stop, arrows, Home and End, panels the tabs control). Use it controlled (`value` with `onValueChange`) or not (`defaultValue`); `name` submits the value with a form. Panels are its children, one `<GlassTabPanel value>` for each tab.

```tsx
<GlassTabs
  aria-label="Range"
  value={range}
  onValueChange={setRange}
  options={[
    { value: 'day', label: 'Day' },
    { value: 'week', label: 'Week' },
    { value: 'month', label: 'Month', disabled: true },
  ]}
>
  <GlassTabPanel value="day">…</GlassTabPanel>
  <GlassTabPanel value="week">…</GlassTabPanel>
</GlassTabs>
```

Props: `options` (`value`, `label`, `icon`, `disabled`, `aria-label`), `orientation` (`horizontal` or `vertical`; left out, as the tabs lie on the page), `activation` (`automatic` or `manual`), `size` (`sm`, `md`, `lg`), `name`, `tier`, `onValueChange`; every other prop (`className`, `style`, `aria-label`) goes to the tab list. The tab list and its tabs are rendered with their roles and `aria-selected` on the server.

`<GlassTabBar>` is Liquid Glass UI's GlassTabBar: icons over labels in one bar of glass, whose selected tab is a pill. A press lifts the pill into a lens that follows the pointer along the bar and settles on the tab it is let go over, and the bar stretches after a pointer that leaves it. It is a tab list with the keys, the panels and the `name` that `<GlassTabs>` has.

```tsx
<GlassTabBar
  value={place}
  onValueChange={setPlace}
  aria-label="Main"
  backdrop={photo}
  items={[
    { value: 'home', label: 'Home', icon: <HomeIcon /> },
    { value: 'search', label: 'Search', icon: <SearchIcon /> },
  ]}
>
  <GlassTabBarPanel value="home">…</GlassTabBarPanel>
  <GlassTabBarPanel value="search">…</GlassTabBarPanel>
</GlassTabBar>
```

Give it a `backdrop` to draw the glass and the lens. Without one, without WebGL2 and under reduced motion the pill moves to the chosen tab without a lens. The panels are its children, one `<GlassTabBarPanel value>` for each tab, and come before the bar in the page.

Props: `items` (`value`, `label`, `icon`, `disabled`), `value` (`null` selects none), `defaultValue`, `onValueChange`, `activation` (`automatic`, or `manual`: Enter or Space selects), `name` (submits the value with a form), `backdrop`, `tint`, `live`, `tier`; every other prop goes to the bar. Restyle it with `--glass-tab-bar-accent`, `--glass-tab-bar-ink`, `--glass-tab-bar-pill` and `--glass-tab-bar-ring`.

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

`toast()` returns the toast's id (`toast.update(id, …)`, `toast.dismiss(id)`); one asked for before a toaster has mounted is shown when it does. On the server `toast()` does nothing: call it in the browser. Props are `createToaster`'s: `side`, `align`, `offset`, `maxVisible`, `duration`, `title`, `labels`, `shortcut`, `tint`, `blur`, `optics`, `backdrop`, `tier` and `gather` (default `true`: the page leans in towards a toast as it arrives and ripples as it lets go; `gather={false}` leaves it still. See the core README for what it needs and holds). The list is controlled with `expanded` and `onExpandedChange`, or uncontrolled (`defaultExpanded`). Changing a prop keeps the toasts that are showing. Toasts are plain text (a title, a description…(+65 chars @ byte offset 8424)

`<GlassActionButton>` is Liquid Glass UI's GlassActionButton, a real `<button>` that runs `onAction` and shows pending and success. `children` is the label (a string); give `pendingLabel` and `successLabel` to change it while it runs and when it is done. Return a promise from `onAction` to stay pending until it settles; a rejection returns the button to idle with `errorLabel` and calls `onActionError`. `resetKey` changes cut off an action still running (its result reaches nothing) and return the button to idle.

```tsx
<GlassActionButton pendingLabel="Saving" successLabel="Saved" onAction={() => save(form)}>
  Save
</GlassActionButton>
```

Props: `size` (`sm`, `md`, `lg`: 32 to 48 px high, default `md`), `onAction`, `onActionError`, `pendingLabel`, `successLabel`, `errorLabel`, `resetAfter`, `resetKey`, `icon` (the idle icon), `sweep` (`true`, or `{ change, from, colors, tune }`: the page turns behind a band on a success; `change` is a state update, flushed for you), `refraction`, `bevel`, `tint`, `material`, `backdrop`, `pull`, `tier`; the rest (`type`, `form`, `disabled`, `className`, `style`, `ref`) goes to the button, and a `style` leaves its padding alone. It renders the same markup on the server and the client, and keeps no state of its own: the glass package's `createActionButton` holds it, so the button reads the same with React or without.

`<GlassButtonGroup>` is Liquid Glass UI's GlassButtonGroup: `<GlassButtonGroupItem>` buttons joined in one glass body, with `<GlassButtonGroupSeparator />` and `<GlassButtonGroupText>` between them, and a group inside a group for a frame of bodies. Use the selection controlled (`value` with `onValueChange`, an array of item `value`s) or not (`defaultValue`); a controlled group shows what you pass, even when it refuses a change.

```tsx
<GlassButtonGroup selection="single" value={align} onValueChange={setAlign} aria-label="Alignment" backdrop={hero}>
  <GlassButtonGroupItem value="left" aria-label="Left">
    <LeftIcon />
  </GlassButtonGroupItem>
  <GlassButtonGroupSeparator />
  <GlassButtonGroupItem value="right" reveal="Right" aria-label="Right">
    <RightIcon />
  </GlassButtonGroupItem>
</GlassButtonGroup>
```

Props: `size` (`sm`, `md`, `lg`, default `md`), `orientation`, `selection` (`none`, `single`, `multiple`), `loop`, `disabled`, `backdrop` and the glass options (`refraction`, `bevel`, `tint`, `material`, `live`, `interactive`, `pull`, `tier`); an item takes `value` (needed for a selection) and `reveal` (a word that opens beside its icon). `className` and `style` go to the body, everything else to the element, `ref` included. The roles and states render on the server; the tab stop and the glass are added after hydration.

`<GlassDialog>` is Liquid Glass UI's GlassDialog on a native `<dialog>`. Parts: `GlassDialogTrigger` (a `GlassButton`, or `asChild` for your own), `GlassDialogContent`, `GlassDialogIcon`, `GlassDialogTitle`, `GlassDialogDescription`, `GlassDialogFooter` and `GlassDialogClose`. Use it uncontrolled (`defaultOpen`) or controlled (`open` with `onOpenChange(open, { reason, returnValue })`; a request to close changes nothing until you set `open`). When an `<Activity>` hides the page, a dialog, popover, menu or select that keeps its own state shuts without a call to `onOpenChange`, since React does not let it tell that from an unmount; a dialog, popover or menu you hold open with `open` is shown again when the page is back.

```tsx
<GlassDialog open={open} onOpenChange={setOpen}>
  <GlassDialogTrigger>Rename</GlassDialogTrigger>
  <GlassDialogContent backdrop={pictureOfThePage}>
    <GlassDialogTitle>Rename Board</GlassDialogTitle>
    <GlassDialogDescription>Everyone on the team will see the new name.</GlassDialogDescription>
    <GlassDialogFooter>
      <GlassDialogClose>Cancel</GlassDialogClose>
      <GlassDialogClose variant="solid">Save</GlassDialogClose>
    </GlassDialogFooter>
  </GlassDialogContent>
</GlassDialog>
```

`GlassDialog` takes `alert` and `modal` (`true`, `false` or `'trap-focus'`). `GlassDialogContent` takes `dim` (a number, 0 to 1), `tint`, `blur`, `optics`, `backdrop`, `live`, `tier`, `inline`, `closeOnEscape`, `closeOnOutsidePress`, and your `className`, whose width wins over the default; beside the page (`modal={false}`) it is rendered in a portal on the body. `GlassDialogClose` takes `variant` (`quiet`, `solid`, `destructive`), `value` (the `returnValue`) and `action`, a function whose Promise keeps the dialog open, the button `data-pending`, until it settles. Focus starts on what Tab reaches first; React's `autoFocus` on a later field leaves no trace in the page (React 19 writes no attribute for it), so give that field the attribute itself: `ref={(node) => node?.setAttribute('autofocus', '')}`.

`<GlassBadge>` is Liquid Glass UI's GlassBadge: a `label` (the children, or `label`) that flows through it, a `count` (over `max` it reads "99+"; `hideZero` hides it at 0) or a `dot`. Its text is in the page as text for assistive technology; `aria-label` names it and `announce` makes it a live region.

```tsx
<GlassBadge>New</GlassBadge>
<GlassBadge count={unread} max={99} hideZero announce aria-label={`${unread} unread messages`} color="#ef4444" />
<GlassBadge variant="dot" aria-label="Online" />
```

Props: `variant`, `label`, `count`, `max`, `hideZero`, `speed`, `tint`, `dotColor`, `announce`, `tier`, `color` (`--glass-badge-color`); `className`, `style` and everything else go to the `<span>`, `ref` included. A change of props moves the same glass; only `tier` makes another.

`<GlassSearch>` is Liquid Glass UI's GlassSearch: a 48 px pill of glass over a native `<input>` (an ARIA 1.2 combobox), with its layers as droplets that bud out of the empty field once it has been waited on (focus or the pointer) and a list of results that the field grows over, on a spring.

```tsx
<GlassSearch
  label="Search"
  backdrop={image}
  layers={[
    { value: 'people', label: 'People', icon: <PersonIcon />, items: [{ value: 'ada', label: 'Ada Lovelace' }] },
    { value: 'docs', label: 'Docs', icon: <DocIcon />, search: (query, signal) => fetchDocs(query, signal) },
  ]}
  onAction={(item, layer) => open(layer.value, item.value)}
/>
```

Props: `layers` (`items` known up front, or an async `search(query, signal)`; a rejected or replaced search never lists its items), `label`, `placeholder`, `name`, `disabled`, `onAction`, `query`/`defaultQuery`/`onQueryChange` and `layer`/`defaultLayer`/`onLayerChange` (controlled or not), `layersAfter` (ms at rest before the layers come out, 2000), `arrive`, `empty`, `status` (what a screen reader is told of the results, given how many there are; default `No results`, `1 result`, `2 results`), `limit` (50), `tempo` (`'quick'`), `material`, `tint`, `blur`, `optics`, `backdrop` and `tier`. Arrow keys move through the results, Enter chooses, Tab or the right arrow completes the best match, Backspace on an empty field leaves the layer and Escape closes. The width comes from CSS you give it (a class or a style wins). Without WebGL2 the field is a frosted bar on a CSS transition.

`<GlassInput>` is Liquid Glass UI's GlassInput, a real `<input>` in a pill of glass. Use it controlled (`value` with `onChange`) or not (`defaultValue`). Props other than those below go to the input.

```tsx
<GlassInput
  type="email"
  name="email"
  required
  placeholder="Email"
  start={<MailIcon />}
  clearLabel="Effacer"
  backdrop={photoRef}
/>
<GlassInputError match="valueMissing">Enter your email.</GlassInputError>
```

Props: `size` (`sm`, `md`, `lg`: 32 to 48 px high, default `md`), `start`, `end`, `clearable` (default true), `clearLabel` (default `Clear`), `shake`, `tint`, `blur`, `optics`, `backdrop`, `live`, `tier`, `className` and `style` (the field: give it the width, 18rem by default), `inputClassName`. The clear button carries `data-glass-drop`, as Liquid Glass UI makes a droplet of it; that droplet is not ported, so here it is a plain button. `<GlassInputError>` goes right after the field, in the same parent: `match` (a validity flag, `true` for an error of your own with `aria-invalid`, or any), `hideAfter`, `onShownChange`; it takes no room. Both are made after hydration, as the others are.

`<GlassDateReel>` is Liquid Glass UI's GlassDateReel: reels of the date and the time that turn through one flat band (drag, flick, tap, wheel, keys), after their numbers. Not glass, so it draws no canvas and is the same with WebGL2 off. Every reel is a number input over it (a spinbutton), so the arrow keys, Page Up and Down, Home and End, typing, focus, forms and screen readers are the browser's; the group takes `aria-label` or `aria-labelledby`. The reels are made in the browser, after hydration, so the markup of the server is one empty group whatever the date and the language of the page (their review 34: a server in December and a browser in April, or a browser in another language, no longer disagree). The value is an ISO string.

```tsx
<GlassDateReel aria-label="Send at" defaultValue="2026-12-10T09:00" />
<GlassDateReel aria-label="Born" mode="date" min="1900-01-01" max="2026-12-31" value={born} onValueChange={setBorn} />
<GlassDateReel aria-label="Alarm" mode="time" minuteStep={5} hourCycle={24} name="alarm" />
```

Props: `mode` (`datetime`, `date`, `time`), `value` (controlled) or `defaultValue`, `onValueChange` (once a reel has come to rest on a new entry, and at once on a key; a value you pass in does not run it), `min`, `max`, `hourCycle`, `locale`, `minuteStep`, `intro`, `disabled`, `readOnly`, `name` (a hidden input carries the ISO value into a form) and `form`. A controlled picker shows what `value` says: if the parent does not follow what the user turned, the reels turn back. The reels are made again when one of the settings changes (an uncontrolled picker keeps its value); a `value` that changes while a reel still glides leaves that glide alone (their review 10: it snapped back and lost the flick). `className`, `style`, `ref` and the rest go to the outer `div`. The unavailable dates, `required` and the controller of their version are not here (see the core README).

`setGlassTempo('quick')` (exported here too) plays the popups, accordions and search fields of the page on Emil Kowalski's timings: a popup opens in 250 ms instead of 400. `useGlassTempo()` is the page's tempo as React state, for a switch of your own. A `tempo` prop (`'default'` or `'quick'`) on `GlassSelect`, `GlassPopover`, `GlassMenu`, `GlassDropdownMenu`, `GlassAccordion` or `GlassSearch` wins over the page's. `GlassButton` and `GlassButtonGroup` take one too and only mark it (`data-glass-tempo`), for your own CSS: nothing of theirs is timed by it here.

```tsx
const quick = useGlassTempo() === 'quick'
<GlassSwitch aria-label="Quick" checked={quick} onCheckedChange={(on) => setGlassTempo(on ? 'quick' : 'default')} />
```

`<GlassPopover>`, `<GlassMenu>` and `<GlassDropdownMenu>` are Liquid Glass UI's components of those names on native `popover` elements. Each has a trigger (`GlassPopoverTrigger`, `GlassMenuTrigger`, `GlassDropdownMenuTrigger`: a button, or `asChild` for your own, which is followed when it remounts) and a content part (`side`, `align`, `sideOffset`, `alignOffset`, `tint`, `blur`, `optics`, `backdrop`, `live`, `tier`, `closeOnEscape`, `closeOnOutsidePress`, and `loop` on the menus; the menus' root takes `over` to lie over the trigger, and every root takes `tempo`). Use them uncontrolled (`defaultOpen`) or controlled (`open` with `onOpenChange(open, { reason })`). The popover has `GlassPopoverTitle`, `GlassPopoverDescription` and `GlassPopoverClose`. The menus have `GlassMenuItem`, `GlassMenuCheckboxItem` (`checked`, `onCheckedChange`), `GlassMenuRadioGroup` (`value`, `onValueChange`) with `GlassMenuRadioItem`, `GlassMenuGroup`, `GlassMenuLabel`, `GlassMenuSeparator`, `GlassMenuShortcut` and `GlassMenuSub` with `GlassMenuSubTrigger` and `GlassMenuSubContent`; an item takes `onSelect` (call `preventDefault()` to keep the menu open), `disabled`, `destructive` and `value`; a checkbox or radio item stays open unless it has `data-close-on-select`. A content part with `closeOnOutsidePress={false}` is non-modal: a press outside, focus moving on and Tab out leave it open (Escape and Command-Period still close it).

```tsx
<GlassDropdownMenu>
  <GlassDropdownMenuTrigger>Options</GlassDropdownMenuTrigger>
  <GlassDropdownMenuContent>
    <GlassMenuItem onSelect={rename}>Rename</GlassMenuItem>
    <GlassMenuSeparator />
    <GlassMenuItem destructive onSelect={remove}>
      Delete
    </GlassMenuItem>
  </GlassDropdownMenuContent>
</GlassDropdownMenu>
```

`<GlassSelect>` renders a native `<select>` (what the form submits and a `<label>` names) and the glass button and list in front of it. Props: `label`, `options` (`{ value, label, disabled, group }`, or `{ label, options }` for a group; the option with value `''` means nothing is chosen; an option's `label` is text, as it sits in an `<option>`), `value` with `onValueChange` or `defaultValue`, `placeholder`, `search`, `empty`, `status`, `name`, `disabled`, `required`, `onOpenChange`, `sideOffset` (12), `tint`, `blur`, `backdrop`, `live`, `tier`, `tempo`, `className` and a `ref` to the `<select>`. The list's glass is the popup family's and the button's a GlassButton's: the css tier, and webgl2 only over a `backdrop`.

For a long list, give an option a `group`: the options with the same one stand together under its name, as an `<optgroup>` in the native select. `search` puts a field over the list that narrows it as you type, by an option's label or its group's name, whatever the case and accents; its text is the field's placeholder and its name. `empty` shows when nothing matches (default `No results`), and `status` is what a screen reader is told, given how many match (``status={(n) => `${n} gevonden`}``; default `empty`, `1 result`, `2 results`).

Every component renders the same markup on the server and the client; the glass is added after hydration, and the package entry is marked `'use client'`. MIT.
