# Pixel football QR result screen (Gelora 81) — short design

## Intent
When the "Pixel Arcade" start screen is active, the QR result screen follows the
same pixel-game look with a football animation, staying light on the booth PC
and showing the QR and print instantly.

## Decided with the user
- Sport: football (sepak bola).
- The animation **loops** (run → kick → GOAL! → repeat).
- Light and instant: the QR and the print are visible from the first frame.

## Approaches
1. Separate `PixelQrResultView` with the same props as `QrResultView`, picked by
   the screen when the style is `arcade`. **Picked**: keeps the default view
   untouched; status logic is shared from `QrResultView`.
2. More flags inside `QrResultView` (like `western`) — rejected: nearly every
   element changes look (font, boxes, chips, button), the file would branch
   everywhere.

## Design
- Shared pixel helpers (`PixelBox`, `PixelSprite`, `pixelClip`, font) move to
  `components/booth/pixel/pixelArt.tsx`, used by both arcade views.
- Layout: pixel sky bands; content (print + title + QR + chips + finish)
  above a football pitch strip at the bottom (13% of the height on portrait,
  18% on landscape). No entrance animations on content.
- Pitch loop (3.6 s, CSS only, `steps()` timing, transform/opacity only): a
  pixel player dribbles in from the left, kicks, the ball arcs into the goal,
  the net shakes, "GOAL!" pops on the left of the pitch, pixel confetti bursts,
  the player cheers, then everything blinks out and the loop restarts.
- Reduced motion: no animation, a still "goal scored" scene.
- Pixel QR frame with a blinking "Scan aku!" tag, pixel status chips, finish
  button styled like the start screen's PLAY button (remote attributes kept).
- Admin preview uses the same view for the `arcade` style.
