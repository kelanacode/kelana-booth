# Artwork slots

| File | Used for | Notes |
| --- | --- | --- |
| `couple-silhouette.png` | Couple watermark on the Last Rodeo start screens | Alpha-only PNG, used as a mask (any colour is ignored) |
| `bouquet-3.png` | Watercolour bouquet at the top-left corner of the camera frame | Transparent PNG, cut from the supplied floral sheet |
| `bouquet-4.png` | Watercolour bouquet at the bottom-right corner of the camera frame | Transparent PNG, cut from the same sheet |

If an asset comes from a stock site (e.g. Freepik), check its licence first: free assets normally require attribution
("Designed by Freepik"), premium ones need an active subscription. Keep the licence receipt with the project.

## EPS from a stock site

Browsers cannot show EPS, so convert it first (keeps transparency, trims to the artwork):

```bash
apps/booth/scripts/eps-to-png.sh flowers.eps apps/booth/renderer/public/art/bouquet-3.png 1400
```

Needs Ghostscript (`apt install ghostscript` / `brew install ghostscript`).
