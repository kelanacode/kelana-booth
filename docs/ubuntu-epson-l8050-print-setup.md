# Epson L8050 on Ubuntu — print setup

The booth's default printer is the Epson L8050 (inkjet, USB or Wi-Fi), printing
**4R (102 × 152 mm, exactly 4 × 6 in) borderless, portrait**. This replaces the Canon SELPHY
CP1000 guide (`ubuntu-selphy-print-setup.md`), which is still valid if a
SELPHY is used; the booth picks SELPHY-specific CUPS options only when the queue
name contains `selphy` or `cp1000`.

> **Status:** written before a Linux booth with the printer was available.
> Items marked **VERIFY** must be confirmed on the real device (section 5).

## 0. Status on the booth PC (2026-12-02)

- Driver `epson-inkjet-printer-escpr2` 1.2.35 installed; queue `EPSON_L8050` (default) uses its L8050 PPD.
- Options used by the booth (`epsonOptions` in `PrinterService.ts`): `PageSize=T4X6FULL`
  (4x6 borderless) and `MediaType=<PSGLOS|PMMATT|PLATINA|SFINE>_<HIGH|NORMAL>`
  (default Premium Glossy, HIGH); grayscale adds `Ink=MONO`.
- Test print from Booth Setup confirmed working on 2026-12-02.

## 1. Install

```bash
sudo apt update
sudo apt install cups
sudo usermod -aG lpadmin $USER      # log out/in afterwards
```

Install Epson's official driver (it provides the PPD with borderless and
photo-paper options; the generic driverless/IPP queue does not):

1. Download "Epson Inkjet Printer Driver (ESC/P-R) for Linux" for the L8050 from
   Epson's support site (`epson-inkjet-printer-escpr2` for newer models; if the
   L8050 is listed under `escpr` use that instead). **VERIFY** which package.
2. `sudo apt install ./epson-inkjet-printer-escpr2_*.deb`

## 2. Create the CUPS queue

```bash
lpinfo -v | grep -i epson           # find the device URI (usb://EPSON/L8050... or a network URI)
lpinfo -m | grep -i l8050           # find the PPD / driver name
sudo lpadmin -p EPSON_L8050 -E -v "<device-uri>" -m "<ppd-name>"
sudo lpoptions -d EPSON_L8050       # make it the default
```

The queue **must be named `EPSON_L8050`** (the booth's default
`queueName`), or set the name in Booth Setup → Printer.

## 3. Smoke test

```bash
lpstat -p -d
lp -d EPSON_L8050 /usr/share/cups/data/testprint
```

## 4. Find the real option names (important)

```bash
lpoptions -p EPSON_L8050 -l
```

Save the output. We need the exact names of:

| Need | Look for | Booth currently sends |
| --- | --- | --- |
| Paper size, 4R borderless | `PageSize` entry with `Fullbleed`/`Borderless` in its name, e.g. `4x6.Fullbleed`, or a custom size | `media=Custom.4x6in` |
| Paper type | `MediaType` (e.g. Premium Glossy, Matte) | `media-type=photo` (likely ignored) |
| Quality | `Quality` / `Resolution` | `print-quality=5` |
| Colour | `ColorModel` / `PrintoutMode` | `print-color-mode=color` |

If the names differ, either edit `buildArgs` in
`apps/booth/electron/printer/PrinterService.ts`, or pass them through
`cupsOptions` on the print payload (that replaces the default option set).
Paste the `lpoptions` output into an issue/chat and the mapping can be set
exactly. **VERIFY**

## 5. Test print checklist

1. Booth Setup → Printer → pick `EPSON_L8050`, paper `4R — 4×6 in`, send the
   test sheet.
2. Check: no white edge on any side, nothing important cut off (borderless
   over-prints each edge by ~1–3 mm), correct orientation, no scaling stripes.
3. Check colour and the chosen paper type on the actual photo paper loaded.
4. If the picture is shifted/cut, adjust the page/margin options in the PPD
   (e.g. an "expansion" / `Expansion` option: *Minimum* leaves less cut-off)
   rather than moving the artwork — the layout fills the whole sheet.

## 6. Booth settings that must match

| Setting | Value |
| --- | --- |
| Printer queue | `EPSON_L8050` |
| Paper size | `4x6in` |
| Print mode | `manual` (operator releases from Admin → Print Queue) or `auto` |
| Frame design canvas | 1200 × 1800 px; rendered at 2400 × 3600 px (600 dpi): lossless PNG to the printer (local only, deleted after a successful print), JPEG 0.95 to the gallery |

## 7. Status / paper-out

CUPS reports ink and paper state via `lpstat -l -p EPSON_L8050`; the booth
reads the same reasons it does for the SELPHY. Ink levels need the `ink`
package (`sudo apt install ink`, `ink -p escpr`) — optional.

## 8. Windows

On Windows install Epson's driver, name the printer anything containing
`L8050`, and select it in Booth Setup. The booth chooses the 4R (4 × 6 in)
paper by size (prefers a "borderless" entry), so set the driver's default
paper type (glossy photo) and quality in the printer's own preferences — the
booth does not send them on Windows.
