"""Cuts the photo holes (4x supersampled), composites the foreground layer, doubles the strip onto a 4R sheet
(1200 x 1800, two identical strips to cut in half) and writes the frame PNGs + importable configs + previews."""
import json, os
from PIL import Image, ImageDraw, ImageChops

D = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(D, '..', '..', '..', 'apps', 'booth', 'renderer', 'public', 'frame-templates')
PH = os.path.join(D, '..', '..', '..', 'apps', 'booth', 'renderer', 'public', 'photos')
SW, H, S = 600, 1800, 4
spec = json.load(open(f'{D}/spec.json'))

def hole_mask(slots, notches):
    m = Image.new('L', (SW * S, H * S), 0)
    d = ImageDraw.Draw(m)
    for s in slots:
        x, y, w, h, r = s['x'] * S, s['y'] * S, s['width'] * S, s['height'] * S, s['borderRadius'] * S
        if s.get('arch'):
            d.pieslice([x, y, x + w, y + w], 180, 360, fill=255)
            d.rounded_rectangle([x, y + w // 2, x + w, y + h], radius=r, fill=255)
            d.rectangle([x, y + w // 2, x + w, y + h - r * 2], fill=255)
        else:
            d.rounded_rectangle([x, y, x + w, y + h], radius=r, fill=255)
    for n in notches:
        cx, cy, r = n['cx'] * S, n['cy'] * S, n['r'] * S
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=255)
    return m.resize((SW, H), Image.LANCZOS)

def cover(im, w, h):
    sc = max(w / im.width, h / im.height)
    im = im.resize((round(im.width * sc), round(im.height * sc)), Image.LANCZOS)
    return im.crop(((im.width - w) // 2, (im.height - h) // 2, (im.width - w) // 2 + w, (im.height - h) // 2 + h))

samples = [Image.open(f'{PH}/{n}.jpg').convert('RGB') for n in ('2', '3', '1')]
cfg = []
for f in spec:
    i = f['id']
    base = Image.open(f'{D}/.f{i}-base.png').convert('RGBA').resize((SW, H), Image.LANCZOS)
    fg = Image.open(f'{D}/.f{i}-fg.png').convert('RGBA').resize((SW, H), Image.LANCZOS)
    r, g, b, a = base.split()
    base.putalpha(ImageChops.multiply(a, ImageChops.invert(hole_mask(f['slots'], f.get('notches', [])))))
    base.alpha_composite(fg)
    sheet = Image.new('RGBA', (SW * 2, H), (0, 0, 0, 0))
    sheet.paste(base, (0, 0)); sheet.paste(base, (SW, 0))
    # tiny crop ticks at the cut line (top and bottom edge)
    d = ImageDraw.Draw(sheet)
    for y0, y1 in ((0, 14), (H - 14, H)):
        d.line([(SW, y0), (SW, y1)], fill=(120, 120, 120, 255), width=1)
    sheet.save(f'{OUT}/last-rodeo-strip-{i}.png', optimize=True)
    prev = Image.new('RGBA', (SW * 2, H), (255, 255, 255, 255))
    for k, s in enumerate(f['slots']):
        for ox in (0, SW):
            prev.paste(cover(samples[k % 3], s['width'], s['height']), (s['x'] + ox, s['y']))
    prev.alpha_composite(sheet)
    prev.convert('RGB').save(f'{D}/preview-{i}.jpg', quality=90)
    both = [dict(s, x=s['x'] + ox, slotNumber=n * 3 + k + 1, sourcePhotoSlot=k + 1) for n, ox in enumerate((0, SW)) for k, s in enumerate(f['slots'])]
    cfg.append(dict(id=f'last-rodeo-strip-{i}', name=f'Last Rodeo · {f["name"]}', photoSlots=3,
        template=dict(assetUrl=f'frame-templates/last-rodeo-strip-{i}.png', width=SW * 2, height=H, backgroundColor='#ffffff',
            frameLayerZIndex=30, photoSlots=[{k2: v for k2, v in s.items() if k2 != 'arch'} for s in both])))
    print(i, f['name'], sheet.size)
json.dump(cfg, open(f'{D}/frame-configs.json', 'w'), indent=1)

sheet = Image.new('RGB', (5 * 400 + 6 * 24, 600 + 48), '#cfc7b6')
for k in range(5):
    sheet.paste(Image.open(f'{D}/preview-{k+1}.jpg').resize((400, 600), Image.LANCZOS), (24 + k * 424, 24))
sheet.save(f'{D}/preview-sheet.jpg', quality=90)
for k in range(1, 6):
    for p in ('base', 'fg'):
        os.remove(f'{D}/.f{k}-{p}.png')
