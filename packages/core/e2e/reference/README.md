# Reference pictures

Screenshots of Liquid Glass UI's own button glass (bilalgursen/liquid-glass at ce60ac1: a
`GlassLayer` with its defaults in a 240 × 80 px `rounded-full` host), taken in Playwright's
Chromium at device pixel ratio 1 in an 800 × 600 window, clipped to the top-left 420 × 420 px.
The page is four 200 px squares (#ff0000, #00ff00, #0000ff, #ffff00) in a 400 px block, in flow.

- `button-light.png`: white page, the glass at (80, 160).
- `button-dark.png`: page #1c1c1e, the glass at (120, 330), past the squares' bottom edge.
- `button-pressed.png`: white page, the glass at (40, 150) with `pull={false}`, the mouse moved to
  (200, 180), rested 1.5 s, then held down 2.5 s (`PRESS=200,180 node shot.mjs`).

`reference.spec.ts` draws the same scene with this kit and compares the two.
