# 2R clothesline frame selection — short design

## Intent
When the booth prints 2R, the frame picker should look like the prints it
makes: 2R strips hanging from clotheslines, so guests pick a strip, not a 4R
sheet.

## Decided with the user
- Active when the booth printer setting `printSize` is `2r` (all themes).
- Clotheslines sag from the left edge to the right edge, **4 frames per line**,
  **one clothespin per frame**.
- A single line sits in the middle of the screen; the lines are always
  centred vertically while they fit, and scroll when they overflow.

## Approaches
1. A `printSize` prop on `FrameSelectionView`: the rope rows replace the grid,
   the confirm modal (carousel, swipe, remote) stays shared and shows the
   strip. **Picked**: one place for the picker logic, admin preview included.
2. A separate screen component — rejected: duplicates the confirm modal.

## Design
- What hangs is what prints (`Print2rStrip`): a native 2R frame whole; a 4R
  frame's left half; a landscape frame turned a quarter turn counter-clockwise
  first, then halved, matching `composePrintSheet`.
- Rope: one SVG quadratic curve per row, ends at the screen edges, sag
  `--sag`; each strip hangs from the curve at its column (4 columns of 25%),
  so middle strips hang lower; a short row is centred on the same columns.
- One theme-coloured clothespin per strip, over the rope and the strip's top.
  The pin is small and sits high: its jaws hold the rope and bite only the
  strip's top edge, so it never covers the artwork (user feedback).
- No panel or container: in 2R mode the picker is `fixed inset-0` and spans
  the whole screen edge to edge over the booth background (user feedback).
  The 4R grid keeps its framed card inside the page shell.
- Backdrop (the flat background read as too plain): theme-coloured stage glows
  from the top, bottom and sides, a fine dot pattern, slow drifting bokeh and a
  vignette, fixed while the lines scroll; string-light bulbs hang along each
  rope behind the strips and twinkle. CSS only (opacity/transform), still under
  reduced motion.
- Light CSS motion: strips drop in one by one, then sway gently around the pin.
  Reduced motion: still.
- No names under strips (the modal shows the name); header keeps the eyebrow
  and title copy.
- Booth reads `useBoothConfig().printer.printSize`; the admin appearance preview
  passes the same value.
