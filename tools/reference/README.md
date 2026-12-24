# Comparing with Liquid Glass UI

How the webgl2 tier was matched to Liquid Glass UI's button glass, and how to check it again.

`harness/` is a small Vite app that draws Liquid Glass UI's own glass over the four-colour scene
the tests use. It needs the kit's files, which are not in this repository: copy them from
[bilalgursen/liquid-glass](https://github.com/bilalgursen/liquid-glass) at
`ce60ac1563d41a28db965233eeb793e6608b7774` (MIT):

```sh
cd tools/reference/harness
mkdir -p src/kit
for f in engine.ts dom-snapshot.ts glass-gather.ts glass-layer.tsx glass-card.tsx; do
  curl -fsSL "https://raw.githubusercontent.com/bilalgursen/liquid-glass/ce60ac1563d41a28db965233eeb793e6608b7774/src/components/liquid-glass/$f" -o "src/kit/$f"
done
npm init -y && npm i vite@8 @vitejs/plugin-react react@19 react-dom@19 tailwindcss @tailwindcss/vite
npx vite   # http://localhost:5199
```

The switch page needs their controls too (`src/components/liquid-glass/controls/`, the whole folder, into
`src/kit/controls/`) and the UI SDK their Switch is built on: `npm i @ui-sdk/core@0.1.0-beta.13 @ui-sdk/react@0.1.0-beta.13`.

Pages: `/` is their Card, `/button.html` their button glass (`?w=`, `?h=`, `?r=` for size and corner
radius, `?x=`, `?y=` for its place, `?bg=` for the page colour, `?pull=0` to leave out the pull of a
held button, `?material=tinted&fill=<css colour>` for tinted glass in that background colour, and
`?border=<css border>`). `/button-group.html` is their GlassButtonGroup (`glass-button-group.tsx` and `glass-popup.tsx` into `src/kit/`, and `npm i @ui-sdk/core@0.1.0-beta.13 @ui-sdk/react@0.1.0-beta.13`): three icon items with a separator, `?x=`, `?y=`, `?size=sm|md|lg`, `?orientation=vertical`, `?material=tinted&fill=`, `?words=1` (the first item has a word). `/switch.html` is their Switch alone, its canvas's top left corner at 40, 40 (`?checked=1`,
`?theme=dark`, `?size=sm|md|lg`, `?color=`, `?n=` for that many in a grid of four across). On `/`, their 200 × 200 GlassCard at 100, 100, `?bg=`, `?material=tinted&fill=`,
`?tint=` and `?blur=` do the same for the card. Their glass only sees content laid out in the page's
flow, so the scene is four squares in flow.

The scripts run in Playwright's Chromium at an 800 × 600 window:

- `node shot.mjs <url> <out.png> [dpr] [light|dark]` takes a 420 × 420 screenshot. With `PRESS=x,y`
  the mouse first goes there, rests and holds down until the glass rests.
- `node clockshot.mjs <query> <out.png> <rest|press|drag> [dpr]` (`PAGE=` for `/`, their card) takes the same picture of their
  button glass on Playwright's clock, after a press (`PRESS=x,y`, as `reference.spec.ts` steps
  ours) or at the end of a drag's hold. The tinted and pulled pictures in
  `packages/core/e2e/reference` come from it.
- `node px.mjs <a.png> [b.png]` prints sample pixels, and with two pictures the difference (max,
  mean, pixels more than 2 apart).
