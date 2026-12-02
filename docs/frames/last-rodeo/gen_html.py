"""Five American-western Last Rodeo photostrip designs (rustic wood, parchment, wanted newspaper, sunset, black & white).
One strip = 600 x 1800 px with 3 photo slots; the 4R sheet (1200 x 1800) carries two identical strips that are cut in
half. Generates HTML + slot spec; render.js screenshots it, compose.py cuts the photo holes."""
import base64, json, os

D = os.path.dirname(os.path.abspath(__file__))
ART = os.path.join(D, '..', '..', '..', 'apps', 'booth', 'renderer', 'public', 'art')
W, H = 600, 1800
FONTS = ('<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Rye&family=Alfa+Slab+One&family=Special+Elite'
         '&family=Anton&family=Oswald:wght@500;700&display=swap">')
CREAM, PARCH, DARKW, BROWN, GOLD = '#F4E6C4', '#E6D1A0', '#3A2616', '#64563C', '#D9B25F'
GOLDG = 'linear-gradient(100deg,#8B6B3A 0%,#F0D88E 28%,#C9A04C 52%,#F6E7B4 76%,#8B6B3A 100%)'


def data_uri(name):
    return 'data:image/png;base64,' + base64.b64encode(open(os.path.join(ART, name), 'rb').read()).decode()


MONO_URL, RIDER_URL = data_uri('monogram-ry.png'), data_uri('rider-ink.png')


def page(body, bg):
    return f'''<!doctype html><html><head><meta charset="utf-8">{FONTS}<style>
*{{box-sizing:border-box;margin:0;padding:0}}html,body{{width:{W}px;height:{H}px;background:transparent}}
body{{position:relative;overflow:hidden;font-family:'Special Elite',monospace;color:{DARKW}}}
.a{{position:absolute}}.c{{left:0;width:{W}px;text-align:center}}.rye{{font-family:'Rye',serif}}.slab{{font-family:'Alfa Slab One',serif}}
.anton{{font-family:'Anton',sans-serif}}.osw{{font-family:'Oswald',sans-serif;font-weight:700}}
body.fgpass .base,body.fgpass .bg{{display:none}} body.basepass .fg{{display:none}}
</style></head><body>
<svg width="0" height="0" style="position:absolute"><defs>
<linearGradient id="gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8B6B3A"/><stop offset=".3" stop-color="#F6E7B4"/><stop offset=".55" stop-color="#C9A04C"/><stop offset="1" stop-color="#7A5A28"/></linearGradient>
<linearGradient id="steel" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#E8E8E8"/><stop offset=".45" stop-color="#8E8E8E"/><stop offset="1" stop-color="#3A3A3A"/></linearGradient>
<radialGradient id="glow"><stop offset="0" stop-color="#FFD58A" stop-opacity=".95"/><stop offset="1" stop-color="#FFB347" stop-opacity="0"/></radialGradient>
</defs></svg>
<div class="a bg base" style="inset:0;background:{bg}"></div>{body}
<script>document.body.className=(new URLSearchParams(location.search).get('pass')==='fg')?'fgpass':'basepass';</script>
</body></html>'''


def slot(n, x, y, w, h, r=0):
    return dict(slotNumber=n, sourcePhotoSlot=n, x=x, y=y, width=w, height=h, borderRadius=r, zIndex=10,
                objectFit='cover', objectPosition='center', arch=False)


def sl3(y0, h, gap, x=50, w=500):
    return [slot(i + 1, x, y0 + i * (h + gap), w, h) for i in range(3)]


def el(cls, style, inner=''):
    return f'<div class="a {cls}" style="{style}">{inner}</div>'


def mask(url, left, top, w, h, fill, cls='base', extra=''):
    return el(cls, f'left:{left}px;top:{top}px;width:{w}px;height:{h}px;background:{fill};'
                   f'-webkit-mask:url({url}) center/100% 100% no-repeat;mask:url({url}) center/100% 100% no-repeat;{extra}')


