"""Five Last Rodeo photostrip designs. One strip = 600 x 1800 px with 3 photo slots; the 4R sheet (1200 x 1800)
carries two identical strips side by side that are cut in half. Generates HTML + slot spec (compose.py does the rest)."""
import json, os

D = os.path.dirname(os.path.abspath(__file__))
W, H = 600, 1800
FONTS = ('<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,500;0,600;1,500;1,600'
         '&family=Cinzel:wght@500;600&family=Special+Elite&family=Alfa+Slab+One&display=swap">')
BROWN, DARK, GOLD, IVORY = '#64563C', '#3F3626', '#B08D57', '#F6F0E4'
FOIL = 'linear-gradient(100deg,#8B6B3A 0%,#E9D3A1 26%,#B08D57 50%,#F3E4BC 74%,#9A7840 100%)'
GRAIN = ('<svg class="a base" style="inset:0" width="600" height="1800"><filter id="g"><feTurbulence type="fractalNoise" '
         'baseFrequency="0.8" numOctaves="2" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 .42 0 0 0 0 .36 0 0 0 0 .26 0 0 0 .9 0"/>'
         '</filter><rect width="100%" height="100%" filter="url(#g)" opacity=".13" style="mix-blend-mode:multiply"/></svg>')

def page(body, bg):
    return f'''<!doctype html><html><head><meta charset="utf-8">{FONTS}<style>
*{{box-sizing:border-box;margin:0;padding:0}}html,body{{width:{W}px;height:{H}px;background:transparent}}
body{{position:relative;overflow:hidden;font-family:'Cormorant Garamond',serif;color:{DARK}}}
.a{{position:absolute}}.c{{left:0;width:{W}px;text-align:center}}
.cap{{font-family:'Cinzel',serif;font-weight:600;text-transform:uppercase}}.it{{font-style:italic}}
body.fgpass .base,body.fgpass .bg{{display:none}} body.basepass .fg{{display:none}}
</style></head><body>
<div class="a bg base" style="inset:0;background:{bg}"></div>{body}
<script>document.body.className=(new URLSearchParams(location.search).get('pass')==='fg')?'fgpass':'basepass';</script>
</body></html>'''

import base64
# a data URI: CSS masks refuse file:// images (cross-origin), so the artwork is inlined
MONO_URL = 'data:image/png;base64,' + base64.b64encode(open(os.path.join(D, '..', '..', '..', 'apps', 'booth', 'renderer', 'public', 'art', 'monogram-ry.png'), 'rb').read()).decode()

def mono(top, h, fill, left=None):
    """The R.Y monogram (alpha mask, 1200:1124). left=None centres it on the strip."""
    w = round(h * 1200 / 1124)
    x = f'left:{(W - w) // 2}px' if left is None else f'left:{left}px'
    return (f'<div class="a base" style="{x};top:{top}px;width:{w}px;height:{h}px;background:{fill};'
            f'-webkit-mask:url({MONO_URL}) center/100% 100% no-repeat;mask:url({MONO_URL}) center/100% 100% no-repeat"></div>')

def slot(n, x, y, w, h, r=0, arch=False):
    return dict(slotNumber=n, sourcePhotoSlot=n, x=x, y=y, width=w, height=h, borderRadius=r, zIndex=10,
                objectFit='cover', objectPosition='center', arch=arch)

def diamond(x, y, s=14, color=GOLD, fill=IVORY):
    return f'<div class="a base" style="left:{x-s/2}px;top:{y-s/2}px;width:{s}px;height:{s}px;transform:rotate(45deg);background:{fill};border:2px solid {color}"></div>'

def rule(y, x0=150, x1=450, color=GOLD):
    m = (x0 + x1) / 2
    return (f'<div class="a base" style="left:{x0}px;width:{m-x0-14}px;top:{y}px;height:2px;background:linear-gradient(90deg,transparent,{color})"></div>'
            f'<div class="a base" style="left:{m+14}px;width:{x1-m-14}px;top:{y}px;height:2px;background:linear-gradient(270deg,transparent,{color})"></div>' + diamond(m, y + 1, 12, color, color))

def outline(s, pad=10, color=GOLD, width=3, arch=False):
    r = s['borderRadius'] + 8
    rad = f'{(s["width"]+2*pad)/2}px {(s["width"]+2*pad)/2}px {r}px {r}px' if arch else f'{r}px'
    return (f'<div class="a base" style="left:{s["x"]-pad}px;top:{s["y"]-pad}px;width:{s["width"]+2*pad}px;height:{s["height"]+2*pad}px;'
            f'border:{width}px solid {color};border-radius:{rad}"></div>')

