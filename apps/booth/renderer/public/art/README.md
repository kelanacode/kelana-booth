# Artwork slots

| File | Used for | Notes |
| --- | --- | --- |
| `smansa-cirebon.png` | SMA Negeri 1 Cirebon crest above the cabinet on the "Pixel Arcade" start screen (Gelora 81) | Transparent PNG, 400 x 400, as supplied by the client for the event |
| `silaturahmi-leaves-tl.png`, `silaturahmi-leaves-br.png` | Leaf clusters in the top-left and bottom-right corners of the "Silaturahmi" start screen | Transparent PNG, cut from the client's event banner |
| `silaturahmi-logos.png` | Hosted / organized / supported-by logo row on the "Silaturahmi" start screen | From the client's event banner, background whitened (shown with multiply) |
| `silaturahmi-building.jpg` | Faded building along the bottom of the "Silaturahmi" start screen | Crop of the client's event banner |

If an asset comes from a stock site (e.g. Freepik), check its licence first: free assets normally require attribution
("Designed by Freepik"), premium ones need an active subscription. Keep the licence receipt with the project.

## EPS from a stock site

Browsers cannot show EPS, so convert it first (keeps transparency, trims to the artwork):

```bash
apps/booth/scripts/eps-to-png.sh flowers.eps apps/booth/renderer/public/art/flowers.png 1400
```

Needs Ghostscript (`apt install ghostscript` / `brew install ghostscript`).