def mono(top, h, fill, left=None, cls='base'):
    w = round(h * 1200 / 1124)
    return mask(MONO_URL, (W - w) // 2 if left is None else left, top, w, h, fill, cls)


def star(cx, cy, r, fill='url(#gold)', cls='base', rot=0, stroke='#5A3E14'):
    import math
    pts = []
    for i in range(10):
        a = math.pi / 5 * i - math.pi / 2
        rr = r if i % 2 == 0 else r * 0.42
        pts.append(f'{cx + rr * math.cos(a):.1f},{cy + rr * math.sin(a):.1f}')
    return (f'<svg class="a {cls}" style="left:0;top:0" width="{W}" height="{H}"><polygon points="{" ".join(pts)}" fill="{fill}" '
            f'stroke="{stroke}" stroke-width="2" stroke-linejoin="round" transform="rotate({rot} {cx} {cy})"/></svg>')


def horseshoe(cx, cy, s=1.0, rot=0, cls='base'):
    return (f'<svg class="a {cls}" style="left:0;top:0" width="{W}" height="{H}"><g transform="translate({cx} {cy}) rotate({rot}) scale({s})">'
            '<path d="M-34 44 L-34 -6 A34 40 0 0 1 34 -6 L34 44" fill="none" stroke="#2A1D12" stroke-width="22" stroke-linecap="round" opacity=".45" transform="translate(3 4)"/>'
            '<path d="M-34 44 L-34 -6 A34 40 0 0 1 34 -6 L34 44" fill="none" stroke="url(#steel)" stroke-width="18" stroke-linecap="round"/>'
            '<g fill="#2A1D12"><circle cx="-34" cy="-16" r="3.4"/><circle cx="-34" cy="6" r="3.4"/><circle cx="-30" cy="28" r="3.4"/>'
            '<circle cx="34" cy="-16" r="3.4"/><circle cx="34" cy="6" r="3.4"/><circle cx="30" cy="28" r="3.4"/><circle cx="-18" cy="-36" r="3.4"/><circle cx="18" cy="-36" r="3.4"/></g></g></svg>')


def rope_h(x, y, w, h=14, cls='base', light='#D8BC82', dark='#5A4126'):
    return el(cls, f'left:{x}px;top:{y}px;width:{w}px;height:{h}px;border-radius:{h/2}px;'
                   f'background:repeating-linear-gradient(60deg,{dark} 0 {h*0.34}px,{light} {h*0.34}px {h*0.68}px);'
                   f'box-shadow:0 2px 3px rgba(0,0,0,.45),inset 0 1px 1px rgba(255,255,255,.35)')


def rope_frame(s, pad=14, t=12, cls='base', light='#D8BC82', dark='#5A4126'):
    x, y, w, h = s['x'] - pad - t, s['y'] - pad - t, s['width'] + 2 * (pad + t), s['height'] + 2 * (pad + t)
    return el(cls, f'left:{x}px;top:{y}px;width:{w}px;height:{h}px;padding:{t}px;border-radius:6px;'
                   f'background:repeating-linear-gradient(58deg,{dark} 0 {t*0.4}px,{light} {t*0.4}px {t*0.8}px);'
                   f'-webkit-mask:linear-gradient(#000 0 0) content-box exclude,linear-gradient(#000 0 0);'
                   f'mask:linear-gradient(#000 0 0) content-box exclude,linear-gradient(#000 0 0);filter:drop-shadow(0 2px 2px rgba(0,0,0,.5))')


def gold_frame(s, pad=10, cls='base'):
    x, y, w, h = s['x'] - pad, s['y'] - pad, s['width'] + 2 * pad, s['height'] + 2 * pad
    return (el(cls, f'left:{x}px;top:{y}px;width:{w}px;height:{h}px;border:5px solid transparent;border-image:{GOLDG} 1;'
                    'box-shadow:0 3px 6px rgba(0,0,0,.5),inset 0 0 0 2px rgba(60,35,10,.55)') +
            el(cls, f'left:{x+9}px;top:{y+9}px;width:{w-18}px;height:{h-18}px;border:2px solid rgba(60,35,10,.6)'))


def wood(c1='#6B4A2E', c2='#3E2A18', plank=150, opacity=.9, extra=''):
    """Wood planks: stretched noise for the grain, dark seams and a slight tone change per plank."""
    seams = ''.join(f'<rect x="0" y="{y}" width="{W}" height="3" fill="#1E130A" opacity=".85"/><rect x="0" y="{y+3}" width="{W}" height="2" fill="#fff" opacity=".07"/>'
                    for y in range(plank, H, plank))
    tones = ''.join(f'<rect x="0" y="{y}" width="{W}" height="{plank}" fill="#{("000000" if (y // plank) % 2 else "ffffff")}" opacity="{.07 if (y // plank) % 2 else .06}"/>' for y in range(0, H, plank))
    return (f'<div class="a base" style="inset:0;background:linear-gradient(90deg,{c1},{c2} 55%,{c1})"></div>'
            f'<svg class="a base" style="inset:0" width="{W}" height="{H}"><filter id="wd"><feTurbulence type="fractalNoise" baseFrequency="0.008 0.45" numOctaves="4" seed="7"/>'
            '<feColorMatrix values="0 0 0 0 .08  0 0 0 0 .05  0 0 0 0 .02  0 0 0 1.3 -.2"/></filter>'
            f'<rect width="100%" height="100%" filter="url(#wd)" opacity="{opacity}" style="mix-blend-mode:multiply"/>{tones}{seams}</svg>{extra}')


def parchment(top, height, round_top=True):
    """An aged paper panel with a torn top edge, stains and burnt corners."""
    pts = ''.join(f'L{x},{top + (6 if (x // 20) % 2 else -2) + ((x * 7) % 9)}' for x in range(0, W + 1, 20))
    return (f'<svg class="a base" style="left:0;top:0" width="{W}" height="{H}"><defs><filter id="pp"><feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="4" seed="3"/>'
            '<feColorMatrix values="0 0 0 0 .55  0 0 0 0 .38  0 0 0 0 .16  0 0 0 .75 0"/></filter>'
            f'<radialGradient id="pb" cx=".5" cy=".4" r=".8"><stop offset="0" stop-color="#F6E9C8"/><stop offset=".65" stop-color="{PARCH}"/><stop offset="1" stop-color="#B8964F"/></radialGradient>'
            f'<clipPath id="pc"><path d="M0,{top + 4} {pts} L{W},{H} L0,{H} Z"/></clipPath></defs>'
            f'<g clip-path="url(#pc)"><rect x="0" y="{top - 12}" width="{W}" height="{height + 24}" fill="url(#pb)"/>'
            f'<rect x="0" y="{top - 12}" width="{W}" height="{height + 24}" filter="url(#pp)" opacity=".55" style="mix-blend-mode:multiply"/>'
            f'<ellipse cx="500" cy="{top + 80}" rx="90" ry="50" fill="#8A5A22" opacity=".14"/><ellipse cx="90" cy="{top + height - 70}" rx="110" ry="60" fill="#8A5A22" opacity=".16"/></g>'
            f'<path d="M0,{top + 4} {pts}" fill="none" stroke="#6B4A22" stroke-width="2" opacity=".55"/></svg>')


def nail(x, y, r=7):
    return el('base', f'left:{x-r}px;top:{y-r}px;width:{2*r}px;height:{2*r}px;border-radius:50%;'
                      'background:radial-gradient(circle at 35% 30%,#F3E2B4,#8A6A33 60%,#3B2A12);box-shadow:1px 2px 2px rgba(0,0,0,.55)')


def sheriff_badge(cx, cy, r, cls='fg', text='RODEO'):
    import math
    pts = []
    for i in range(12):
        a = math.pi / 6 * i - math.pi / 2
        rr = r if i % 2 == 0 else r * 0.62
        pts.append(f'{cx + rr * math.cos(a):.1f},{cy + rr * math.sin(a):.1f}')
    balls = ''.join(f'<circle cx="{cx + r*math.cos(math.pi/3*i - math.pi/2):.1f}" cy="{cy + r*math.sin(math.pi/3*i - math.pi/2):.1f}" r="{r*0.1:.1f}" fill="url(#gold)" stroke="#5A3E14" stroke-width="2"/>' for i in range(6))
    return (f'<svg class="a {cls}" style="left:0;top:0" width="{W}" height="{H}" ><g style="filter:drop-shadow(2px 4px 3px rgba(0,0,0,.55))">'
            f'<polygon points="{" ".join(pts)}" fill="url(#gold)" stroke="#5A3E14" stroke-width="2.4" stroke-linejoin="round"/>{balls}'
            f'<circle cx="{cx}" cy="{cy}" r="{r*0.46:.1f}" fill="none" stroke="#5A3E14" stroke-width="2.4"/>'
            f'<text x="{cx}" y="{cy+r*0.1:.1f}" text-anchor="middle" font-family="Alfa Slab One" font-size="{r*0.2:.1f}" fill="#4A320F">{text}</text>'
            f'<text x="{cx}" y="{cy-r*0.12:.1f}" text-anchor="middle" font-family="Alfa Slab One" font-size="{r*0.16:.1f}" fill="#4A320F">★</text></g></svg>')


def cactus(x, y, h, color, cls='base', flip=False):
    s = h / 120
    return (f'<svg class="a {cls}" style="left:{x}px;top:{y}px" width="{60*s:.0f}" height="{h}" viewBox="0 0 60 120"'
            f' {"style=transform:scaleX(-1)" if flip else ""}><g fill="{color}"><rect x="24" y="8" width="13" height="108" rx="6.5"/>'
            '<path d="M24 70 H14 a5 5 0 0 1 -5 -5 V44 a6 6 0 0 1 12 0 V58 H24z"/><path d="M37 56 H47 a5 5 0 0 0 5 -5 V30 a6 6 0 0 0 -12 0 V44 H37z"/></g></svg>')


def text(t, top, size, cls='rye', color=CREAM, extra='', left=0, width=W, align='center'):
    return el(f'base {cls}', f'left:{left}px;width:{width}px;top:{top}px;text-align:{align};font-size:{size}px;line-height:1.05;color:{color};{extra}', t)


IG = '@kelanacirebon_'
frames = []

# ---------------------------------------------------------------- 1. SALOON WOOD
slots = sl3(262, 392, 26)
b = wood('#7A5535', '#4A301A', 160)
b += star(300, 40, 26, rot=0) + star(220, 46, 19) + star(380, 46, 19) + star(150, 54, 14) + star(450, 54, 14)
b += mono(78, 150, GOLDG)
b += ''.join(gold_frame(s) for s in slots)
b += horseshoe(78, 1530, 0.9, -18) + nail(24, 24) + nail(576, 24)
b += parchment(1556, 244)
b += text('LAST RODEO', 1570, 66, 'rye', '#4A2514', 'letter-spacing:1px;text-shadow:1px 1px 0 rgba(255,245,215,.6)')
b += text('RALE &amp; YODI', 1644, 30, 'osw', '#4A2514', 'letter-spacing:7px')
b += text('6 NOVEMBER 2026', 1684, 22, 'cls', '#4A2514', 'letter-spacing:3px')
b += text(IG, 1720, 21, 'cls', '#6B4622', 'letter-spacing:1px')
b += sheriff_badge(520, 1530, 52)
frames.append(dict(id=1, name='Saloon Wood', html=page(b, '#4A301A'), slots=slots))

# ---------------------------------------------------------------- 2. WANTED TIMES (newspaper)
slots = sl3(352, 372, 24)
INK = '#2B2620'
b = ('<div class="a base" style="inset:0;background:radial-gradient(120% 90% at 50% 40%,#E7D4A2,#D3B97B 70%,#B99A58)"></div>'
     '<svg class="a base" style="inset:0" width="600" height="1800"><filter id="np"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="5"/><feColorMatrix values="0 0 0 0 .35  0 0 0 0 .25  0 0 0 0 .1  0 0 0 .9 0"/></filter>'
     '<rect width="100%" height="100%" filter="url(#np)" opacity=".32" style="mix-blend-mode:multiply"/></svg>')
b += el('base', f'left:26px;right:26px;top:26px;height:3px;background:{INK}') + el('base', f'left:26px;right:26px;top:34px;height:1px;background:{INK}')
b += text('★ &nbsp;THE RODEO TIMES&nbsp; ★', 48, 30, 'cls', INK, 'letter-spacing:5px;font-weight:700;font-family:Special Elite,monospace')
b += text('VOL. 1 &nbsp;|&nbsp; MOST LOVED COUPLE &nbsp;|&nbsp; 06 NOV 2026', 94, 15, 'cls', INK, 'letter-spacing:2px')
b += el('base', f'left:26px;right:26px;top:122px;height:2px;background:{INK}')
b += text('WANTED', 138, 168, 'anton', INK, 'letter-spacing:6px;transform:scaleY(1.05)')
b += el('base', f'left:26px;right:26px;top:324px;height:3px;background:{INK}')
b += ''.join(el('base', f'left:{s["x"]-9}px;top:{s["y"]-9}px;width:{s["width"]+18}px;height:{s["height"]+18}px;border:3px solid {INK};box-shadow:0 0 0 2px rgba(43,38,32,.35)') for s in slots)
b += el('base', f'left:26px;right:26px;top:1540px;height:2px;background:{INK}')
b += mono(1562, 130, INK, 40)
b += text('RALE &amp; YODI', 1578, 36, 'osw', INK, 'letter-spacing:4px;font-size:36px', left=200, width=360, align='left')
b += text('6 NOVEMBER 2026', 1624, 21, 'cls', INK, 'letter-spacing:2px', left=200, width=360, align='left')
b += text(IG, 1660, 20, 'cls', '#5A4A2A', 'letter-spacing:1px', left=200, width=360, align='left')
b += el('base', f'left:26px;right:26px;top:1696px;height:42px;background:{INK};display:flex;align-items:center;justify-content:center;'
                f"color:#F0E2B8;font-family:'Special Elite',monospace;font-size:21px;letter-spacing:3px", '★ REWARD: SELAMANYA BERSAMA ★')
frames.append(dict(id=2, name='Wanted Times', html=page(b, '#D3B97B'), slots=slots))

# ---------------------------------------------------------------- 3. SUNSET RODEO (dusk sky, bulbs, mesas, barrels, rider)
slots = sl3(214, 388, 26)
CAC = '<rect x="24" y="8" width="13" height="108" rx="6.5"/><path d="M24 70 H14 a5 5 0 0 1 -5 -5 V44 a6 6 0 0 1 12 0 V58 H24z"/><path d="M37 56 H47 a5 5 0 0 0 5 -5 V30 a6 6 0 0 0 -12 0 V44 H37z"/>'
import math
stars_svg = ''.join(f'<circle cx="{(i*97+31)%600}" cy="{(i*53+11)%190}" r="{1+(i%3)*0.6:.1f}" fill="#FFF3D6" opacity="{0.5+(i%4)*0.12:.2f}"/>' for i in range(26))
bulbs = ''
for i in range(13):
    t = i / 12
    x = -6 + t * 612
    y = 22 + 26 * 4 * t * (1 - t)
    col = ['#FFE9A8', '#FFB347', '#FFD27A'][i % 3]
    bulbs += f'<circle cx="{x:.1f}" cy="{y+9:.1f}" r="15" fill="#FFC96B" opacity=".28"/><ellipse cx="{x:.1f}" cy="{y+9:.1f}" rx="6" ry="8" fill="{col}" stroke="#7A2E12" stroke-width="1"/>'
bulb_wire = 'M-6 22 Q 300 74 606 22'
fence = ''.join(f'<rect x="{x}" y="{1686-(i%2)*4}" width="7" height="58" rx="2" fill="#1B0818"/>' for i, x in enumerate(range(14, 600, 58)))
grass = ''.join(f'<path d="M{x} 1766 q-5 -20 -9 -26 M{x} 1766 q2 -22 3 -32 M{x} 1766 q6 -16 12 -22" fill="none" stroke="#1B0818" stroke-width="2.4" stroke-linecap="round"/>' for x in range(10, 600, 36))
def barrel(x, y, w=62, h=80):
    return (f'<path d="M{x+5} {y} C{x-4} {y+22} {x-4} {y+56} {x+5} {y+h} H{x+w-5} C{x+w+4} {y+56} {x+w+4} {y+22} {x+w-5} {y} Z" fill="#2A0F26"/>'
            f'<path d="M{x-1} {y+18} Q{x+w/2} {y+26} {x+w+1} {y+18} M{x-1} {y+h-18} Q{x+w/2} {y+h-10} {x+w+1} {y+h-18}" fill="none" stroke="#6A2E55" stroke-width="3.4"/>'
            f'<ellipse cx="{x+w/2}" cy="{y}" rx="{w/2-4}" ry="5" fill="#5A2548"/>')
barrels = barrel(150, 1606) + barrel(214, 1606) + barrel(182, 1528)
scene = f"""<svg class="a base" style="left:0;top:0" width="600" height="1800" viewBox="0 0 600 1800"><defs>
<linearGradient id="sk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2F2152"/><stop offset=".14" stop-color="#5A2A5E"/><stop offset=".4" stop-color="#B8514F"/><stop offset=".66" stop-color="#F08C45"/><stop offset=".82" stop-color="#FBC878"/><stop offset=".9" stop-color="#FFE2A0"/></linearGradient>
<radialGradient id="sn"><stop offset="0" stop-color="#FFFBE6"/><stop offset=".35" stop-color="#FFE9A8"/><stop offset=".62" stop-color="#FFC067" stop-opacity=".7"/><stop offset="1" stop-color="#FF9A3C" stop-opacity="0"/></radialGradient>
<linearGradient id="gr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3A1630"/><stop offset="1" stop-color="#1B0818"/></linearGradient>
<linearGradient id="cl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFD6A0" stop-opacity=".9"/><stop offset="1" stop-color="#8E3F6A" stop-opacity=".6"/></linearGradient></defs>
<rect width="600" height="1800" fill="url(#sk)"/>{stars_svg}
<circle cx="300" cy="1612" r="290" fill="url(#sn)"/><circle cx="300" cy="1612" r="70" fill="#FFF6D2"/>
{''.join(f'<polygon points="300,1612 292,1150 308,1150" fill="#FFF3C8" opacity=".07" transform="rotate({i*30-90} 300 1612)"/>' for i in range(13))}
<path d="M40 140 q60 -16 140 -6 q90 -14 150 6 q-60 16 -150 12 q-90 8 -140 -12z" fill="url(#cl)"/>
<path d="M360 100 q60 -14 130 -4 q70 -12 120 6 q-70 14 -130 10 q-70 6 -120 -12z" fill="url(#cl)" opacity=".8"/>
<path d="M10 1480 q50 -10 110 -2 q50 -8 90 4 q-50 10 -100 8 q-60 4 -100 -10z" fill="url(#cl)" opacity=".7"/>
<g fill="none" stroke="#3A1630" stroke-width="2.4" stroke-linecap="round"><path d="M420 1470 q7 -9 14 0 q7 -9 14 0"/><path d="M450 1490 q5 -7 10 0 q5 -7 10 0"/><path d="M392 1495 q5 -7 10 0 q5 -7 10 0"/></g>
<g transform="translate(0 -46)"><path d="M0 1612 L0 1560 L60 1556 L84 1530 L196 1528 L220 1558 L330 1562 L352 1546 L440 1544 L464 1570 L600 1574 V1630Z" fill="#B5506A" opacity=".85"/>
<path d="M0 1640 L0 1598 L110 1594 L140 1572 L250 1570 L276 1598 L400 1604 L440 1640 L520 1620 L560 1600 L600 1602 V1660Z" fill="#8A3A58"/>
<path d="M0 1676 C120 1654 240 1664 360 1674 S520 1668 600 1654 V1800 H0Z" fill="#552245"/>
<g fill="#2A0F26">{barrels}<g transform="translate(36 1560) scale(1.5)">{CAC}</g><g transform="translate(110 1620) scale(.9)">{CAC}</g><g transform="translate(548 1590) scale(1.1)">{CAC}</g></g></g>
<path d="M0 1700 C150 1684 300 1706 600 1688 V1800 H0Z" fill="url(#gr)"/>
{grass}
<g fill="#FFD9A0">{''.join(f'<circle cx="{(i*79+40)%600}" cy="{1560+(i*37)%160}" r="{2+(i%3)}" opacity=".6"/>' for i in range(10))}</g>
</svg>"""
b = el('base', 'inset:0;background:#2F2152') + scene
b += f'<svg class="a base" style="left:0;top:0" width="600" height="1800"><path d="{bulb_wire}" fill="none" stroke="#2A0F26" stroke-width="2"/>{bulbs}</svg>'
b += mono(84, 104, GOLDG)
b += ''.join(el('base', f'left:{s["x"]-12}px;top:{s["y"]-12}px;width:{s["width"]+24}px;height:{s["height"]+24}px;background:#5A2240;border:3px solid #F6D08A;'
                        'box-shadow:0 0 0 3px #5A2240,0 0 28px rgba(255,170,80,.45),0 6px 10px rgba(30,8,28,.6)') for s in slots)
b += ''.join(el('base', f'left:{s["x"]-5}px;top:{s["y"]-5}px;width:{s["width"]+10}px;height:{s["height"]+10}px;border:3px solid #F6D08A') for s in slots)
b += mask(RIDER_URL, 312, 1462, 190, 178, '#2A0E26', 'base', 'transform:scaleX(-1)')
b += el('base', 'left:0;top:1706px;width:600px;height:94px;background:linear-gradient(180deg,rgba(27,8,24,0),rgba(27,8,24,.55))')
b += text('LAST RODEO', 1634, 52, 'rye', '#FFF1CC', 'letter-spacing:1px;text-shadow:3px 3px 0 #3A1230')
b += text('★ RALE &amp; YODI &nbsp;·&nbsp; 06.11.2026 ★', 1696, 20, 'osw', '#FFE2A8', 'letter-spacing:3px')
b += text(IG, 1724, 17, 'cls', '#FFD9A0', 'letter-spacing:1px')
b += el('base', 'inset:0;box-shadow:inset 0 0 70px rgba(30,8,28,.5);pointer-events:none')
frames.append(dict(id=3, name='Sunset Rodeo', html=page(b, '#2F2152'), slots=slots))

# ---------------------------------------------------------------- 4. BARN NIGHT (dark wood, lanterns, rope frames)
slots = sl3(298, 380, 34)
b = wood('#3B2615', '#1F130A', 150, .95)
b += el('base', 'left:-80px;top:-60px;width:360px;height:360px;background:radial-gradient(circle,rgba(255,190,90,.55),rgba(255,160,60,0) 65%)')
b += el('base', 'left:320px;top:-60px;width:360px;height:360px;background:radial-gradient(circle,rgba(255,190,90,.55),rgba(255,160,60,0) 65%)')
for lx in (74, 526):
    b += (f'<svg class="a base" style="left:{lx-26}px;top:0" width="52" height="150" viewBox="0 0 52 150"><line x1="26" y1="0" x2="26" y2="42" stroke="#1A1008" stroke-width="3"/>'
          '<rect x="12" y="40" width="28" height="8" rx="2" fill="#2A1D12"/><rect x="14" y="48" width="24" height="46" rx="4" fill="#FFB347" stroke="#2A1D12" stroke-width="3"/>'
          '<rect x="19" y="54" width="14" height="34" rx="6" fill="#FFF0B8"/><rect x="12" y="94" width="28" height="8" rx="2" fill="#2A1D12"/><path d="M26 40 Q 8 30 16 22" fill="none" stroke="#2A1D12" stroke-width="3"/></svg>')
b += mono(36, 120, GOLDG)
b += text('LAST RODEO', 172, 56, 'rye', '#F4E1B0', 'letter-spacing:1px;text-shadow:2px 2px 0 #140B05')
b += rope_h(60, 252, 480, 12)
b += ''.join(rope_frame(s, 12, 12) for s in slots)
b += ''.join(nail(x, y, 6) for x in (30, 570) for y in (300, 760, 1220))
b += el('base', 'left:44px;top:1520px;width:512px;height:214px;background:#EFE0B8;border:6px double #3A2616;box-shadow:0 6px 12px rgba(0,0,0,.6)')
b += el('base', 'left:58px;top:1534px;width:484px;height:186px;border:2px solid #3A2616')
b += text('RALE &amp; YODI', 1550, 44, 'rye', '#3A2616', 'letter-spacing:1px')
b += text('FIRST RODEO PARTY', 1612, 22, 'osw', '#5A3A1C', 'letter-spacing:6px')
b += text('6 NOVEMBER 2026', 1652, 22, 'cls', '#3A2616', 'letter-spacing:3px')
b += text(IG, 1686, 20, 'cls', '#6B4622', 'letter-spacing:1px')
b += sheriff_badge(534, 1520, 46)
frames.append(dict(id=4, name='Barn Night', html=page(b, '#2A1B0E'), slots=slots))

# ---------------------------------------------------------------- 5. SHERIFF B&W (black and white, matches the backdrops)
slots = sl3(352, 372, 26)
b = el('base', 'inset:0;background:#F4F0E6')
b += ('<svg class="a base" style="inset:0" width="600" height="1800"><filter id="bn"><feTurbulence type="fractalNoise" baseFrequency="0.7" numOctaves="2" seed="9"/>'
      '<feColorMatrix values="0 0 0 0 .2  0 0 0 0 .2  0 0 0 0 .2  0 0 0 .8 0"/></filter><rect width="100%" height="100%" filter="url(#bn)" opacity=".16" style="mix-blend-mode:multiply"/></svg>')
b += el('base', 'left:0;top:0;width:600px;height:318px;background:#111')
b += rope_h(18, 18, 564, 12, 'base', '#EDEDED', '#333') + rope_h(18, 288, 564, 12, 'base', '#EDEDED', '#333')
b += star(300, 62, 22, '#F4F0E6', stroke='#111') + star(232, 68, 15, '#F4F0E6', stroke='#111') + star(368, 68, 15, '#F4F0E6', stroke='#111')
b += mono(96, 116, '#F4F0E6', 70)
b += text('LAST<br>RODEO', 90, 68, 'slab', '#F4F0E6', 'line-height:1.0;letter-spacing:2px', left=236, width=340, align='left')
b += ''.join(el('base', f'left:{s["x"]-14}px;top:{s["y"]-14}px;width:{s["width"]+28}px;height:{s["height"]+28}px;background:#111') for s in slots)
b += ''.join(el('base', f'left:{s["x"]-6}px;top:{s["y"]-6}px;width:{s["width"]+12}px;height:{s["height"]+12}px;border:2px solid #F4F0E6') for s in slots)
b += el('base', 'left:0;top:1540px;width:600px;height:260px;background:#111')
b += rope_h(18, 1552, 564, 12, 'base', '#EDEDED', '#333')
b += text('RALE &amp; YODI', 1596, 40, 'slab', '#F4F0E6', 'letter-spacing:4px')
b += text('6 NOVEMBER 2026', 1652, 22, 'cls', '#D8D4C8', 'letter-spacing:4px')
b += text(IG, 1698, 21, 'cls', '#BEBAAE', 'letter-spacing:1px')
b += el('base', 'left:18px;top:1740px;width:564px;height:12px;background:repeating-linear-gradient(60deg,#333 0 4px,#EDEDED 4px 8px);border-radius:6px')
b += sheriff_badge(300, 1540, 40, 'fg')
frames.append(dict(id=5, name='Sheriff B&amp;W', html=page(b, '#F4F0E6'), slots=slots))

for f in frames:
    open(f'{D}/frame-{f["id"]}.html', 'w').write(f['html'])
json.dump([{k: v for k, v in f.items() if k != 'html'} for f in frames], open(f'{D}/spec.json', 'w'), indent=1)
print(len(frames), 'strips')
