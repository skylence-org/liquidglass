# Comparing with Liquid Glass UI

How the webgl2 tier was matched to Liquid Glass UI's button glass, and how to check it again.

`harness/` is a small Vite app that draws Liquid Glass UI's own glass over the four-colour scene
the tests use. It needs the kit's files, which are not in this repository: copy them from
[bilalgursen/liquid-glass](https://github.com/bilalgursen/liquid-glass) at
`ce60ac1563d41a28db965233eeb793e6608b7774` (MIT):

```sh
cd tools/reference/harness
mkdir -p src/kit
for f in engine.ts dom-snapshot.ts glass-layer.tsx glass-card.tsx; do
  curl -fsSL "https://raw.githubusercontent.com/bilalgursen/liquid-glass/ce60ac1563d41a28db965233eeb793e6608b7774/src/components/liquid-glass/$f" -o "src/kit/$f"
done
npm init -y && npm i vite@8 @vitejs/plugin-react react@19 react-dom@19 tailwindcss @tailwindcss/vite
npx vite   # http://localhost:5199
```

Pages: `/` is their Card, `/button.html` their button glass (`?w=`, `?h=`, `?r=` for size and corner
radius, `?x=`, `?y=` for its place, `?bg=` for the page colour). Their glass only sees content laid
out in the page's flow, so the scene is four squares in flow.

The scripts run in Playwright's Chromium at an 800 × 600 window:

- `node shot.mjs <url> <out.png> [dpr] [light|dark]` takes a 420 × 420 screenshot. With `PRESS=x,y`
  the mouse first goes there, rests and holds down until the glass rests.
- `node px.mjs <a.png> [b.png]` prints sample pixels, and with two pictures the difference (max,
  mean, pixels more than 2 apart).
- `node dump.mjs <url> <out.json> [dpr]` records every uniform the page sends to its shaders, by
  name. That is where `src/look.ts` and the fixtures in `look.test.ts` come from.
- `node trace.mjs <theirs|ours> <sequence> <out.json>` records, frame by frame, what a page sends to
  its glass shader while the mouse hovers and presses the glass, on Playwright's clock (16 ms
  frames, the same in both pages). `theirs` is `/button.html?pull=0` (the pull of a held button is
  left out), `ours` is `createGlass(element, { backdrop, interactive: true })` from
  `packages/core/dist`. Sequences: `hover-press`, `double`, `reduced`, and `hover` and `press`,
  which run until the springs rest. `R=` (corner radius) and `BG=` (page colour, hex) set the glass
  and the page. `node compare.mjs <theirs.json> <ours.json>` prints, per uniform, the largest
  difference over the trace, and on how many frames the host's scale or the canvas's box differ.
  `node fixture.mjs <trace.json> <out.json>` keeps what changes,
  into `packages/core/src/traces.json` (`motion.test.ts`); the settled values in `look.test.ts` are the
  last frames of `hover` and `press`.

Ours is the same scene with `createGlass(element, { backdrop: canvas })`; see
`packages/core/e2e/reference.spec.ts`, which keeps the result.