def border(inset, color, w=2):
    return f'<div class="a base" style="inset:{inset}px;border:{w}px solid {color}"></div>'

def sl3(y0=340, h=400, gap=30, **kw):
    return [slot(i + 1, 50, y0 + i * (h + gap), 500, h, **kw) for i in range(3)]

frames = []

# 1. IVORY HEIRLOOM
slots = sl3()
b = GRAIN + border(18, GOLD, 2) + border(27, 'rgba(176,141,87,.45)', 1)
b += ''.join(diamond(x, y) for x, y in [(18, 18), (582, 18), (18, 1782), (582, 1782)])
b += mono(64, 132, BROWN)
b += rule(236) + f'<div class="a c cap base" style="top:258px;font-size:28px;letter-spacing:.42em;padding-left:.42em;color:{BROWN}">Last Rodeo</div>'
b += ''.join(outline(s) for s in slots)
b += rule(1660) + f'<div class="a c cap base" style="top:1680px;font-size:21px;letter-spacing:.38em;padding-left:.38em;color:{BROWN}">Rale &amp; Yodi</div>'
b += f'<div class="a c it base" style="top:1712px;font-size:27px;color:{BROWN}">6 November 2026</div>'
b += '<div class="a base" style="left:0;width:600px;text-align:center;top:1750px;font-family:Cormorant Garamond,serif;font-weight:600;font-size:19px;letter-spacing:.1em;color:#64563C">@kelanacirebon_</div>'
frames.append(dict(id=1, name='Ivory Heirloom', html=page(b, f'radial-gradient(110% 90% at 50% 35%,#FBF7EE,{IVORY} 55%,#E9DFC9)'), slots=slots))

# 2. ESPRESSO GOLD
slots = sl3()
G = '#C9A66B'
b = border(18, G, 2) + border(27, 'rgba(201,166,107,.4)', 1)
b += ''.join(diamond(x, y, 14, G, '#241B14') for x, y in [(18, 18), (582, 18), (18, 1782), (582, 1782)])
b += mono(58, 140, FOIL)
b += rule(236, 150, 450, G) + '<div class="a c cap base" style="top:258px;font-size:30px;letter-spacing:.4em;padding-left:.4em;color:#F3EAD8">Last Rodeo</div>'
b += ''.join(outline(s, 10, G) for s in slots)
b += rule(1660, 150, 450, G) + '<div class="a c cap base" style="top:1680px;font-size:22px;letter-spacing:.38em;padding-left:.38em;color:#F3EAD8">Rale &amp; Yodi</div>'
b += '<div class="a c it base" style="top:1712px;font-size:28px;color:#E9D3A1">6 November 2026</div>'
b += '<div class="a base" style="left:0;width:600px;text-align:center;top:1750px;font-family:Cormorant Garamond,serif;font-weight:600;font-size:19px;letter-spacing:.1em;color:#E9D3A1">@kelanacirebon_</div>'
frames.append(dict(id=2, name='Espresso Gold', html=page(b, 'radial-gradient(120% 70% at 50% 20%,#3A2C20,#241B14 50%,#16100B)'), slots=slots))

# 3. ARCH TRIO (rounded-top windows, watercolour bouquets at the lower corners)
slots = sl3(y0=330, h=400, gap=34, r=6, arch=True)
b = GRAIN + border(18, GOLD, 2)
b += f'<div class="a c cap base" style="top:56px;font-size:24px;letter-spacing:.46em;padding-left:.46em;color:{BROWN}">Last Rodeo</div>'
b += mono(96, 122, BROWN)
b += rule(236, 170, 430)
b += ''.join(outline(s, 10, GOLD, 3, True) for s in slots)
b += rule(1632, 200, 400) + f'<div class="a c cap base" style="top:1650px;font-size:26px;letter-spacing:.24em;padding-left:.24em;color:{BROWN}">Rale &amp; Yodi</div>'
b += f'<div class="a c it base" style="top:1694px;font-size:32px;color:{BROWN}">6 November 2026</div>'
b += '<img class="a fg" src="BOUQUET" style="left:-40px;bottom:-22px;width:186px;transform:scaleX(-1)">'
b += '<img class="a fg" src="BOUQUET" style="right:-40px;bottom:-22px;width:186px">'
b += '<div class="a base" style="left:0;width:600px;text-align:center;top:1742px;font-family:Cormorant Garamond,serif;font-weight:600;font-size:24px;letter-spacing:.1em;color:#64563C">@kelanacirebon_</div>'
frames.append(dict(id=3, name='Arch Trio', html=page(b, 'linear-gradient(180deg,#F3EBDA,#EADFC8)'), slots=slots))

