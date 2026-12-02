"""High-resolution export of one frame: 2400 x 3600 px 4R sheet (two identical 1200 x 3600 strips), transparent photo holes,
plus a copy with the six slots filled with flat colour for layout reference. Usage: node render.js && python3 export_hires.py 3"""
import json, os, sys
from PIL import Image, ImageDraw, ImageChops, ImageFont

D = os.path.dirname(os.path.abspath(__file__))
i = int([a for a in sys.argv[1:] if not a.startswith('--')][0]) if len([a for a in sys.argv[1:] if not a.startswith('--')]) else 3
NUMBERS = '--numbers' in sys.argv   # slot numbers are off by default: the colour-coded file is meant for the booth
F = 2                       # render scale: strip 600 x 1800 css px -> 1200 x 3600 px
SS = 4                      # supersampling for the hole mask
SW, H = 600 * F, 1800 * F
spec = [s for s in json.load(open(f'{D}/spec.json')) if s['id'] == i][0]
slug = {1: 'saloon-wood', 2: 'wanted-times', 3: 'sunset-rodeo', 4: 'barn-night', 5: 'sheriff-bw'}[i]
os.makedirs(f'{D}/export', exist_ok=True)

mask = Image.new('L', (SW * SS, H * SS), 0)
d = ImageDraw.Draw(mask)
for s in spec['slots']:
    k = F * SS
    d.rectangle([s['x'] * k, s['y'] * k, (s['x'] + s['width']) * k - 1, (s['y'] + s['height']) * k - 1], fill=255)
mask = mask.resize((SW, H), Image.LANCZOS)

base = Image.open(f'{D}/.f{i}-base.png').convert('RGBA')
fg = Image.open(f'{D}/.f{i}-fg.png').convert('RGBA')
assert base.size == (SW, H), base.size
base.putalpha(ImageChops.multiply(base.getchannel('A'), ImageChops.invert(mask)))
base.alpha_composite(fg)

def sheet_of(strip):
    s = Image.new('RGBA', (SW * 2, H), (0, 0, 0, 0))
    s.paste(strip, (0, 0)); s.paste(strip, (SW, 0))
    return s

final = sheet_of(base)
final.save(f'{D}/export/last-rodeo-{slug}-2400x3600.png', optimize=True)

# slots coloured: one flat colour per slot (optionally numbered with --numbers)
cols = [(255, 0, 170), (0, 200, 255), (255, 200, 0)]
under = Image.new('RGBA', (SW * 2, H), (255, 255, 255, 255))
ud = ImageDraw.Draw(under)
try:
    font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 220)
except OSError:
    font = ImageFont.load_default()
for n, ox in enumerate((0, SW)):
    for k, s in enumerate(spec['slots']):
        x0, y0, x1, y1 = s['x'] * F + ox, s['y'] * F, (s['x'] + s['width']) * F + ox, (s['y'] + s['height']) * F
        ud.rectangle([x0, y0, x1 - 1, y1 - 1], fill=cols[k] + (255,))
        if NUMBERS:
            ud.text(((x0 + x1) / 2, (y0 + y1) / 2), str(n * 3 + k + 1), fill=(255, 255, 255, 255), font=font, anchor='mm')
under.alpha_composite(final)
under.convert('RGB').save(f'{D}/export/last-rodeo-{slug}-2400x3600-slots-colored.png', optimize=True)
print(final.size, [(s['x'] * F, s['y'] * F, s['width'] * F, s['height'] * F) for s in spec['slots']])