- `node lean.mjs pictures [outdir]` compares the page lean with theirs (`glass-gather.ts`, bundled from `harness/src/kit` with esbuild, no dev server: `engine.ts`, `dom-snapshot.ts` and `glass-gather.ts` are all it needs; `KIT=` names another folder). Both pages are the same 800 × 600 markup; each case leads the lean with the same `lean` and `ripple` values (`leanPage`, no clock), waits 900 ms, takes a screenshot of each and prints, per case, the uniforms that differ between the two draws and the difference of the two pictures (max and mean over the channels, and how many channels are more than 2 and more than 16 apart). `SNAPSHOT=1` takes html-in-canvas away from ours, so that both pictures of the page are painted by dom-snapshot: then the pictures are identical (max 0; the 240 px case max 1). Without it, Chromium's own picture of the page sets text a pixel or so apart from dom-snapshot's, and that is all that differs.
- `node lean.mjs trace [outdir]` runs `gatherPage` in both pages in real time, records every uniform each draws with (`uGather`, `uHaze`, `uFront`, `uRing`) and compares the curves: frame counts, duration, and the largest difference after ours is shifted by the offset (at most 17 ms, as the first frames are not on one instant) that makes them closest. `trace.json` in the output folder has every frame.
- `node sweep.mjs pictures [outdir]` compares the sweep with theirs (`glass-sweep.ts`, bundled with esbuild from `KIT=`, which also needs `glass-wave-model.ts`, `glass-wave-renderer.ts` and `glass-gather.ts`): the same 800 × 600 page turned behind a wave from the top and from the centre, with the same numbers (`gather` 400, `snap` 300, `run` 1400, `release` 300), in real time. A picture of each is taken 200, 500, 800 and 1100 ms after the wave's first draw, and the wave's own values (the `uF` array) at that moment are read beside it. Printed: the difference of the two pictures (mean and max over the channels, the share more than 16 apart) and how far the `uF` values were apart (the two pages' frames are not on one instant, and the wave moves 1 to 2 px a ms, so a few px apart is the phase). `SNAPSHOT=1` takes html-in-canvas away from ours so that both pictures of the page are painted by dom-snapshot; without it ours paints what dom-snapshot does not (CSS filters), as in the lean. Last run with `SNAPSHOT=1`: mean difference 0.2 to 6.5 of 255 per channel (the largest, from the top at 800 ms, with the `uF` values 16 px apart), and the pictures show the same wave, blur, fringes and revealed page.
- `node sweep.mjs trace [outdir]` runs the sweep in both pages in real time, records every `uF` the wave is drawn with and compares the curves as `lean.mjs trace` does (ours shifted by at most 34 ms to the closest). Last run: from the top 202 frames of theirs and 201 of ours, drawn for 3594 and 3599 ms; from the centre 236 and 236, 4147 and 4145 ms; the values that move in px (the spine, the radius) are at most 1.6 px apart after the shift, every other value at most 0.35.
- `node worker.mjs run [outdir]` is a spike, reported and not promised: the sweep draws its wave on the main thread, and this asks whether it could draw it in a Worker. It bundles the sweep's own `wave-renderer.ts` and `wave-model.ts` for a Worker and for the page, hands the Worker an OffscreenCanvas (`transferControlToOffscreen`) and two ImageBitmaps for the two pictures, runs a 2 s wave in each of Chromium, Firefox and WebKit, once in the Worker and once on the main thread, while the main thread is busy 30 ms of every 50, and prints frames drawn, and the size of a screenshot at 0.5, 1 and 1.5 s (a page with nothing on it is a few kB). `node worker.mjs serve [port]` serves the same page to be judged by eye in any browser (`?where=worker` or `main`, `&busy=0` for an idle main thread). Last run: the renderer builds and draws in a Worker in all three, with requestAnimationFrame there too (frames in 2 s, Worker against main thread: Chromium 87 to 90 against 63 to 67, Firefox 242 against 124 to 134, WebKit 115 against 95), and what the Worker draws is on the page (WebKit's first frames come later: its screenshot at 0.5 s is still blank, and equal to the main thread's at 1 s). What it would take: the page-picture's canvas goes to the Worker as an ImageBitmap (transferred, no copy), the canvas of the wave cannot be touched by the page once transferred (a lost context cannot be restored on it: a new canvas is made per sweep, as now), and the cut of the old page and the transition stay on the main thread, which the compositor runs. Not done: wiring it into `sweepPage` (a Worker per sweep, the model in the Worker, a message when the transition has begun), and nothing about its smoothness is measured here beyond those counts.
- `node dump.mjs <url> <out.json> [dpr] [light|dark]` records every uniform the page sends to its shaders, by
  name. That is where `src/look.ts` and the fixtures in `look.test.ts` come from; `src/tinted.json`
  holds its recordings of tinted glass at rest (`?material=tinted&fill=%233b82f6&pull=0`, with
  `r=24`, a fill at half alpha, `bg=1c1c1e` and a 2 px white border), and the last frame of
  `trace.mjs theirs press` with `FILL=#3b82f6`. `src/card.json` holds its recordings of the card on `/`:
  clear and tinted (`?material=tinted&fill=%233b82f6`), on a light and a dark (`?bg=1c1c1e`) page, at 1
  and 2 device px per CSS px (their dark glass follows the page's colour, not the colour scheme).
- `node trace.mjs <theirs|ours> <sequence> <out.json>` records, frame by frame, what a page sends to
  its glass shader while the mouse hovers and presses the glass, on Playwright's clock (16 ms
  frames, the same in both pages), and the host's CSS `scale` and `translate` and its canvas's
  style. `theirs` is `/button.html`, `ours` is `createGlass(element, { backdrop, interactive: true })`
  from `packages/core/dist`. Sequences: `hover-press`, `double`, `reduced`, and `hover` and `press`,
  which run until the springs rest, all with `?pull=0` for theirs; `pulse` and `pulse-hover` (at rest, and
  under the mouse), which change the glass's `pulse` (`window.__pulse()` on `/button.html`, `glass.pulse(HOLD)`
  for ours; `HOLD=` seconds, default 1.2) and record the host's `--glass-bend` too, the two sequences
  `src/traces.json` takes its `pulse` and `pulse-hover` from (`fixture.mjs` keeps `hold` and the bends);
  and `drag`, which presses, drags
  40 px right over 304 ms (`DRAG=dx,dy` for another way), holds for 208 ms and lets go for 800 ms,
  with the pull on in both (`pull: true` for ours). `R=` (corner radius) and `BG=` (page colour,
  hex) set the glass and the page; `FILL=` (a CSS colour) makes it tinted glass in that colour,
  which ours draws with no backdrop. `node compare.mjs <theirs.json> <ours.json>` prints, per
  uniform, the largest difference over the trace, on how many frames the canvas's box differs,
  and the largest difference in the host's translate and scale and in the scale its canvas undoes
  a pull's stretch by. `node fixture.mjs <trace.json> <out.json>` keeps what changes,
  into `packages/core/src/traces.json` (`motion.test.ts`); the settled values in `look.test.ts` are the
  last frames of `hover` and `press`.

