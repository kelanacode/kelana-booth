"""Generates the five Last Rodeo frame designs (HTML + slot spec). 1200 x 1800 px = 4R at 300 dpi."""
import json, os

D = os.path.dirname(os.path.abspath(__file__))
W, H = 1200, 1800
FONTS = ('<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,500;0,600;1,500;1,600'
         '&family=Cinzel:wght@500;600&family=Special+Elite&family=Alfa+Slab+One&display=swap">')
BROWN, DARK, GOLD, IVORY = '#64563C', '#3F3626', '#B08D57', '#F6F0E4'
FOIL = 'linear-gradient(100deg,#8B6B3A 0%,#E9D3A1 26%,#B08D57 50%,#F3E4BC 74%,#9A7840 100%)'
GRAIN = ('<svg style="position:absolute;inset:0" width="1200" height="1800"><filter id="g"><feTurbulence type="fractalNoise" '
         'baseFrequency="0.8" numOctaves="2" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 .42 0 0 0 0 .36 0 0 0 0 .26 0 0 0 .9 0"/>'
         '</filter><rect width="100%" height="100%" filter="url(#g)" opacity=".13" style="mix-blend-mode:multiply"/></svg>')

def page(body, bg, extra_css=''):
    return f'''<!doctype html><html><head><meta charset="utf-8">{FONTS}<style>
*{{box-sizing:border-box;margin:0;padding:0}}html,body{{width:{W}px;height:{H}px;background:transparent}}
body{{position:relative;overflow:hidden;font-family:'Cormorant Garamond',serif;color:{DARK}}}
.a{{position:absolute}}.c{{left:0;width:{W}px;text-align:center}}
.cap{{font-family:'Cinzel',serif;font-weight:600;text-transform:uppercase}}
.it{{font-style:italic}}
body.fgpass .base{{display:none}} body.basepass .fg{{display:none}}
body.fgpass .bg{{display:none}}
{extra_css}</style></head><body class="">
<div class="a bg base" style="inset:0;background:{bg}"></div>{body}
<script>document.body.className = (new URLSearchParams(location.search).get('pass')==='fg')?'fgpass':'basepass';</script>
</body></html>'''

def slot(n, x, y, w, h, r=0, arch=False):
    return dict(slotNumber=n, sourcePhotoSlot=n, x=x, y=y, width=w, height=h, borderRadius=r, zIndex=10,
                objectFit='cover', objectPosition='center', arch=arch)

def diamond(x, y, s=16, color=GOLD, fill=IVORY):
    return f'<div class="a base" style="left:{x-s/2}px;top:{y-s/2}px;width:{s}px;height:{s}px;transform:rotate(45deg);background:{fill};border:2px solid {color}"></div>'

def rule(y, x0=380, x1=820, color=GOLD, mid=True):
    s = f'<div class="a base" style="left:{x0}px;width:{(x1-x0)/2-18}px;top:{y}px;height:2px;background:linear-gradient(90deg,transparent,{color})"></div>'
    s += f'<div class="a base" style="left:{(x0+x1)/2+18}px;width:{(x1-x0)/2-18}px;top:{y}px;height:2px;background:linear-gradient(270deg,transparent,{color})"></div>'
    if mid: s += diamond((x0+x1)/2, y+1, 14, color, color)
    return s

def outline(sl, pad=12, color=GOLD, width=3, radius_extra=10, arch=False):
    r = sl['borderRadius'] + radius_extra
    rad = f'{(sl["width"]+2*pad)/2}px {(sl["width"]+2*pad)/2}px {r}px {r}px' if arch else f'{r}px'
    return (f'<div class="a base" style="left:{sl["x"]-pad}px;top:{sl["y"]-pad}px;width:{sl["width"]+2*pad}px;'
            f'height:{sl["height"]+2*pad}px;border:{width}px solid {color};border-radius:{rad}"></div>')

def border(inset, color, w=2):
    return f'<div class="a base" style="inset:{inset}px;border:{w}px solid {color}"></div>'

frames = []