# 4. GALLERY WHITE (numbered, minimal)
slots = sl3(y0=330, h=380, gap=48, r=2)
b = f'<div class="a base" style="left:50px;top:70px;width:500px;height:2px;background:{BROWN}"></div>'
b += mono(96, 132, BROWN, 50)
b += f'<div class="a cap base" style="right:50px;top:116px;text-align:right;font-size:22px;letter-spacing:.3em;color:{DARK}">Last Rodeo</div>'
b += f'<div class="a it base" style="right:50px;top:160px;text-align:right;font-size:28px;color:{BROWN}">6 November 2026</div>'
b += f'<div class="a base" style="left:50px;top:262px;width:500px;height:1px;background:rgba(100,86,60,.5)"></div>'
b += ''.join(f'<div class="a base" style="left:{s["x"]-6}px;top:{s["y"]-6}px;width:{s["width"]+12}px;height:{s["height"]+12}px;border:1px solid rgba(100,86,60,.55)"></div>' for s in slots)
b += ''.join(f'<div class="a cap base" style="right:50px;top:{s["y"]+s["height"]+16}px;font-size:15px;letter-spacing:.3em;color:{BROWN}">0{s["slotNumber"]}</div>' for s in slots[:2])
b += f'<div class="a base" style="left:50px;top:1640px;width:500px;height:1px;background:rgba(100,86,60,.5)"></div>'
b += f'<div class="a cap base" style="left:50px;top:1664px;font-size:24px;letter-spacing:.34em;color:{BROWN}">Rale &amp; Yodi</div>'
b += f'<div class="a it base" style="left:50px;top:1706px;font-size:28px;color:{BROWN}">Terima kasih sudah hadir</div>'
b += f'<div class="a base" style="left:50px;top:1752px;width:500px;height:2px;background:{BROWN}"></div>'
b += '<div class="a base" style="right:50px;text-align:right;top:1712px;font-family:Cormorant Garamond,serif;font-weight:600;font-size:19px;letter-spacing:.1em;color:#64563C">@kelanacirebon_</div>'
frames.append(dict(id=4, name='Gallery White', html=page(b, '#FCFAF6'), slots=slots))

# 5. RODEO TICKET (admit one, perforated stub)
slots = sl3(y0=290, h=420, gap=30)
b = GRAIN + border(14, DARK, 4) + border(26, 'rgba(63,54,38,.55)', 2)
b += f'<div class="a c cap base" style="top:50px;font-size:20px;letter-spacing:.5em;padding-left:.5em;color:{BROWN}">★ &nbsp; Admit One &nbsp; ★</div>'
b += f'<div class="a c base" style="top:90px;font-family:\'Alfa Slab One\',serif;font-size:76px;line-height:1;color:{DARK}">LAST<br>RODEO</div>'
b += ''.join(f'<div class="a base" style="left:{s["x"]-8}px;top:{s["y"]-8}px;width:{s["width"]+16}px;height:{s["height"]+16}px;border:3px solid {DARK}"></div>' for s in slots)
b += f'<div class="a base" style="left:26px;right:26px;top:1648px;border-top:3px dashed {DARK};opacity:.8"></div>'
b += f'<div class="a c it base" style="top:1662px;font-size:40px;color:{DARK}">Rale &amp; Yodi</div>'
b += f'<div class="a c cap base" style="top:1710px;font-size:23px;letter-spacing:.26em;padding-left:.26em;color:{BROWN}">6 November 2026</div>'
b += '<div class="a base" style="left:0;width:600px;text-align:center;top:1742px;font-family:Cormorant Garamond,serif;font-weight:600;font-size:22px;letter-spacing:.1em;color:#64563C">@kelanacirebon_</div>'
notches = [dict(cx=0, cy=1648, r=22), dict(cx=W, cy=1648, r=22)]
frames.append(dict(id=5, name='Rodeo Ticket', html=page(b, '#F1E5C6'), slots=slots, notches=notches))

for f in frames:
    open(f'{D}/frame-{f["id"]}.html', 'w').write(f['html'].replace('BOUQUET', 'file:///home/user/kelana-booth/apps/booth/renderer/public/art/bouquet-4.png'))
json.dump([{k: v for k, v in f.items() if k != 'html'} for f in frames], open(f'{D}/spec.json', 'w'), indent=1)
print(len(frames), 'strips')
