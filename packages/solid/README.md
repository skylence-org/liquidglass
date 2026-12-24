# @skylence-ai/liquidglass-solid

Solid binding for [liquidglass](https://github.com/skylence-org/liquidglass): a `<Glass>` div, a `<GlassButton>` and a `<GlassCard>` that draw themselves over an optional backdrop, and the form controls: `<GlassSwitch>`, `<GlassSlider>`, `<GlassCheckbox>`, `<GlassInput>`, `<GlassTabs>`, `<GlassTabBar>`, `<GlassCounter>` and `<GlassBadge>`; and `<GlassAccordion>`, `<GlassToaster>`, `<GlassActionButton>`, `<GlassButtonGroup>`, `<GlassDialog>`, `<GlassSearch>`, `<GlassPopover>`, `<GlassMenu>`, `<GlassDropdownMenu>`, `<GlassSelect>`, `<GlassDateReel>` and `<GlassSlideToConfirm>`. It renders the same markup as the React package and takes the same props.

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

`backdrop` is an image or a canvas, or a function that returns one (a signal, or `() => image`). Passing `image` as above works because a component's props are read when the glass mounts, after the `<img>` has its ref. `<Glass>`, `<GlassButton>`, `<GlassCard>` and `useGlass` also take a CSS selector, as Liquid Glass UI's components do: `backdrop="body"` refracts what the page holds behind the glass, in the closest ancestor that matches.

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

## Form controls

Each of these is a native element inside its glass, so focus, the keys, labels and forms are the browser's. Give it its value and a callback (`checked` with `onCheckedChange`, `value` with `onValueChange`), or leave it its own with a `default…` prop. A change you do not take is put back.

`class`, `classList` and `style` go to the outside of the control and everything else to its `<input>`, `ref` included. `onInput` and `onChange` are the browser's events, as everywhere in Solid, and the callbacks are called after them.

### GlassSwitch

A real `<input type="checkbox" role="switch">` inside a glass track.

```tsx
const [wifi, setWifi] = createSignal(true)

<label>
  <GlassSwitch checked={wifi()} onCheckedChange={setWifi} name="wifi" /> Wi-Fi
</label>
```

Props: `checked`, `defaultChecked`, `onCheckedChange`, `size` (`sm`, `md`, `lg`: 22 to 36 px high, default `md`), `color` (a hex, rgb() or named colour), `lensScale`, `refraction`, `knobBounce`, `pressSpeed`, `pressBounce`, `tier`.

### GlassSlider

A real `<input type="range">` inside a glass track. `label` (text or an element) and `showValue` add a row above it: the label, and the value on rolling drums.

```tsx
<GlassSlider value={volume()} onValueChange={setVolume} label="Volume" showValue name="volume" />
```

Props: `value`, `defaultValue`, `onValueChange`, `label`, `showValue`, `size` (`sm`, `md`, `lg`, `xl`: 8 to 26 px high, default `md`), `color`, `restFrost`, `lensScale`, `refraction`, `pressSpeed`, `pressBounce`, `tier`. `min`, `max` and `step` are the input's.

### GlassCheckbox

A real `<input type="checkbox">` covering a box under a glass cap.

```tsx
<label>
  <GlassCheckbox checked={remember()} onCheckedChange={setRemember} name="remember" /> Remember me
</label>
```

Props: `checked`, `defaultChecked`, `onCheckedChange`, `size` (`sm`, `md`, `lg`: 18 to 28 px, default `md`), `shape` (`rounded` or `circle`), `color`, `swell`, `pressSpeed`, `pressBounce`, `tier`.

### GlassInput and GlassInputError

A real `<input>` in a pill of glass. `start` and `end` (text or an element) stand before and after the text, and pressing them focuses it.

```tsx
<form>
  <GlassInput
    value={email()}
    onValueChange={setEmail}
    type="email"
    name="email"
    required
    aria-label="Email"
    start={<MailIcon />}
  />
  <GlassInputError match="valueMissing">Enter your email.</GlassInputError>
</form>
```

Props: `value`, `defaultValue`, `onValueChange` (always given text), `start`, `end`, `size` (`sm`, `md`, `lg`: 32 to 48 px high, default `md`), `clearable` (default true), `clearLabel` (default `Clear`: say it in your page's language), `shake`, `tint`, `blur`, `optics`, `backdrop` (an element, or a function that returns one), `live`, `tier`, `inputClass`. The field is 18rem wide until a class or a style says otherwise.

`<GlassInputError>` goes right after the field, in the same parent, and takes no room there. `match` says which problem it is the message for: a validity flag, `true` for an error of your own (`aria-invalid` on the input), or none for any. `hideAfter` is how long the pill stays in ms (default 2000, `0` keeps it while the value is wrong), and `onShownChange` hears it come and go.

### GlassTabs

A tab list whose selected tab is a pill that slides to the chosen one as a lens. It has one tab stop, and the arrow keys, Home and End move between the tabs. The panels go inside, a `<GlassTabPanel>` for each tab that has one.

```tsx
<GlassTabs
  value={range()}
  onValueChange={setRange}
  aria-label="Range"
  options={[
    { value: 'day', label: 'Day', icon: <SunIcon /> },
    { value: 'week', label: 'Week' },
  ]}
>
  <GlassTabPanel value="day">…</GlassTabPanel>
  <GlassTabPanel value="week">…</GlassTabPanel>
</GlassTabs>
```

Props: `options` (`value`, `label`, `icon`, `disabled`, `aria-label`), `value` (`null` selects none), `defaultValue`, `onValueChange`, `orientation` (`horizontal` or `vertical`; left out, as the tabs lie on the page), `activation` (`automatic`, or `manual`: Enter or Space selects), `name` (submits the value with a form), `size` (`sm`, `md`, `lg`), `tier`. Everything else goes to the tab list.

### GlassTabBar

A tab bar of glass: icons over labels, whose selected tab is a pill. A press lifts the pill into a lens that follows the pointer along the bar and settles on the tab it is let go over, and the bar stretches after a pointer that leaves it. It is a tab list like `GlassTabs`, with one tab stop, the arrow keys, Home and End. The panels go inside, a `<GlassTabBarPanel>` for each tab that has one; they come before the bar in the page.

```tsx
<GlassTabBar
  value={place()}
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

Give it a `backdrop` to draw the glass and the lens. Without one, without WebGL2 and under reduced motion the pill moves to the chosen tab without a lens.

Props: `items` (`value`, `label`, `icon`, `disabled`), `value` (`null` selects none), `defaultValue`, `onValueChange`, `activation` (`automatic`, or `manual`: Enter or Space selects), `name` (submits the value with a form), `backdrop`, `tint`, `live`, `tier`. Everything else goes to the bar. Restyle it with `--glass-tab-bar-accent`, `--glass-tab-bar-ink`, `--glass-tab-bar-pill` and `--glass-tab-bar-ring`.

### GlassCounter

A number whose digits roll to each new `value`. It is no glass, so it is the same with WebGL2 off. The number is on the page before any script has run and is read out as one text.

```tsx
<GlassCounter value={visitors()} locales="en-US" format={{ maximumFractionDigits: 0 }} />
```

Props: `value`, `follow` (the drums turn the way the value went; without it, always onward), `locales` and `format` (as `Intl.NumberFormat` takes them). Pass `locales` for the same text on the server and in the browser.

### GlassBadge

A label that flows through the badge, a `count` or a `dot`. Its text is in the page for assistive technology. The label is the badge's content or its `label`, and it is text either way: the glass draws it, so an element inside it would have nothing to show.

```tsx
<GlassBadge>New</GlassBadge>
<GlassBadge count={unread()} max={99} hideZero announce aria-label={`${unread()} unread messages`} color="#ef4444" />
<GlassBadge variant="dot" aria-label="Online" />
```

Props: `variant`, `label`, `count`, `max` (default 99: over it, "99+"), `hideZero` (hides it at 0), `speed`, `tint`, `dotColor`, `color`, `announce` (makes it a live region), `tier`.

## Composites

As with the form controls, give the state and its callback (`value` with `onValueChange`, `open` with `onOpenChange`), or leave the component its own with a `default…` prop. The callback hears a change either way.

### GlassAccordion

Pills that each grow into a card, or (`variant="tiles"`) a block of tiles that part to let one open. Each trigger is a `<button>` in an `<h3>`.

```tsx
<GlassAccordion defaultValue={['salah']} backdrop={image}>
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

`GlassAccordionPrevious`, `GlassAccordionNext` and `GlassAccordionClose` are glass buttons that show while a card is open: `class` and `style` place them, and their content replaces the icon. `GlassAccordionItem` takes `value` and `disabled`. The tiles need no `GlassAccordionList`.

Props of `GlassAccordion`: `variant`, `multiple`, `collapsible` (default true), `value` (an array), `defaultValue`, `onValueChange`, `bounce`, `tempo`, `tint`, `blur`, `optics`, `backdrop` (an element, or a function that returns one), `live`, `tier`.

### GlassToaster and toast

`<GlassToaster>` is the stack, mounted once near the root. It renders nothing in place: the stack stands in the top layer. `toast()` shows a toast from anywhere, a component or not.

```tsx
<GlassToaster side="bottom" align="center" labels={{ close: 'Fermer' }} />
```

```ts
import { toast } from '@skylence-ai/liquidglass-solid'

toast('Event created')
toast.success({ title: 'Changes saved', description: 'Friday at 10:00' })
toast.promise(save(), { loading: 'Saving…', success: 'Saved', error: 'Could not save' })
```

`toast()` returns the toast's id, for `toast.update(id, …)` and `toast.dismiss(id)`. One asked for before a toaster has mounted is shown when it does. On the server `toast()` does nothing: call it in the browser.

Props: `side`, `align`, `offset`, `maxVisible`, `duration`, `expanded`, `defaultExpanded`, `onExpandedChange`, `container`, `title`, `labels`, `shortcut`, `gather` (default true: the page leans in towards a toast as it arrives), `tint`, `blur`, `optics`, `backdrop` (an element, or a function that returns one), `live`, `tier`. The toasts that are showing stay when a prop changes, except for `container`, which is another stack.

### GlassActionButton

A `<button>` that runs `onAction` and shows how it went. Return a promise and it stays pending until that settles. A rejection returns it to idle with `errorLabel` and calls `onActionError`.

```tsx
<GlassActionButton onAction={save} pendingLabel="Saving" successLabel="Saved">
  Save
</GlassActionButton>
```

Its content is the label, and it is text, as the badge's is. `icon` is the icon at rest.

Props: `onAction`, `onActionError`, `size` (`sm`, `md`, `lg`: 32 to 48 px high, default `md`), `pendingLabel`, `successLabel`, `errorLabel`, `resetAfter` (ms), `resetKey` (a new one cuts off a running action and returns to idle), `sweep` (`true`, or `{ change, from, colors, tune }`: the page turns behind a band on a success, and what `change` writes to a signal is on the page by the time the band shows it), `icon`, `refraction`, `bevel`, `tint`, `material`, `backdrop` (an element, a function that returns one, or a selector), `live`, `pull`, `tier`.

### GlassButtonGroup

Buttons joined in one body of glass, with one tab stop.

```tsx
<GlassButtonGroup value={align()} onValueChange={setAlign} selection="single" aria-label="Alignment">
  <GlassButtonGroupItem value="left" aria-label="Left">
    <LeftIcon />
  </GlassButtonGroupItem>
  <GlassButtonGroupSeparator />
  <GlassButtonGroupItem value="right" reveal="Right">
    <RightIcon />
  </GlassButtonGroupItem>
</GlassButtonGroup>
```

Props: `selection` (`none`, `single`, `multiple`), `value` (an array of item values), `defaultValue`, `onValueChange`, `size` (`sm`, `md`, `lg`, default `md`), `orientation`, `loop`, `disabled`, `tempo` (marked on the group, for your own CSS), and the glass options (`material`, default `tinted`, `refraction`, `bevel`, `tint`, `backdrop`, `live`, `interactive`, `pull`, `tier`). An item takes `value` and `reveal`, a word that opens beside its icon. `GlassButtonGroupText` is text between the buttons. A group that holds other groups is a frame: it has no body of its own, only space between them.

### GlassDialog

A native `<dialog>` with a pane of card glass.

```tsx
<GlassDialog>
  <GlassDialogTrigger>Rename</GlassDialogTrigger>
  <GlassDialogContent>
    <GlassDialogTitle>Rename Board</GlassDialogTitle>
    <GlassDialogDescription>Everyone on the team will see the new name.</GlassDialogDescription>
    <GlassDialogFooter>
      <GlassDialogClose>Cancel</GlassDialogClose>
      <GlassDialogClose variant="solid" action={save}>
        Save
      </GlassDialogClose>
    </GlassDialogFooter>
  </GlassDialogContent>
</GlassDialog>
```

`GlassDialog` takes `open`, `defaultOpen`, `onOpenChange` (also given `{ reason, returnValue }`), `modal` (`true`, `false` or `'trap-focus'`) and `alert`. `GlassDialogTrigger` is a `GlassButton` with its props. For a button of your own give it `as`, an element's name or a component that passes its props on to a button (React's `asChild`):

```tsx
<GlassDialogTrigger as="button" class="link">
  Rename
</GlassDialogTrigger>
```

`GlassDialogContent` takes `dim` (0 to 1), `tint`, `blur`, `optics`, `backdrop` (an element, or a function that returns one), `live`, `tier`, `inline`, `closeOnEscape` and `closeOnOutsidePress`; its width is a class of yours. With `modal={false}` it is moved to the body once mounted, so the server renders none. `GlassDialogClose` takes `variant` (`quiet`, `solid`, `destructive`), `value` (the `returnValue`) and `action`, whose promise keeps the dialog open until it settles. `GlassDialogIcon` stands over the title.

### GlassSearch

A search field that looks in several layers at once and grows over its results: a combobox on a native `<input>`.

```tsx
<GlassSearch
  label="Search"
  layers={[
    { value: 'people', label: 'People', icon: PersonIcon, items: [{ value: 'ada', label: 'Ada Lovelace' }] },
    { value: 'docs', label: 'Docs', icon: () => <DocIcon />, search: (query, signal) => fetchDocs(query, signal) },
  ]}
  onAction={(item, layer) => open(layer.value, item.value)}
/>
```

The `icon` of a layer, or of one of its items, is a component or a function that makes it, where React takes an element: it stands in several places at once, and a Solid element is one node. `empty` is what shows when nothing matches.

Props: `layers`, `label`, `placeholder`, `name`, `disabled`, `onAction` (a promise it returns keeps the text until it settles), `query`, `defaultQuery`, `onQueryChange`, `layer` (`null` is every layer), `defaultLayer`, `onLayerChange`, `layersAfter` (ms at rest before the layers come out, default 2000), `arrive`, `empty`, `status` (what a screen reader is told of the results, given how many there are; default `No results`, `1 result`, `2 results`), `limit` (default 50), `tempo`, `material`, `tint`, `blur`, `optics`, `backdrop` (an element, a function that returns one, or a selector), `tier`.

## Popups, reels and slides

A popover, a menu and a dropdown menu each have a root that holds whether they are open: `open` or `defaultOpen`, `onOpenChange` (also given `{ reason }`), and `tempo` (see [Tempo](#tempo)). Their trigger is a `GlassButton` with its props, or a button of your own through `as`, as in [GlassDialog](#glassdialog). Their content is a card of glass in the browser's top layer, placed against the trigger and flipped when there is no room. It takes `side`, `align`, `sideOffset`, `alignOffset`, `closeOnEscape`, `closeOnOutsidePress` (`false` also keeps it open when focus moves on), `tint`, `blur`, `optics`, `backdrop` (an element, or a function that returns one), `live` and `tier`. Do not make the content itself a scroll box: put one inside it.

### GlassPopover

```tsx
<GlassPopover>
  <GlassPopoverTrigger>Remind me</GlassPopoverTrigger>
  <GlassPopoverContent>
    <GlassPopoverTitle>Remind me</GlassPopoverTitle>
    <GlassPopoverDescription>About this message.</GlassPopoverDescription>
    <GlassPopoverClose variant="solid" onClick={() => remind(60)}>
      In an hour
    </GlassPopoverClose>
  </GlassPopoverContent>
</GlassPopover>
```

The content is 18rem wide until a class or a style says otherwise, and `over` (`edge` or `center`) lays it over the trigger. `GlassPopoverClose` takes `variant` (`quiet` or `solid`); your `onClick` runs first, and `event.preventDefault()` in it keeps the popover open.

### GlassMenu

The items take focus one at a time: the arrow keys, Home, End, or typing the start of a word.

```tsx
<GlassMenu>
  <GlassMenuTrigger>View</GlassMenuTrigger>
  <GlassMenuContent>
    <GlassMenuItem onSelect={copy}>
      Copy <GlassMenuShortcut>⌘C</GlassMenuShortcut>
    </GlassMenuItem>
    <GlassMenuCheckboxItem checked={grid()} onCheckedChange={setGrid}>
      Grid
    </GlassMenuCheckboxItem>
    <GlassMenuSeparator />
    <GlassMenuGroup>
      <GlassMenuLabel>Align</GlassMenuLabel>
      <GlassMenuRadioGroup value={align()} onValueChange={setAlign}>
        <GlassMenuRadioItem value="left">Left</GlassMenuRadioItem>
        <GlassMenuRadioItem value="right">Right</GlassMenuRadioItem>
      </GlassMenuRadioGroup>
    </GlassMenuGroup>
    <GlassMenuSub>
      <GlassMenuSubTrigger>Share</GlassMenuSubTrigger>
      <GlassMenuSubContent>
        <GlassMenuItem>Mail</GlassMenuItem>
      </GlassMenuSubContent>
    </GlassMenuSub>
    <GlassMenuItem destructive>Delete</GlassMenuItem>
  </GlassMenuContent>
</GlassMenu>
```

An item calls `onSelect` and the menu closes; `event.preventDefault()` keeps it open. An item takes `value` (told as `event.detail.value`), `disabled` and `destructive`. A checkbox item has `checked`, `defaultChecked` and `onCheckedChange`, a radio group `value`, `defaultValue` and `onValueChange`. A press on either leaves the menu open, unless the item has `data-close-on-select`. `GlassMenuContent` also takes `loop` (default true).

### GlassDropdownMenu

The same menu, centred on its button and 12 px clear of it. `over="edge"` or `over="center"` on `GlassDropdownMenu` lays it over the button.

```tsx
<GlassDropdownMenu>
  <GlassDropdownMenuTrigger>Options</GlassDropdownMenuTrigger>
  <GlassDropdownMenuContent>
    <GlassDropdownMenuItem onSelect={rename}>Rename</GlassDropdownMenuItem>
    <GlassDropdownMenuSeparator />
    <GlassDropdownMenuItem destructive onSelect={remove}>
      Delete
    </GlassDropdownMenuItem>
  </GlassDropdownMenuContent>
</GlassDropdownMenu>
```

### GlassSelect

A native `<select>` with a glass button and list in front of it, so the form, the label, `required` and `disabled` are the browser's.

```tsx
<GlassSelect
  value={role()}
  onValueChange={setRole}
  label="Role"
  placeholder="Pick a role"
  name="role"
  options={[
    { value: 'admin', label: 'Admin' },
    { label: 'Guests', options: [{ value: 'guest', label: 'Guest' }] },
  ]}
/>
```

Props: `options` (`value`, `label`, `disabled`, `group`, or groups of them), `label` (text or an element), `value`, `defaultValue`, `onValueChange`, `onOpenChange` (the list opened or closed), `placeholder`, `search`, `empty`, `status`, `name`, `required`, `disabled`, `sideOffset` (default 12), `tempo`, `tint`, `blur`, `backdrop` (an element, or a function that returns one), `live`, `tier`. `ref` is the `<select>`; `class`, `classList` and `style` go to the wrapper.

For a long list, give an option a `group`: the options with the same one stand together under its name, as an `<optgroup>` in the native select. `search` puts a field over the list that narrows it as you type, by an option's label or its group's name, whatever the case and accents; its text is the field's placeholder and its name. `empty` shows when nothing matches (default `No results`), and `status` is what a screen reader is told, given how many match (``status={(n) => `${n} gevonden`}``; default `empty`, `1 result`, `2 results`).

### GlassDateReel

Date and time on reels that turn, each with a number input over it. It is no glass, so it is the same with WebGL2 off. The reels are made in the browser: the server's markup does not depend on the date or the language.

```tsx
<GlassDateReel
  value={when()}
  onValueChange={setWhen}
  aria-label="Send at"
  min="2026-12-01T00:00"
  minuteStep={5}
  name="when"
/>
```

Props: `mode` (both by default, or `date`, `time`), `value` (an ISO string such as `2026-12-10T09:00`), `defaultValue`, `onValueChange`, `min`, `max`, `hourCycle` (12 or 24), `locale`, `minuteStep` (1, 5, 10, 15 or 30), `intro` (default true), `disabled`, `readOnly`, `name`, `form`.

### GlassSlideToConfirm

Drag the thumb to the end to run `onConfirm`; let go early and it springs back. Return a promise and the track stays pending until that settles. A rejection sends the thumb back with `errorLabel` and calls `onConfirmError`.

```tsx
<GlassSlideToConfirm onConfirm={send} pendingLabel="Sending" successLabel="Sent">
  Slide to send $240
</GlassSlideToConfirm>
```

Its content is the instruction, as text, and the slider's name. `icon` is the thumb's icon at rest.

Props: `size` (`sm`, `md`, `lg`, `xl`: 40 to 96 px high, default `md`), `pendingLabel`, `successLabel`, `errorLabel`, `threshold` (default 0.9), `resetAfter` (ms), `hint` and `shimmer` (default true), `icon`, `color`, `ink`, `fill` (default true), `mirror`, `disabled`, `tier`.

## Tempo

`setGlassTempo('quick')` plays the motion of the whole page faster: a popup opens in 250 ms, not 400. A `tempo` prop on a component is over the page's. `useGlassTempo()` is the page's tempo as an accessor, for motion of your own; given an accessor of a component's own tempo, that one comes first.

```tsx
import { setGlassTempo, useGlassTempo } from '@skylence-ai/liquidglass-solid'

function Tempo() {
  const tempo = useGlassTempo()
  return <button onClick={() => setGlassTempo(tempo() === 'quick' ? 'default' : 'quick')}>Tempo: {tempo()}</button>
}
```

## Markup

The components render the same markup on the server and the client; the glass is added after hydration, because Solid runs effects on the client only. The package ships a browser build, a server build and, under the `solid` export condition, its source with the JSX kept, as Solid libraries do. MIT.
