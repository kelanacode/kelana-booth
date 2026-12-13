# Pixel Arcade start screen (Gelora 81) — short design

## Intent
A new start-screen preset in the pixel-game look of the SMAN 1 Cirebon
"GELORA 81" poster (purple pixel city, arcade cabinet), for that event.

## Decided with the user
- Arcade cabinet in the middle; its screen shows the **live camera** (no "H-1").
- A pixel **PLAY** button overlaid on the lower edge of the live camera
  (changed from "under it" during review).
- No scanlines on the live camera: the feed stays clean.
- Pixel-game UI throughout.
- The **SMA Negeri 1 Cirebon logo** on the screen.
- "photobooth by Kelana" in place of the "@smansa_crb" handle, on a dark
  pixel badge so it reads clearly.

## Approaches
1. New view component + new style id, following the existing preset pattern
   (KliwonNightView, RodeoView). **Picked**: no schema change (start_screen is
   jsonb), fits admin preset picker and preview for free.
2. Reuse CameraOverlayView with a pixel skin — rejected: its layout is a
   full-bleed feed, not a framed cabinet.
3. Background image + overlay — rejected: needs the admin to upload art and
   cannot place the feed inside the cabinet screen.

## Design
- Style `arcade` ("Pixel Arcade") in `BoothStartScreenStyle`,
  `BOOTH_START_SCREEN_PRESETS`, `START_SCREEN_STYLES`.
- Theme preset "Gelora 81": purple / pink / cyan / orange palette, copy
  `bumperCaption1` = "ARE YOU READY?" (marquee), `bumperTapToStart` = "PLAY",
  `bumperBrand` = "GELORA 81" (title), `bumperCaption2` = small blinking line
  under the title; `bumperCaption3` is not shown by this screen.
- Layout: pixel skyline + floating pixel squares; logo top-centre (portrait) or
  left (landscape); cabinet with marquee, screen (live cam via
  `StartCameraFeed`, PLAY overlaid at its bottom), joysticks and buttons; big
  pixel title + "photobooth by Kelana" badge below (portrait) or right
  (landscape).
- Logo bundled at `public/art/smansa-cirebon.png`.
- Font "Press Start 2P" (Google Fonts), monospace fallback offline.
- Tap anywhere starts, like every other preset.

## Left to the builder
Exact sizes, animation timings, pixel-art drawing details.
