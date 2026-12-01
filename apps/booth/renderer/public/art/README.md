# Artwork slots

| File | Used for | Notes |
| --- | --- | --- |
| `couple-silhouette.png` | Couple watermark on the Last Rodeo start screens | Alpha-only PNG, used as a mask (any colour is ignored) |
| `floral-posy.png` | Rose posy at the lower corner of the camera frame (optional) | Transparent PNG, about 1200 px wide, flowers cropped so the bouquet sits at the bottom right. If missing, the built-in vector roses are shown |

If an asset comes from a stock site (e.g. Freepik), check its licence first: free assets normally require attribution
("Designed by Freepik"), premium ones need an active subscription. Keep the licence receipt with the project.

## EPS from a stock site

Browsers cannot show EPS, so convert it first (keeps transparency, trims to the artwork):

```bash
apps/booth/scripts/eps-to-png.sh flowers.eps apps/booth/renderer/public/art/floral-posy.png 1400
```

Needs Ghostscript (`apt install ghostscript` / `brew install ghostscript`). If the EPS has several arrangements,
export the one you want on its own from Illustrator/Inkscape first.
