# Reference pictures

Screenshots of Liquid Glass UI's own button glass (bilalgursen/liquid-glass at ce60ac1: a
`GlassLayer` with its defaults in a 240 × 80 px `rounded-full` host), taken in Playwright's
Chromium at device pixel ratio 1 in an 800 × 600 window, clipped to the top-left 420 × 420 px.
The page is four 200 px squares (#ff0000, #00ff00, #0000ff, #ffff00) in a 400 px block, in flow.

- `button-light.png`: white page, the glass at (80, 160).
- `button-dark.png`: page #1c1c1e, the glass at (120, 330), past the squares' bottom edge.
- `button-pressed.png`: white page, the glass at (40, 150) with `pull={false}`, the mouse moved to
  (200, 180), rested 1.5 s, then held down 2.5 s (`PRESS=200,180 node shot.mjs`).

Taken on Playwright's clock with `tools/reference/clockshot.mjs` (16 ms frames, as the tests step
ours), tinted glass being `material="tinted"` in a host whose background is #3b82f6:

- `tinted-light.png`: white page, the tinted glass at (80, 160), at rest.
- `tinted-dark.png`: page #1c1c1e, the tinted glass at (120, 330), at rest.
- `tinted-pressed.png` and `tinted-pressed-dark.png`: white and #1c1c1e pages, the tinted glass at
  (40, 150), hovered at (200, 180) for 1.5 s, then held down 2.5 s.
- `button-pulled.png`: white page, clear glass at (40, 150) with its pull, pressed at (270, 190),
  dragged 40 px right over 19 frames and held for 13 (`PRESS=270,190 node clockshot.mjs 'x=40&y=150'
  out.png drag`).
- `tinted-pulled.png`: the same drag, the glass tinted.

Their card, the harness's `/` (a `GlassCard` of 200 × 200 px at (100, 100), in a block laid out as
theirs: `reference.spec.ts` lays its page out the same, as Chromium draws the card's blurred CSS
shadow up to 2 levels apart at 2 device px per CSS px otherwise):

- `card-light.png`, `card-dark.png`: white page and page #1c1c1e (`?bg=1c1c1e`, dark colour
  scheme), at rest (`node shot.mjs <url> <out.png> 1 light|dark`).
- `card-light@2x.png`, `card-dark@2x.png`: the same at device pixel ratio 2 (840 × 840 px): the
  frost then has a pass of its own, from a picture of the page half the size.
- `card-tinted-light.png`, `card-tinted-dark.png`: tinted (`?material=tinted&fill=%233b82f6`).
- `card-pressed.png`, `card-pressed-dark.png`: hovered at (170, 180) for 1.5 s, then held down
  2.5 s, on the clock (`PAGE= PRESS=170,180 node clockshot.mjs '' out.png press`): the light under
  a press, which a card takes alone.

`reference.spec.ts` draws the same scene with this kit and compares the two.

Their Switch, the harness's `/switch.html` (md: a 28 px track, its canvas 120 × 112 px at 40, 40), taken with
`tools/reference/switch.mjs theirs` on Playwright's clock, light and dark (`theme=dark`), at 1 and 2 (`@2x`) device px per
CSS px, clipped to the canvas: `switch-off-*.png` and `switch-on-*.png` at rest (`rest`, `CHECKED=1 rest`),
`switch-pressed-*.png` held down on the knob for 1.2 s (`press`), `switch-dragged-*.png` dragged half its travel
(`drag`). `switch-traces.json` holds the Lens block of every frame of their `toggle` and `release` traces (light, 1 device
px per CSS px): the members that change, and the first block whole. `switch.spec.ts` compares ours with both.

Their RangeSlider, the harness's `/slider.html` (md: a 12 px track 320 px long at 50 of 0 to 100, its canvas 380 × 113 px at
40, 40), taken with `tools/reference/slider.mjs theirs` the same way: `slider-rest-*.png` at rest, `slider-pressed-*.png` held
down on the thumb for 1.2 s (`press`), `slider-dragged-*.png` dragged 60 px and held (`drag`). `slider-traces.json` holds the
Lens block of every frame of their `release` (a drag let go) and `key` (Page Up) traces. `slider.spec.ts` compares ours with
both.

Their GlassSlideToConfirm, the harness's `/slide.html` (md: a 48 px track 320 px long, its thumb 40 px, `shimmer` and `hint` off,
labels `Slide to send $240`, `Sending`, `Sent`, the page's top left 420 × 160 px with the track at 40, 40), taken with
`tools/reference/slide.mjs theirs` on Playwright's clock with the CSS animations off (`[data-glass-in]` and
`[data-glass-spin]`) and 500 ms of real time before the picture, because the thumb's colour is a CSS transition: `slide-rest-*.png`,
`slide-hover-*.png`, `slide-focus-*.png` (Tab), `slide-press-*.png` (held for 480 ms), `slide-drag-*.png` (120 px right
over 12 frames, held 800 ms), `slide-release-*.png` (the drag let go, 1 s) and `slide-success-*.png` (dragged to the end,
3.2 s), light and dark at 1 device px per CSS px, and `rest`, `press`, `drag` and `success` at 2 (`@2x`); at 1, light:
`slide-bare-success-light.png` (`FILL=0`), `slide-xl-press-light.png` and `slide-sm-success-light.png` (`SIZE=`), and at 1,
dark: `slide-bare-press-dark.png`. `slide-traces.json` holds the shader's uniforms on every frame of their `drag`, `release`
and `key` (Tab, then Enter held 3.2 s) traces (light, 1 device px per CSS px): the members that change, and the first block
whole. A `success` picture is compared settled only: their React state commits on a frame that varies by one from run to run.
`slide-glass.spec.ts` compares ours with all of it.

Their Checkbox, the harness's `/checkbox.html` (md: a 22 px box, its canvas 40 × 57 px at 40, 40), taken with
`tools/reference/checkbox.mjs theirs` the same way: `checkbox-off-*.png` and `checkbox-on-*.png` at rest (`rest`, `CHECKED=1
rest`), `checkbox-pressed-*.png` and `checkbox-pressed-on-*.png` held down on the box for 1.2 s (`press`, `CHECKED=1
press`), light and dark, at 1 and 2 device px per CSS px; at 2, light: `checkbox-circle-light@2x.png` and
`checkbox-circle-pressed-light@2x.png` (`SHAPE=circle`), `checkbox-sm-light@2x.png` and `checkbox-lg-light@2x.png`
(`SIZE=`); at 1, light: `checkbox-red-light.png` (`COLOR=#ff0000`), and `checkbox-toggled-light.png` and
`checkbox-untoggled-light.png`, the end of `toggle` (checked by a click) and of `CHECKED=1 toggle`. `checkbox-traces.json`
holds the Lens block of every frame of their `toggle`, `CHECKED=1 toggle` (`untoggle`) and `key` (Space) traces, as the
switch's. `src/checkbox.json` holds the blocks `checkbox-look.test.ts` compares (rest, checked, pressed; light and dark; 1
and 2; round, small and large). `checkbox.spec.ts` compares ours with all of them.