- `node switch.mjs <theirs|ours> <sequence> <out> [dpr] [light|dark]` records a switch on Playwright's clock:
  every Lens block its shader is given, frame by frame (their controls send their uniforms as one std140 block, which
  `dump.mjs` cannot see), and a picture of its canvas. `theirs` is `/switch.html` (`HARNESS=` for another origin),
  `ours` is `createSwitch` from `packages/core/dist`. Sequences: `rest`, `press` (held on the knob until it rests),
  `drag` (half its travel over 19 frames, held 13), `toggle` (a click, then 1.5 s) and `release` (the drag, let go,
  then 1.5 s); `CHECKED=1` starts it on. The switch pictures in `packages/core/e2e/reference` and
  `switch-traces.json` (the `toggle` and `release` traces, light, dpr 1) come from it; `switch.spec.ts` compares.
- `node checkbox.mjs <theirs|ours> <sequence> <out> [dpr] [light|dark]` does the same for a checkbox: `theirs` is
  `/checkbox.html` (their Checkbox alone, its canvas at 40, 40; `?checked=1`, `?theme=dark`, `?size=`, `?shape=circle`,
  `?color=`, `?n=`), `ours` is `createCheckbox`. Sequences: `rest`, `press` (held on the box until it rests), `toggle` (a
  click, then 1.5 s), `key` (Space on the focused box, then 1.5 s) and `set` (`checked` flipped by a script, then 1.5 s);
  `CHECKED=1`, `SIZE=`, `SHAPE=` and `COLOR=` (a CSS colour, as written: `#ff0000`) set it up. The checkbox pictures in
  `packages/core/e2e/reference`, `checkbox-traces.json` and `src/checkbox.json` come from it.
