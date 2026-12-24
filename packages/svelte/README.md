# @skylence-ai/liquidglass-svelte

Svelte 5 binding for [liquidglass](https://github.com/skylence-org/liquidglass): a `<Glass>` div, a `<GlassButton>` and a `<GlassCard>` that draw themselves over an optional backdrop, and the form controls: `<GlassSwitch>`, `<GlassSlider>`, `<GlassCheckbox>`, `<GlassInput>`, `<GlassTabs>`, `<GlassTabBar>`, `<GlassCounter>` and `<GlassBadge>`. The composites are `<GlassAccordion>`, `<GlassToaster>` with `toast()`, `<GlassActionButton>`, `<GlassButtonGroup>`, `<GlassDialog>` and `<GlassSearch>`. The ones that open and slide are `<GlassPopover>`, `<GlassMenu>`, `<GlassDropdownMenu>`, `<GlassSelect>`, `<GlassDateReel>` and `<GlassSlideToConfirm>`.

```sh
npm install @skylence-ai/liquidglass-svelte
```

```svelte
<script lang="ts">
  import '@skylence-ai/liquidglass-svelte/glass.css'
  import { Glass } from '@skylence-ai/liquidglass-svelte'

  let image = $state<HTMLImageElement | null>(null)
</script>

<div class="relative">
  <img bind:this={image} src="/hero.jpg" alt="" />
  <Glass backdrop={image} class="absolute inset-x-8 bottom-8 h-20 rounded-full" />
</div>
```

The backdrop is the element itself, here the variable of a `bind:this`: the glass is made when the element is set. `<Glass>`, `<GlassButton>`, `<GlassCard>` and the `glass` attachment also take a CSS selector, as Liquid Glass UI's components do: `backdrop="body"` refracts what the page holds behind the glass, in the closest ancestor that matches. `<Glass interactive>` swells under the mouse and lights up under a press, as Liquid Glass UI's buttons do (webgl2 tier); with `pull` too, a held pointer drags it a little way, stretched, and it swings back. The glass sets `data-glass-tone` to `light` or `dark`, so its text can follow: `class="data-[glass-tone=dark]:text-white"`. `<Glass material="tinted">` is glass in its own background colour, with no backdrop.

`<GlassButton>` is a real `<button type="button">` that is the glass, interactive by default, after Liquid Glass UI's GlassButton. Its sizes and its look before the glass draws come from `glass.css`, so it needs no Tailwind; your own classes override them. Its text follows the glass's tone by itself. The label is its content and the icon is a snippet.

```svelte
<GlassButton backdrop={image} size="xl" tint={0} iconPosition="start" onclick={play}>
  {#snippet icon()}<PlayIcon />{/snippet}
  Play
</GlassButton>
```

Tinted, it needs no backdrop: the glass is the button's own background colour.

```svelte
<GlassButton material="tinted" class="bg-blue-500 text-white">Save</GlassButton>
```

Props: `size` (`sm`, `md`, `lg`, `xl`: 32 to 64 px high, default `md`), `icon` (a snippet), `iconPosition` (`start` or `end`, default `end`), `material` (`clear` or `tinted`, default `clear`), `backdrop`, `interactive` (default true), `pull` (hold and drag: it follows the pointer a little way, stretches along the pull and swings back when let go; default true, as theirs), `tint`, `refraction`, `tier`, `live`, `tempo` (see [Tempo](#tempo)), `bind:ref` for the element; everything else goes to the `<button>`. A `style` that changes is applied declaration by declaration, so it leaves what the glass writes on the element alone.

For glass on an element of your own, such as a router link, use the `glass` attachment and give the element `data-glass` and `data-glass-button` (and `data-glass-material="tinted"` for tinted glass's first paint):

```svelte
<a href="/docs" data-glass data-glass-button data-glass-size="lg" {@attach glass({ backdrop: image, interactive: true })}>Docs</a>
```

`glass(options)` is made again when an option changes and taken off when the element goes. `glassAction` is the same as an action (`use:glassAction={{ backdrop: image }}`), for code that has no attachments. Attachments need Svelte 5.29 or later.

`<GlassCard>` is a `<div data-glass-card>` your content sits on, after Liquid Glass UI's GlassCard: it frosts and tints what lies behind it (`backdrop`) and its rim pulls it in; `material="tinted"` is the card's own background colour. It stays still under the pointer; a press only lights it. Props: `material`, `tint` (default 0.85, 0.62 on a dark page), `blur` (the frost, default 3 px), `live`, `optics` (lines along the rim, frost mix, bend, saturation), `backdrop`, `tier`; everything else goes to the `<div>`. Size and padding are yours.

```svelte
<GlassCard backdrop={image} class="w-64 p-5">Istanbul, 16°</GlassCard>
```

## Form controls

Each of these is a native element inside its glass, so focus, the keys, labels and forms are the browser's. Bind the prop that holds the value, or leave the control its own value with a `default…` prop; the callback hears a change either way. `class` and `style` go to the outside of the control and everything else to its `<input>`, which `bind:ref` has.

A plain `checked={on}` or `value={text}` sets the control whenever it changes, and the user can still move it away, as with Svelte's own inputs. To have the last word on every change, bind a pair of functions: a change the setter does not take is put back.

```svelte
<GlassSwitch bind:checked={() => on, (next) => { if (allowed) on = next }} />
```

### GlassSwitch

A real `<input type="checkbox" role="switch">` inside a glass track.

```svelte
<label><GlassSwitch bind:checked={wifi} name="wifi" /> Wi-Fi</label>
```

Props: `checked` (bindable), `defaultChecked`, `onCheckedChange`, `size` (`sm`, `md`, `lg`: 22 to 36 px high, default `md`), `color` (a hex, rgb() or named colour), `lensScale`, `refraction`, `knobBounce`, `pressSpeed`, `pressBounce`, `tier`.

### GlassSlider

A real `<input type="range">` inside a glass track. `label` (text or a snippet) and `showValue` add a row above it: the label, and the value on rolling drums.

```svelte
<GlassSlider bind:value={volume} label="Volume" showValue name="volume" />
```

Props: `value` (bindable), `defaultValue`, `onValueChange`, `label`, `showValue`, `size` (`sm`, `md`, `lg`, `xl`: 8 to 26 px high, default `md`), `color`, `restFrost`, `lensScale`, `refraction`, `pressSpeed`, `pressBounce`, `tier`. `min`, `max` and `step` are the input's.

### GlassCheckbox

A real `<input type="checkbox">` covering a box under a glass cap.

```svelte
<label><GlassCheckbox bind:checked={remember} name="remember" /> Remember me</label>
```

Props: `checked` (bindable), `defaultChecked`, `onCheckedChange`, `size` (`sm`, `md`, `lg`: 18 to 28 px, default `md`), `shape` (`rounded` or `circle`), `color`, `swell`, `pressSpeed`, `pressBounce`, `tier`.

### GlassInput and GlassInputError

A real `<input>` in a pill of glass. `start` and `end` (text or a snippet) stand before and after the text, and pressing them focuses it.

```svelte
<form>
  <GlassInput bind:value={email} type="email" name="email" required aria-label="Email">
    {#snippet start()}<MailIcon />{/snippet}
  </GlassInput>
  <GlassInputError match="valueMissing">Enter your email.</GlassInputError>
</form>
```

Props: `value` (bindable, always text once the user has typed), `defaultValue`, `onValueChange`, `start`, `end`, `size` (`sm`, `md`, `lg`: 32 to 48 px high, default `md`), `clearable` (default true), `clearLabel` (default `Clear`: say it in your page's language), `shake`, `tint`, `blur`, `optics`, `backdrop` (an element), `live`, `tier`, `inputClass`. The field is 18rem wide until a class or a style says otherwise.

`<GlassInputError>` goes right after the field, in the same parent, and takes no room there. `match` says which problem it is the message for: a validity flag, `true` for an error of your own (`aria-invalid` on the input), or none for any. `hideAfter` is how long the pill stays in ms (default 2000, `0` keeps it while the value is wrong), and `onShownChange` hears it come and go.

### GlassTabs

A tab list whose selected tab is a pill that slides to the chosen one as a lens. It has one tab stop, and the arrow keys, Home and End move between the tabs. The panels go inside, a `<GlassTabPanel>` for each tab that has one.

```svelte
<GlassTabs
  bind:value={range}
  aria-label="Range"
  options={[
    { value: 'day', label: 'Day' },
    { value: 'week', label: 'Week' },
  ]}
>
  {#snippet icon(option)}<RangeIcon name={option.value} />{/snippet}
  <GlassTabPanel value="day">…</GlassTabPanel>
  <GlassTabPanel value="week">…</GlassTabPanel>
</GlassTabs>
```

Props: `options` (`value`, `label`, `disabled`, `aria-label`), `value` (bindable; `null` selects none), `defaultValue`, `onValueChange`, `orientation` (`horizontal` or `vertical`; left out, as the tabs lie on the page), `activation` (`automatic`, or `manual`: Enter or Space selects), `name` (submits the value with a form), `size` (`sm`, `md`, `lg`), `tier`. The `icon` and `label` snippets get the option. Everything else goes to the tab list.

### GlassTabBar

A tab bar of glass: icons over labels, whose selected tab is a pill. A press lifts the pill into a lens that follows the pointer along the bar and settles on the tab it is let go over, and the bar stretches after a pointer that leaves it. It is a tab list like `GlassTabs`, with one tab stop, the arrow keys, Home and End. The panels go inside, a `<GlassTabBarPanel>` for each tab that has one; they come before the bar in the page.

```svelte
<GlassTabBar
  bind:value={place}
  aria-label="Main"
  backdrop={photo}
  items={[
    { value: 'home', label: 'Home' },
    { value: 'search', label: 'Search' },
  ]}
>
  {#snippet icon(item)}<PlaceIcon name={item.value} />{/snippet}
  <GlassTabBarPanel value="home">…</GlassTabBarPanel>
  <GlassTabBarPanel value="search">…</GlassTabBarPanel>
</GlassTabBar>
```

Give it a `backdrop` to draw the glass and the lens. Without one, without WebGL2 and under reduced motion the pill moves to the chosen tab without a lens.

Props: `items` (`value`, `label`, `disabled`), `value` (bindable; `null` selects none), `defaultValue`, `onValueChange`, `activation` (`automatic`, or `manual`: Enter or Space selects), `name` (submits the value with a form), `backdrop`, `tint`, `live`, `tier`. The `icon` and `label` snippets get the item. Everything else goes to the bar. Restyle it with `--glass-tab-bar-accent`, `--glass-tab-bar-ink`, `--glass-tab-bar-pill` and `--glass-tab-bar-ring`.

### GlassCounter

A number whose digits roll to each new `value`. It is no glass, so it is the same with WebGL2 off. The number is on the page before any script has run and is read out as one text.

```svelte
<GlassCounter value={visitors} locales="en-US" format={{ maximumFractionDigits: 0 }} />
```

Props: `value`, `follow` (the drums turn the way the value went; without it, always onward), `locales` and `format` (as `Intl.NumberFormat` takes them). Pass `locales` for the same text on the server and in the browser.

### GlassBadge

A `label` that flows through the badge, a `count` or a `dot`. Its text is in the page for assistive technology. The label is a prop and not the badge's content: the glass draws it, and a snippet has no text to read.

```svelte
<GlassBadge label="New" />
<GlassBadge count={unread} max={99} hideZero announce aria-label={`${unread} unread messages`} color="#ef4444" />
<GlassBadge variant="dot" aria-label="Online" />
```

Props: `variant`, `label`, `count`, `max` (default 99: over it, "99+"), `hideZero` (hides it at 0), `speed`, `tint`, `dotColor`, `color`, `announce` (makes it a live region), `tier`.

## Composites

As with the form controls, bind the prop that holds the state (`bind:value`, `bind:open`, …), or leave the component its own with a `default…` prop; the callback hears a change either way.

### GlassAccordion

Pills that each grow into a card, or (`variant="tiles"`) a block of tiles that part to let one open. Each trigger is a `<button>` in an `<h3>`.

```svelte
<GlassAccordion bind:value={open} backdrop={image}>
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

Props of `GlassAccordion`: `variant`, `multiple`, `collapsible` (default true), `value` (an array, bindable), `defaultValue`, `onValueChange`, `bounce`, `tempo`, `tint`, `blur`, `optics`, `backdrop` (an element), `live`, `tier`.

### GlassToaster and toast

`<GlassToaster>` is the stack, mounted once near the root. It renders nothing in place: the stack stands in the top layer. `toast()` shows a toast from anywhere, a component or not.

```svelte
<GlassToaster side="bottom" align="center" labels={{ close: 'Fermer' }} />
```

```ts
import { toast } from '@skylence-ai/liquidglass-svelte'

toast('Event created')
toast.success({ title: 'Changes saved', description: 'Friday at 10:00' })
toast.promise(save(), { loading: 'Saving…', success: 'Saved', error: 'Could not save' })
```

`toast()` returns the toast's id, for `toast.update(id, …)` and `toast.dismiss(id)`. One asked for before a toaster has mounted is shown when it does. On the server `toast()` does nothing: call it in the browser.

Props: `side`, `align`, `offset`, `maxVisible`, `duration`, `expanded` (bindable), `defaultExpanded`, `onExpandedChange`, `container`, `title`, `labels`, `shortcut`, `gather` (default true: the page leans in towards a toast as it arrives), `tint`, `blur`, `optics`, `backdrop` (an element), `live`, `tier`. The toasts that are showing stay when a prop changes, except for `container`, which is another stack.

### GlassActionButton

A `<button>` that runs `onAction` and shows how it went. Return a promise and it stays pending until that settles. A rejection returns it to idle with `errorLabel` and calls `onActionError`.

```svelte
<GlassActionButton label="Save" pendingLabel="Saving" successLabel="Saved" onAction={save} />
```

The label is a prop and not the button's content, as the badge's is. The `icon` snippet is the icon at rest.

Props: `label`, `onAction`, `onActionError`, `size` (`sm`, `md`, `lg`: 32 to 48 px high, default `md`), `pendingLabel`, `successLabel`, `errorLabel`, `resetAfter` (ms), `resetKey` (a new one cuts off a running action and returns to idle), `sweep` (`true`, or `{ change, from, colors, tune }`: the page turns behind a band on a success, and what `change` writes to your state is on the page by the time the band shows it), `refraction`, `bevel`, `tint`, `material`, `backdrop` (an element or a selector), `live`, `pull`, `tier`.

### GlassButtonGroup

Buttons joined in one body of glass, with one tab stop.

```svelte
<GlassButtonGroup bind:value={align} selection="single" aria-label="Alignment">
  <GlassButtonGroupItem value="left" aria-label="Left"><LeftIcon /></GlassButtonGroupItem>
  <GlassButtonGroupSeparator />
  <GlassButtonGroupItem value="right" reveal="Right"><RightIcon /></GlassButtonGroupItem>
</GlassButtonGroup>
```

Props: `selection` (`none`, `single`, `multiple`), `value` (an array of item values, bindable), `defaultValue`, `onValueChange`, `size` (`sm`, `md`, `lg`, default `md`), `orientation`, `loop`, `disabled`, `tempo` (marked on the group, for your own CSS), `frame`, and the glass options (`material`, default `tinted`, `refraction`, `bevel`, `tint`, `backdrop`, `live`, `interactive`, `pull`, `tier`). An item takes `value` and `reveal`, a word that opens beside its icon. `GlassButtonGroupText` is text between the buttons.

A group that holds other groups is a frame: it has no body of its own. It finds that out as they mount. Svelte's server writes the outer tag before it reaches the groups inside, so give that group `frame` for the right markup before any script has run.

### GlassDialog

A native `<dialog>` with a pane of card glass.

```svelte
<GlassDialog bind:open>
  <GlassDialogTrigger>Rename</GlassDialogTrigger>
  <GlassDialogContent>
    <GlassDialogTitle>Rename Board</GlassDialogTitle>
    <GlassDialogDescription>Everyone on the team will see the new name.</GlassDialogDescription>
    <GlassDialogFooter>
      <GlassDialogClose>Cancel</GlassDialogClose>
      <GlassDialogClose variant="solid" action={save}>Save</GlassDialogClose>
    </GlassDialogFooter>
  </GlassDialogContent>
</GlassDialog>
```

`GlassDialog` takes `open` (bindable), `defaultOpen`, `onOpenChange` (also given `{ reason, returnValue }`), `modal` (`true`, `false` or `'trap-focus'`) and `alert`. `GlassDialogTrigger` is a `GlassButton` with its props. For a button of your own, give it a `child` snippet and spread what that gets:

```svelte
<GlassDialogTrigger>
  {#snippet child(props)}<button {...props}>Rename</button>{/snippet}
</GlassDialogTrigger>
```

`GlassDialogContent` takes `dim` (0 to 1), `tint`, `blur`, `optics`, `backdrop` (an element), `live`, `tier`, `inline`, `closeOnEscape` and `closeOnOutsidePress`; its width is a class of yours. With `modal={false}` it is moved to the body once mounted, so the server renders none. `GlassDialogClose` takes `variant` (`quiet`, `solid`, `destructive`), `value` (the `returnValue`) and `action`, whose promise keeps the dialog open until it settles. `GlassDialogIcon` stands over the title.

### GlassSearch

A search field that looks in several layers at once and grows over its results: a combobox on a native `<input>`.

```svelte
<GlassSearch
  label="Search"
  layers={[
    { value: 'people', label: 'People', items: [{ value: 'ada', label: 'Ada Lovelace' }] },
    { value: 'docs', label: 'Docs', search: (query, signal) => fetchDocs(query, signal) },
  ]}
  onAction={(item, layer) => open(layer.value, item.value)}
>
  {#snippet icon(layer, item)}<LayerIcon name={item?.value ?? layer.value} />{/snippet}
</GlassSearch>
```

The `icon` snippet draws the icon of a layer, and of a result when it is given the item too. `empty` (text or a snippet) is what shows when nothing matches.

Props: `layers`, `label`, `placeholder`, `name`, `disabled`, `onAction` (a promise it returns keeps the text until it settles), `query` (bindable), `defaultQuery`, `onQueryChange`, `layer` (bindable; `null` is every layer), `defaultLayer`, `onLayerChange`, `layersAfter` (ms at rest before the layers come out, default 2000), `arrive`, `empty`, `status` (what a screen reader is told of the results, given how many there are; default `No results`, `1 result`, `2 results`), `limit` (default 50), `tempo`, `material`, `tint`, `blur`, `optics`, `backdrop` (an element or a selector), `tier`.

## Popups, reels and slides

A popover, a menu and a dropdown menu each have a root that holds whether they are open: `open` (bindable) or `defaultOpen`, `onOpenChange` (also given `{ reason }`), and `tempo` (see [Tempo](#tempo)). Their trigger is a `GlassButton` with its props, or a button of your own through a `child` snippet, as in [GlassDialog](#glassdialog). Their content is a card of glass in the browser's top layer, placed against the trigger and flipped when there is no room. It takes `side`, `align`, `sideOffset`, `alignOffset`, `closeOnEscape`, `closeOnOutsidePress` (`false` also keeps it open when focus moves on), `tint`, `blur`, `optics`, `backdrop` (an element), `live` and `tier`. Do not make the content itself a scroll box: put one inside it.

### GlassPopover

```svelte
<GlassPopover>
  <GlassPopoverTrigger>Remind me</GlassPopoverTrigger>
  <GlassPopoverContent>
    <GlassPopoverTitle>Remind me</GlassPopoverTitle>
    <GlassPopoverDescription>About this message.</GlassPopoverDescription>
    <GlassPopoverClose variant="solid" onclick={() => remind(60)}>In an hour</GlassPopoverClose>
  </GlassPopoverContent>
</GlassPopover>
```

The content is 18rem wide until a class or a style says otherwise, and `over` (`edge` or `center`) lays it over the trigger. `GlassPopoverClose` takes `variant` (`quiet` or `solid`); your `onclick` runs first, and `event.preventDefault()` in it keeps the popover open.

### GlassMenu

The items take focus one at a time: the arrow keys, Home, End, or typing the start of a word.

```svelte
<GlassMenu>
  <GlassMenuTrigger>View</GlassMenuTrigger>
  <GlassMenuContent>
    <GlassMenuItem onSelect={copy}>Copy <GlassMenuShortcut>⌘C</GlassMenuShortcut></GlassMenuItem>
    <GlassMenuCheckboxItem bind:checked={grid}>Grid</GlassMenuCheckboxItem>
    <GlassMenuSeparator />
    <GlassMenuGroup>
      <GlassMenuLabel>Align</GlassMenuLabel>
      <GlassMenuRadioGroup bind:value={align}>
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

An item calls `onSelect` and the menu closes; `event.preventDefault()` keeps it open. An item takes `value` (told as `event.detail.value`), `disabled` and `destructive`. A checkbox item has `checked` (bindable), `defaultChecked` and `onCheckedChange`, a radio group `value` (bindable), `defaultValue` and `onValueChange`. A press on either leaves the menu open, unless the item has `data-close-on-select`. `GlassMenuContent` also takes `loop` (default true).

### GlassDropdownMenu

The same menu, centred on its button and 12 px clear of it. `over="edge"` or `over="center"` on `GlassDropdownMenu` lays it over the button.

```svelte
<GlassDropdownMenu>
  <GlassDropdownMenuTrigger>Options</GlassDropdownMenuTrigger>
  <GlassDropdownMenuContent>
    <GlassDropdownMenuItem onSelect={rename}>Rename</GlassDropdownMenuItem>
    <GlassDropdownMenuSeparator />
    <GlassDropdownMenuItem destructive onSelect={remove}>Delete</GlassDropdownMenuItem>
  </GlassDropdownMenuContent>
</GlassDropdownMenu>
```

### GlassSelect

A native `<select>` with a glass button and list in front of it, so the form, the label, `required` and `disabled` are the browser's.

```svelte
<GlassSelect
  bind:value={role}
  label="Role"
  placeholder="Pick a role"
  name="role"
  options={[
    { value: 'admin', label: 'Admin' },
    { label: 'Guests', options: [{ value: 'guest', label: 'Guest' }] },
  ]}
/>
```

Props: `options` (`value`, `label`, `disabled`, `group`, or groups of them), `label` (text or a snippet), `value` (bindable), `defaultValue`, `onValueChange`, `onOpenChange` (the list opened or closed), `placeholder`, `search`, `empty`, `status`, `name`, `required`, `disabled`, `sideOffset` (default 12), `tempo`, `tint`, `blur`, `backdrop` (an element), `live`, `tier`. `bind:ref` is the `<select>`; every other attribute goes to the wrapper.

For a long list, give an option a `group`: the options with the same one stand together under its name, as an `<optgroup>` in the native select. `search` puts a field over the list that narrows it as you type, by an option's label or its group's name, whatever the case and accents; its text is the field's placeholder and its name. `empty` shows when nothing matches (default `No results`), and `status` is what a screen reader is told, given how many match (``status={(n) => `${n} gevonden`}``; default `empty`, `1 result`, `2 results`).

### GlassDateReel

Date and time on reels that turn, each with a number input over it. It is no glass, so it is the same with WebGL2 off. The reels are made in the browser: the server's markup does not depend on the date or the language.

```svelte
<GlassDateReel bind:value={when} aria-label="Send at" min="2026-12-01T00:00" minuteStep={5} name="when" />
```

Props: `mode` (both by default, or `date`, `time`), `value` (bindable, an ISO string such as `2026-12-10T09:00`), `defaultValue`, `onValueChange`, `min`, `max`, `hourCycle` (12 or 24), `locale`, `minuteStep` (1, 5, 10, 15 or 30), `intro` (default true), `disabled`, `readOnly`, `name`, `form`.

### GlassSlideToConfirm

Drag the thumb to the end to run `onConfirm`; let go early and it springs back. Return a promise and the track stays pending until that settles. A rejection sends the thumb back with `errorLabel` and calls `onConfirmError`.

```svelte
<GlassSlideToConfirm label="Slide to send $240" pendingLabel="Sending" successLabel="Sent" onConfirm={send} />
```

`label` is the instruction, as text, and the slider's name. The `icon` snippet is the thumb's icon at rest.

Props: `size` (`sm`, `md`, `lg`, `xl`: 40 to 96 px high, default `md`), `pendingLabel`, `successLabel`, `errorLabel`, `threshold` (default 0.9), `resetAfter` (ms), `hint` and `shimmer` (default true), `color`, `ink`, `fill` (default true), `mirror`, `disabled`, `tier`.

## Tempo

`setGlassTempo('quick')` plays the motion of the whole page faster: a popup opens in 250 ms, not 400. A `tempo` prop on a component is over the page's. `pageTempo.current` is the page's tempo as state, for motion of your own: read in a template, a `$derived` or an effect, it follows every change.

```svelte
<script lang="ts">
  import { pageTempo, setGlassTempo } from '@skylence-ai/liquidglass-svelte'
</script>

<button onclick={() => setGlassTempo(pageTempo.current === 'quick' ? 'default' : 'quick')}>
  Tempo: {pageTempo.current}
</button>
```

## Markup

The components render the same markup on the server and the client; the glass is added after mount, so there is no tier in server-rendered HTML. MIT.
