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

`reference.spec.ts` draws the same scene with this kit and compares the two.