- `node badge.mjs <theirs|ours> <still|flow|move|trace|hover|frames> <out> [dpr] [light|dark]` does the same for a badge:
  `theirs` is `/badge.html` (their GlassBadge over four coloured squares, a 64 × 22 badge at 80, 160; `?plain` leaves the
  squares out, `?text=`, `?tint=`, `?speed=`, `?dot`, `?w=`, `?bg=`, `?color=`, `?ink=`), `ours` is `createBadge` from
  `packages/core/dist` over a page of one colour. The harness needs their `glass-badge.tsx`, `glass-layer.tsx`, `engine.ts` and
  the files they import in `src/kit/`, and `npm i` there (vite, react, tailwind); port 5243 here, since 5199 is another lane's
  (`vite --port`). Sequences: `still` (reduced motion) and `flow` (`SPEED=0` for the picture where the flow begins): a picture,
  `move` (1 s of flow), `trace` and `hover` (the x of the first text on each of 150 frames, with the mouse moved onto the
  parent at frame 40 for `hover`) as JSON, `frames` (40 pictures of 16 ms in a folder). `TEXT=`, `SPEED=`, `TINT=`,
  `WIDTH=`, `BG=` and `MOUSE=` (for `dump.mjs`) set it up. The badge pictures and `badge-traces.json` in
  `packages/core/e2e/reference` and `src/badge.json` come from it.

- `node button-group.mjs <theirs|ours> <out.png> [rest|press|focus|reveal|drag] [dpr] [light|dark]` takes the 420 × 420 picture of a
  button group on Playwright's clock: `theirs` is `/button-group.html`, `ours` is `createButtonGroup` over the same scene and the same
  three icons (group at 80, 160). `SIZE=`, `ORIENT=vertical`, `MATERIAL=tinted` with `FILL=`, `WORDS=1`, `X=`, `Y=` and `PRESS=x,y` set it up.
  The `group-*.png` pictures in `packages/core/e2e/reference` come from `theirs`. (`px.mjs` also prints the box the pictures differ in.)
- `node slider.mjs <theirs|ours> <sequence> <out> [dpr] [light|dark]` does the same for a slider: `theirs` is `/slider.html`
  (their RangeSlider alone, no label or value, its canvas's top left corner at 40, 40, a `?w=` px track, default 320;
  `?value=`, `?min=`, `?max=`, `?step=`, `?theme=dark`, `?size=sm|md|lg|xl`, `?color=`, `?frost=`, `?scale=`, `?label=1`
  for their label row), `ours` is `createSlider` from `packages/core/dist`. The page needs their `glass-counter.tsx` in
  `src/kit/` beside the controls. Sequences: `rest`, `press` (held on the thumb), `drag` (60 px right over 19 frames, held
  13), `release` (the drag, let go, then 1.5 s), `jump` (a press 80 px right of the thumb, held 1 s), `key` (focused, Page Up,
  1.5 s) and `arrow` (focused, three ArrowRight, 1.5 s); `W=`, `VALUE=`, `SIZE=`, `COLOR=`, `FROST=`, `SCALE=` set it up. The
  slider pictures in `packages/core/e2e/reference`, `slider-traces.json` (`release` and `key`, light, dpr 1) and
  `src/slider.json` (`slider-lens.test.ts`: `rest` and the last frame of `press`) come from it; `slider.spec.ts` compares.

- `node slide.mjs <theirs|ours> <sequence> <out> [dpr] [light|dark]` does the same for a slide to confirm: `theirs` is `/slide.html`
  (their GlassSlideToConfirm alone at 40, 40, 320 px wide, `shimmer` and `hint` off), `ours` is `createSlideToConfirm` from
  `packages/core/dist`. Sequences: `rest`, `hover`, `focus` (Tab), `key` (Tab, Enter held 3.2 s), `press`, `drag`, `release`
  and `success`; `SIZE=`, `FILL=0`, `SETTLE=` (real ms before the picture, default 500), `NOCANVAS=1`, `ONLYCANVAS=1` and
  `HIDESTATUS=1` set it up. It writes the shader's uniforms of every frame (`<out>.json`), the picture and the picture of the
  track the lens read. The slide pictures in `packages/core/e2e/reference` and `slide-traces.json` come from it;
  `slide-glass.spec.ts` compares. The harness page needs their `glass-slide-to-confirm.tsx` and what it imports in `src/kit/`.
