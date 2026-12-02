# Artwork slots

| File | Used for | Notes |
| --- | --- | --- |
| `couple-silhouette.png` | Couple watermark on the Last Rodeo start screens | Alpha-only PNG, used as a mask (any colour is ignored) |
| `rider-ink.png` | Couple riding a horse (silhouette, alpha only) for the western result-screen animation | Used as a mask; faces left, mirrored in code |
| `monogram-ry.png` | R·Y monogram (start screens, frames, PDFs) | Alpha-only PNG used as a mask. PREVIEW of a purchased logo (scalebranding.com/logo/399245): replace with the licensed vector before production |
| `bouquet-4.png` | Watercolour bouquet at both lower corners of the camera frame (mirrored on the left) | Transparent PNG, cut from the supplied floral sheet |

If an asset comes from a stock site (e.g. Freepik), check its licence first: free assets normally require attribution
("Designed by Freepik"), premium ones need an active subscription. Keep the licence receipt with the project.

## EPS from a stock site

Browsers cannot show EPS, so convert it first (keeps transparency, trims to the artwork):

```bash
apps/booth/scripts/eps-to-png.sh flowers.eps apps/booth/renderer/public/art/bouquet-4.png 1400
```

Needs Ghostscript (`apt install ghostscript` / `brew install ghostscript`).