# ---------- 1. IVORY HEIRLOOM: three stacked photos, monogram header ----------
slots = [slot(1, 110, 340, 980, 410), slot(2, 110, 780, 980, 410), slot(3, 110, 1220, 980, 410)]
body = GRAIN.replace('<svg', '<svg class="base"') + border(34, GOLD, 2) + border(46, 'rgba(176,141,87,.45)', 1)
body += ''.join(diamond(x, y) for x, y in [(34, 34), (1166, 34), (34, 1766), (1166, 1766)])
body += f'<div class="a c it base" style="top:62px;font-size:170px;line-height:1;color:{BROWN};font-weight:500">RnY</div>'
body += rule(252) + f'<div class="a c cap base" style="top:274px;font-size:38px;letter-spacing:.42em;padding-left:.42em;color:{BROWN}">Last Rodeo</div>'
body += ''.join(outline(s, 14) for s in slots)
body += rule(1670, 330, 870) + f'<div class="a c cap base" style="top:1686px;font-size:27px;letter-spacing:.38em;padding-left:.38em;color:{BROWN}">Rale &amp; Yodi</div>'
body += f'<div class="a c it base" style="top:1722px;font-size:32px;color:{BROWN}">6 November 2026</div>'
frames.append(dict(id=1, name='Ivory Heirloom', html=page(body, f'radial-gradient(110% 90% at 50% 35%,#FBF7EE,{IVORY} 55%,#E9DFC9)'), slots=slots))

# ---------- 2. ESPRESSO GOLD: 2x2 photos, foil lettering ----------
w2 = 505
slots = [slot(1, 80, 380, w2, 560), slot(2, 615, 380, w2, 560), slot(3, 80, 970, w2, 560), slot(4, 615, 970, w2, 560)]
body = f'<div class="a base" style="inset:0;background:radial-gradient(120% 80% at 50% 25%,#3A2C20,#241B14 50%,#16100B)"></div>'
body += border(34, '#C9A66B', 2) + border(46, 'rgba(201,166,107,.4)', 1)
body += ''.join(diamond(x, y, 16, '#C9A66B', '#241B14') for x, y in [(34, 34), (1166, 34), (34, 1766), (1166, 1766)])
body += f'<div class="a c it base" style="top:70px;font-size:190px;line-height:1;font-weight:500;background:{FOIL};-webkit-background-clip:text;background-clip:text;color:transparent">RnY</div>'
body += rule(288, 330, 870, '#C9A66B') + '<div class="a c cap base" style="top:312px;font-size:40px;letter-spacing:.42em;padding-left:.42em;color:#F3EAD8">Last Rodeo</div>'
body += ''.join(outline(s, 12, '#C9A66B') for s in slots)
body += rule(1608, 330, 870, '#C9A66B') + '<div class="a c cap base" style="top:1636px;font-size:28px;letter-spacing:.4em;padding-left:.4em;color:#F3EAD8">Rale &amp; Yodi</div>'
body += '<div class="a c it base" style="top:1682px;font-size:36px;color:#E9D3A1">6 November 2026</div>'
frames.append(dict(id=2, name='Espresso Gold', html=page(body, '#241B14'), slots=slots))

# ---------- 3. ARCH DUO: two arched windows, watercolour bouquets ----------
slots = [slot(1, 170, 300, 860, 640, 8, True), slot(2, 170, 1000, 860, 640, 8, True)]
body = GRAIN.replace('<svg', '<svg class="base"') + border(34, GOLD, 2)
body += f'<div class="a c cap base" style="top:78px;font-size:34px;letter-spacing:.46em;padding-left:.46em;color:{BROWN}">Last Rodeo</div>'
body += f'<div class="a c it base" style="top:128px;font-size:96px;line-height:1;color:{BROWN};font-weight:500">RnY</div>'
body += rule(252, 430, 770)
body += ''.join(outline(s, 14, GOLD, 3, 10, True) for s in slots)
body += rule(1704, 360, 840) + f'<div class="a c cap base" style="top:1726px;font-size:26px;letter-spacing:.4em;padding-left:.4em;color:{BROWN}">Rale &amp; Yodi &nbsp;·&nbsp; 6.11.2026</div>'
body += '<img class="a fg" src="BOUQUET" style="left:-70px;bottom:-30px;width:400px;transform:scaleX(-1)">'
body += '<img class="a fg" src="BOUQUET" style="right:-70px;bottom:-30px;width:400px">'
frames.append(dict(id=3, name='Arch Duo', html=page(body, f'linear-gradient(180deg,#F3EBDA,#EADFC8)'), slots=slots))

