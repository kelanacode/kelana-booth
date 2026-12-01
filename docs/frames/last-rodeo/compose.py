"""Cuts the photo holes (supersampled, anti-aliased), composites the foreground layer and writes the frame PNGs
(1200 x 1800, RGBA, transparent holes) plus a preview sheet with sample photos."""
import json, os
from PIL import Image, ImageDraw, ImageChops

D = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(D, '..', '..', '..', 'apps', 'booth', 'renderer', 'public', 'frame-templates')
PH = os.path.join(D, '..', '..', '..', 'apps', 'booth', 'renderer', 'public', 'photos')
W, H, S = 1200, 1800, 4
spec = json.load(open(f'{D}/spec.json'))

def hole_mask(slots, notches):
    m = Image.new('L', (W * S, H * S), 0)
    d = ImageDraw.Draw(m)
    for s in slots:
        x, y, w, h, r = s['x'] * S, s['y'] * S, s['width'] * S, s['height'] * S, s['borderRadius'] * S
        if s.get('arch'):
            rad = w // 2
            d.pieslice([x, y, x + w, y + w], 180, 360, fill=255)
            d.rounded_rectangle([x, y + rad, x + w, y + h], radius=r, fill=255)
            d.rectangle([x, y + rad, x + w, y + h - r * 2], fill=255)
        else:
            d.rounded_rectangle([x, y, x + w, y + h], radius=r, fill=255)
    for n in notches:
        cx, cy, r = n['cx'] * S, n['cy'] * S, n['r'] * S
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=255)
    return m.resize((W, H), Image.LANCZOS)

def cover(im, w, h):
    sc = max(w / im.width, h / im.height)
    im = im.resize((round(im.width * sc), round(im.height * sc)), Image.LANCZOS)
    return im.crop(((im.width - w) // 2, (im.height - h) // 2, (im.width - w) // 2 + w, (im.height - h) // 2 + h))

samples = [Image.open(f'{PH}/{n}.jpg').convert('RGB') for n in ('2', '3', '1')]
for f in spec:
    i = f['id']
    base = Image.open(f'{D}/.f{i}-base.png').convert('RGBA').resize((W, H), Image.LANCZOS)
    fg = Image.open(f'{D}/.f{i}-fg.png').convert('RGBA').resize((W, H), Image.LANCZOS)
    mask = hole_mask(f['slots'], f.get('notches', []))
    r, g, b, a = base.split()
    base.putalpha(ImageChops.multiply(a, ImageChops.invert(mask)))
    base.alpha_composite(fg)  # foreground (bouquets) may overlap the photos, so it goes on after the cut
    base.save(f'{OUT}/last-rodeo-{i}.png', optimize=True)
    # preview: sample photos under the frame
    canvas = Image.new('RGBA', (W, H), (255, 255, 255, 255))
    for k, s in enumerate(f['slots']):
        canvas.paste(cover(samples[k % 3], s['width'], s['height']), (s['x'], s['y']))
    canvas.alpha_composite(base)
    canvas.convert('RGB').save(f'{D}/preview-{i}.jpg', quality=90)
    print(i, f['name'], base.size)

sheet = Image.new('RGB', (5 * 480 + 6 * 30, 720 + 60), '#cfc7b6')
for k in range(5):
    im = Image.open(f'{D}/preview-{k+1}.jpg').resize((480, 720), Image.LANCZOS)
    sheet.paste(im, (30 + k * 510, 30))
sheet.save(f'{D}/preview-sheet.jpg', quality=90)
for k in range(1, 6):
    for p in ('base', 'fg'):
        os.remove(f'{D}/.f{k}-{p}.png')

# importable frame configs
cfg = []
for f in spec:
    cfg.append(dict(id=f'last-rodeo-{f["id"]}', name=f'Last Rodeo · {f["name"]}', photoSlots=len(f['slots']),
        template=dict(assetUrl=f'frame-templates/last-rodeo-{f["id"]}.png', width=W, height=H, backgroundColor='#ffffff',
            frameLayerZIndex=30, photoSlots=[{k: v for k, v in s.items() if k != 'arch'} for s in f['slots']])))
json.dump(cfg, open(f'{D}/frame-configs.json', 'w'), indent=1)