- `node dialog.mjs <theirs|ours> <out> [dpr] [light|dark]` records a dialog open over four quadrants of 400 × 300 (the 800 × 600
  window; `ours` builds the page itself, the quadrants as a canvas backdrop of 800·dpr × 600·dpr, and opens it with a click
  on a hidden button) and waits for every animation to end. It writes `<out>.png`, the page clipped to 100, 140, 600 × 380, and
  `<out>.json`, the pane's box and the last uniforms its shader was given. `theirs` is `/dialog.html` of the harness (`HARNESS=`
  for another origin: always set it, 5199 is taken by other lanes' pages); `QUERY=` is passed on to it: `?empty=1` (a 120 px
  spacer for words and buttons; `h=` its height), `?alert=1`, `?bg=` (page colour, hex), `?dim=`, `?tint=`, `?blur=`,
  `?inline=1`. The page needs their `glass-dialog.tsx`, `glass-card.tsx`, `glass-button.tsx`, `glass-counter.tsx` and the rest of
  the kit it imports in `src/kit/` (copy them from their repository at ce60ac1) and `@ui-sdk/core` and `@ui-sdk/react` at
  0.1.0-beta.13, the version that commit pins. The dialog pictures in `packages/core/e2e/reference` and `src/dialog.json`
  (`dialog-look.test.ts`: light and dark at 1 and 2) come from it; `dialog.spec.ts` compares.

- `popover.mjs <theirs|ours> <out> [dpr] [light|dark]` takes their GlassPopover (`/popover.html` of the harness: `HARNESS=`, `QUERY=` with `?empty=1`, `?over=edge|center`, `?side=`, `?bg=`, `?x=` and `?y=` for where the trigger stands) or ours (`createPopover` from `packages/core/dist`, built first; `TRIGGER=w,h` is the size of the button it lies against, `TIER=css|svg` leaves out the backdrop) and writes `<out>.png`, the popover and its shadow room clipped to 180, 150, 440 × 300, and `<out>.json` with the pane's box and the uniforms its shader was last given. `popover-light.png` in `packages/core/e2e/reference` comes from it.

Ours is the same scene with `createGlass(element, { backdrop: canvas })` (or `material: 'tinted'`);
see `packages/core/e2e/reference.spec.ts`, which keeps the result.

- `node tabs.mjs <theirs|ours> <sequence> <out> [dpr] [light|dark]` does the same for tabs: `theirs` is `/tabs.html` (their GlassTabs alone at 40, 40; `?value=`, `?labels=`, `?size=`, `?orientation=vertical`, `?theme=dark`, `?bg=`, `?blank=1`), `ours` is `createTabs`. Sequences: `rest`, `press` (held on the selected tab until the lens rests), `travel` (a click on the last tab, then 1.5 s), `key` (ArrowRight on the focused selected tab), `hold` (a press on the last tab for 25 frames) and `settle` (the same, for 120). `BLANK=1` makes the labels empty boxes, `VALUE=`, `LABELS=`, `SIZE=`, `ORIENTATION=` and `BG=` set it up. The tabs pictures in `packages/core/e2e/reference` and `tabs-traces.json` come from it; `src/tabs.json` holds the five frames `tabs-lens.test.ts` compares.

- `node tab-bar.mjs <theirs|ours> <out folder> [dpr] [light|dark]` plays one press on a tab bar (held, dragged, dragged past the end, let go, landed) and writes a picture at each of six moments, with `lens.json`, the uniforms of the lens's last draw at each. `theirs` is `/tab-bar.html` (their GlassTabBar at 40, 170 on their `liquid` glass, over four squares; `?value=`, `?labels=`, `?theme=dark`, `?plain=1`, `?bg=`, `?w=`, `?blank=1`), `ours` is `createTabBar`. The `tab-bar-*` pictures in `packages/core/e2e/reference` and `src/tab-bar-lens.json` come from it, with their kit at 38ed8b9 (4.0.3) and one line of it repaired: `stepPull` in `engine.ts` writes a scale of 1 over the one `stretchGlass` has set on the same frame, so the bar's canvas keeps the bar's stretch, while the lens takes it off again and shows the bar 3 to 4% too small. For the pictures `if (v.pull !== true && v.pulled) return moving` stands before `const at = v.pulled` there. Ours is at most 0.46 of 255 from theirs (the mean over a picture) as it ships, and 0.19 with that line.
- `node tab-bar-motion.mjs <their repository> <out.json>` needs no browser: it steps their `glass-tab-bar-motion.ts` at 60 frames a second through nine sequences. `src/tab-bar-motion.json` is its output, and `tab-bar-motion.test.ts` plays the same on ours.