# ---------- 4. GALLERY WHITE: one hero photo + three small ----------
sm = 323
slots = [slot(1, 90, 300, 1020, 860, 2), slot(2, 90, 1190, sm, 330, 2), slot(3, 90 + sm + 25, 1190, sm, 330, 2), slot(4, 90 + 2 * (sm + 25), 1190, sm, 330, 2)]
body = f'<div class="a base" style="left:90px;top:96px;width:1020px;height:2px;background:{BROWN}"></div>'
body += f'<div class="a it base" style="left:90px;top:120px;font-size:150px;line-height:1;color:{BROWN};font-weight:500">RnY</div>'
body += f'<div class="a cap base" style="right:90px;top:128px;text-align:right;font-size:32px;letter-spacing:.34em;color:{DARK}">Last Rodeo</div>'
body += f'<div class="a it base" style="right:90px;top:182px;text-align:right;font-size:36px;color:{BROWN}">6 November 2026</div>'
body += f'<div class="a base" style="left:90px;top:268px;width:1020px;height:1px;background:rgba(100,86,60,.5)"></div>'
body += ''.join(f'<div class="a base" style="left:{s["x"]-6}px;top:{s["y"]-6}px;width:{s["width"]+12}px;height:{s["height"]+12}px;border:1px solid rgba(100,86,60,.55)"></div>' for s in slots)
body += f'<div class="a base" style="left:90px;top:1576px;width:1020px;height:1px;background:rgba(100,86,60,.5)"></div>'
body += f'<div class="a cap base" style="left:90px;top:1618px;font-size:34px;letter-spacing:.4em;color:{BROWN}">Rale &amp; Yodi</div>'
body += f'<div class="a it base" style="right:90px;top:1612px;text-align:right;font-size:40px;color:{BROWN}">Terima kasih sudah hadir</div>'
body += f'<div class="a base" style="left:90px;top:1700px;width:1020px;height:2px;background:{BROWN}"></div>'
frames.append(dict(id=4, name='Gallery White', html=page(body, '#FCFAF6'), slots=slots))

# ---------- 5. RODEO TICKET: admit-two ticket with a perforated stub ----------
slots = [slot(1, 100, 330, 1000, 390), slot(2, 100, 760, 1000, 390), slot(3, 100, 1190, 1000, 390)]
body = GRAIN.replace('<svg', '<svg class="base"') + border(30, DARK, 5) + border(46, 'rgba(63,54,38,.55)', 2)
body += f'<div class="a c cap base" style="top:78px;font-size:30px;letter-spacing:.5em;padding-left:.5em;color:{BROWN}">★ &nbsp; Admit Two &nbsp; ★</div>'
body += f'<div class="a c base" style="top:112px;font-family:\'Alfa Slab One\',serif;font-size:112px;line-height:1;color:{DARK}">LAST RODEO</div>'
body += f'<div class="a c it base" style="top:234px;font-size:50px;color:{BROWN}">RnY · Rale &amp; Yodi</div>'
body += ''.join(f'<div class="a base" style="left:{s["x"]-10}px;top:{s["y"]-10}px;width:{s["width"]+20}px;height:{s["height"]+20}px;border:4px solid {DARK}"></div>' for s in slots)
body += f'<div class="a base" style="left:46px;right:46px;top:1626px;border-top:4px dashed {DARK};opacity:.8"></div>'
body += f'<div class="a cap base" style="left:100px;top:1664px;font-size:26px;letter-spacing:.3em;color:{BROWN}">Pesta Penutup</div>'
body += f'<div class="a it base" style="left:100px;top:1700px;font-size:44px;color:{DARK}">6 November 2026</div>'
bars = ''.join(f'<div class="a base" style="left:{760+i*11}px;top:1660px;width:{3 if i%3 else 6}px;height:76px;background:{DARK}"></div>' for i in range(34))
body += bars + f'<div class="a cap base" style="left:760px;top:1738px;font-size:15px;letter-spacing:.4em;color:{BROWN}">No. 0611 2026</div>'
notches = [dict(cx=0, cy=1626, r=30), dict(cx=W, cy=1626, r=30)]
frames.append(dict(id=5, name='Rodeo Ticket', html=page(body, '#F1E5C6'), slots=slots, notches=notches))

for f in frames:
    open(f'{D}/frame-{f["id"]}.html', 'w').write(f['html'].replace('BOUQUET', 'file:///home/user/kelana-booth/apps/booth/renderer/public/art/bouquet-4.png'))
json.dump([{k: v for k, v in f.items() if k != 'html'} for f in frames], open(f'{D}/spec.json', 'w'), indent=1)
print(len(frames), 'frames')
