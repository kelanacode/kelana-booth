"""Builds poster.html: the WANTED / REWARD photo-frame prop (A2 420 x 594 mm trim, 3 mm bleed). Run build.js to render the PDF."""
import base64, os
D = os.path.dirname(os.path.abspath(__file__))
rider = 'data:image/png;base64,' + base64.b64encode(open(os.path.join(D, '..', '..', '..', 'apps', 'booth', 'renderer', 'public', 'art', 'rider-ink.png'), 'rb').read()).decode()
# geometry in mm on the 335 x 489 bleed page
PW, PH = 426, 600
HX, HY, HW, HH, HR = 58, 134, 310, 346, 5
BAN_T, BAN_B = 480, 568
CAC = '<rect x="24" y="8" width="13" height="108" rx="6.5"/><path d="M24 70 H14 a5 5 0 0 1 -5 -5 V44 a6 6 0 0 1 12 0 V58 H24z"/><path d="M37 56 H47 a5 5 0 0 0 5 -5 V30 a6 6 0 0 0 -12 0 V44 H37z"/>'

def cactus_svg(left, top, w, h):
    """A shaded saguaro: ribbed trunk, two curved arms, spines, a blossom and a mound of red earth."""
    ribs = ''.join(f'<path d="M{x} 22 V150" stroke="#C9AD72" stroke-width="1.3" opacity=".75"/><path d="M{x} 22 V150" stroke="#B0925A" stroke-width="2.2" stroke-dasharray="0 7" stroke-linecap="round" opacity=".8" transform="translate(1.6 0)"/>' for x in (41, 50, 59))
    return (f'<svg class="abs" style="left:{left}mm;top:{top}mm;width:{w}mm;height:{h}mm;overflow:visible" viewBox="0 0 100 170">'
            '<defs><linearGradient id="cg" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#FFF3D4"/><stop offset=".4" stop-color="#F4E2B8"/><stop offset="1" stop-color="#C9AD72"/></linearGradient></defs>'
            '<ellipse cx="50" cy="158" rx="50" ry="10" fill="#7E2C1C" opacity=".55"/><ellipse cx="50" cy="154" rx="44" ry="9" fill="#B24A2C"/><ellipse cx="50" cy="151" rx="36" ry="6" fill="#D2713B"/>'
            '<path d="M50 112 H26 a11 11 0 0 1 -11 -11 V60" fill="none" stroke="#C9AD72" stroke-width="19" stroke-linecap="round" transform="translate(0 0)"/>'
            '<path d="M50 92 H76 a11 11 0 0 0 11 -11 V40" fill="none" stroke="#C9AD72" stroke-width="19" stroke-linecap="round"/>'
            '<path d="M34 148 V32 a16 16 0 0 1 32 0 V148Z" fill="url(#cg)" stroke="#C9AD72" stroke-width="1.5"/>'
            '<path d="M50 112 H26 a11 11 0 0 1 -11 -11 V60 M50 92 H76 a11 11 0 0 0 11 -11 V40" fill="none" stroke="url(#cg)" stroke-width="15.5" stroke-linecap="round"/>'
            '<path d="M50 112 H26 a11 11 0 0 1 -11 -11 V60 M50 92 H76 a11 11 0 0 0 11 -11 V40" fill="none" stroke="#FFF6DC" stroke-opacity=".7" stroke-width="2.8" stroke-linecap="round" transform="translate(-3 0)"/>'
            f'{ribs}'
            '<path d="M44 40 q-8 4 -12 12 M56 52 q8 4 12 12 M44 90 q-8 4 -12 12 M56 110 q8 2 12 8" fill="none" stroke="#B0925A" stroke-width="1.6" stroke-linecap="round"/>'
            '<g fill="#E8794A" stroke="#9B2C2A" stroke-width="1.2"><circle cx="50" cy="19" r="4.6"/><circle cx="44" cy="23" r="3.6"/><circle cx="56" cy="23" r="3.6"/></g><circle cx="50" cy="21" r="2" fill="#F8D98E"/>'
            '<g fill="#7E2C1C" opacity=".8"><ellipse cx="22" cy="152" rx="6" ry="3"/><ellipse cx="80" cy="150" rx="5" ry="2.6"/></g></svg>')

html = f'''<!doctype html><html lang="id"><head><meta charset="utf-8"><title>WANTED Reward Frame A2 (properti foto tamu)</title>
<!-- Properti foto "WANTED / REWARD": jadi A2 = 420 x 594 mm, bleed 3 mm (halaman 426 x 600 mm). Lubang foto {HW} x {HH} mm, sudut {HR} mm.
     ?mode=art (cetak) | ?mode=cut (garis potong) | ?mode=preview (contoh). Dirender oleh build.js; dihasilkan oleh gen.py. -->
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Alfa+Slab+One&family=Playfair+Display:wght@600;700&family=Special+Elite&display=swap">
<style>
:root{{--red:#9B2C2A;--dark:#5A1E1A;--paper:#E9BE80;--cream:#F4E2B8}}
*{{box-sizing:border-box;margin:0;padding:0}}html,body{{background:#fff}}
.sheet{{position:relative;width:{PW}mm;height:{PH}mm;overflow:hidden}}.abs{{position:absolute}}
.paper{{inset:0;background:radial-gradient(110% 90% at 50% 34%,#F0CB92,var(--paper) 55%,#D49C5A)}}
.rays{{inset:0;background:repeating-conic-gradient(from -90deg at 50% 36%,rgba(255,244,214,.34) 0 4deg,rgba(255,244,214,0) 4deg 8deg);-webkit-mask:linear-gradient(#000 0 70%,transparent);mask:linear-gradient(#000 0 70%,transparent)}}
.grain{{inset:0;mix-blend-mode:multiply;opacity:.4}}.burn{{inset:0;background:radial-gradient(140% 120% at 50% 50%,transparent 60%,rgba(120,60,20,.35) 82%,rgba(70,30,10,.7))}}
.b1{{left:13mm;top:13mm;right:13mm;bottom:13mm;border:1.5mm solid var(--dark)}}.b2{{left:18mm;top:18mm;right:18mm;bottom:18mm;border:.5mm solid var(--red)}}
.wanted{{left:0;right:0;top:38mm;text-align:center;font-family:'Alfa Slab One',serif;font-size:60mm;line-height:1;color:var(--red);letter-spacing:1.4mm;text-shadow:1.4mm 1.4mm 0 rgba(255,236,190,.6)}}
.star{{top:60mm;font-size:20mm;color:var(--red);line-height:1}}
.sub{{left:0;right:0;top:99mm;text-align:center;font-family:'Playfair Display',serif;font-weight:700;font-size:14mm;letter-spacing:3.4mm;color:#8A3A22;padding-left:3.4mm}}
.sub::before,.sub::after{{content:'';display:inline-block;width:22mm;height:.7mm;background:#8A3A22;vertical-align:middle;margin:0 7mm}}
.holeFrame{{left:{HX-5}mm;top:{HY-5}mm;width:{HW+10}mm;height:{HH+5}mm;border:1.6mm solid var(--dark);border-bottom:0;border-radius:{HR+3}mm {HR+3}mm 0 0}}
.holeFrame::after{{content:'';position:absolute;inset:1.4mm 1.4mm 0 1.4mm;border:.5mm solid var(--red);border-bottom:0;border-radius:{HR+1}mm {HR+1}mm 0 0}}
.hole{{left:{HX}mm;top:{HY}mm;width:{HW}mm;height:{HH}mm;border-radius:{HR}mm {HR}mm 0 0}}
.holePaper{{background:var(--paper)}}.holePreview{{background:linear-gradient(180deg,#8FA67C,#5E7352);box-shadow:inset 0 0 14mm rgba(0,0,0,.45)}}
.holeCut{{border:.4mm dashed #e6007e;background:transparent}}.holeLabel{{color:#fff;font-family:'Special Elite',monospace;font-size:9mm;letter-spacing:2.4mm;text-align:center;padding-top:110mm;opacity:.85}}
.banner{{left:14.5mm;right:14.5mm;top:{BAN_T}mm;height:{PH-14.5-BAN_T}mm;background:linear-gradient(180deg,#A93431,#8B2624);box-shadow:inset 0 0 10mm rgba(60,10,10,.55)}}
.banner::before{{content:'';position:absolute;left:2.4mm;right:2.4mm;top:2.4mm;bottom:2.4mm;border:.6mm solid rgba(244,226,184,.55)}}
.reward{{left:0;right:0;top:{BAN_T+16}mm;text-align:center;font-family:'Alfa Slab One',serif;font-size:40mm;line-height:1;color:var(--cream);letter-spacing:1.2mm;text-shadow:1mm 1mm 0 rgba(60,10,10,.55)}}
.rsub{{left:0;right:0;top:{BAN_T+71}mm;text-align:center;font-family:'Playfair Display',serif;font-weight:700;font-size:20mm;letter-spacing:1.4mm;color:var(--cream)}}
.rsub::before,.rsub::after{{content:'';display:inline-block;width:34mm;height:.7mm;background:var(--cream);vertical-align:middle;margin:0 8mm;opacity:.8}}
.canyon{{top:{BAN_T-92}mm;height:92mm}}
.cutSheet{{background:#fff}}.guide{{border:.25mm solid #00aeef}}.cutText{{font-family:'Special Elite',monospace;font-size:5.2mm;color:#333}}
</style></head><body><script>const mode=new URLSearchParams(location.search).get('mode')||'art';</script>
<div class="sheet" id="art">
<div class="abs paper"></div><div class="abs rays"></div>
<svg class="abs grain" width="100%" height="100%"><filter id="g"><feTurbulence type="fractalNoise" baseFrequency="0.7" numOctaves="3" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 .4  0 0 0 0 .26  0 0 0 0 .1  0 0 0 .9 0"/></filter><rect width="100%" height="100%" filter="url(#g)"/></svg>
<div class="abs burn"></div><div class="abs b1"></div><div class="abs b2"></div>
<div class="abs star" style="left:24mm">★</div><div class="abs star" style="right:24mm">★</div>
<div class="abs wanted">WANTED</div><div class="abs sub">DEAD OR ALIVE</div>
<svg class="abs canyon" style="left:19mm;width:{HX-19-5}mm" viewBox="0 0 40 80" preserveAspectRatio="none"><path d="M0 80 V30 L6 28 L9 10 L20 8 L23 34 L40 38 V80Z" fill="#B24A2C"/><path d="M0 80 V52 L14 50 L17 36 L30 36 L32 56 L40 58 V80Z" fill="#D2713B"/><path d="M0 80 V66 L40 62 V80Z" fill="#E59A4E"/></svg>
<svg class="abs canyon" style="right:19mm;width:{HX-19-5}mm;transform:scaleX(-1)" viewBox="0 0 40 80" preserveAspectRatio="none"><path d="M0 80 V34 L8 30 L11 12 L24 10 L27 36 L40 40 V80Z" fill="#B24A2C"/><path d="M0 80 V54 L12 52 L16 38 L28 38 L31 58 L40 60 V80Z" fill="#D2713B"/><path d="M0 80 V68 L40 64 V80Z" fill="#E59A4E"/></svg>
<div class="abs holeFrame"></div><div class="abs hole holePaper" id="hole"></div>
<div class="abs banner"></div>
{cactus_svg(36.5, BAN_T-6.4, 60, 102)}
<div class="abs" style="left:322.5mm;top:500.9mm;height:69.1mm;aspect-ratio:1103/1030;background:#F4E2B8;-webkit-mask:url({rider}) center/100% 100% no-repeat;mask:url({rider}) center/100% 100% no-repeat;transform:scaleX(-1)"></div>
<div class="abs reward">REWARD</div><div class="abs rsub">$1000</div>
</div>
<div class="sheet cutSheet" id="cut" style="display:none">
<div class="abs guide" style="left:0;top:0;width:{PW}mm;height:{PH}mm;border-color:#bbb"></div><div class="abs guide" style="left:3mm;top:3mm;width:{PW-6}mm;height:{PH-6}mm"></div>
<div class="abs holeCut" style="left:{HX}mm;top:{HY}mm;width:{HW}mm;height:{HH}mm;border-radius:{HR}mm {HR}mm 0 0"></div>
<div class="abs cutText" style="left:12mm;top:10mm">Panduan potong properti WANTED / REWARD &middot; A2 jadi 420 x 594 mm</div>
<div class="abs cutText" style="left:12mm;top:18mm;color:#00aeef">Biru: batas potong (trim) 420 x 594 mm &middot; abu-abu: bleed 3 mm</div>
<div class="abs cutText" style="left:12mm;top:26mm;color:#e6007e">Magenta putus-putus: potong lubang foto {HW} x {HH} mm (atas membulat {HR} mm, bawah lurus mengikuti banner)</div>
<div class="abs cutText" style="left:12mm;top:34mm">Lubang: {HX-3} mm dari tepi kiri trim, {HY-3} mm dari tepi atas trim</div>
</div>
<script>const art=document.getElementById('art'),cut=document.getElementById('cut'),hole=document.getElementById('hole');
if(mode==='cut'){{art.style.display='none';cut.style.display='block'}}
if(mode==='preview'){{hole.className='abs hole holePreview';hole.innerHTML='<div class="holeLabel">WAJAH<br>TAMU</div>'}}</script>
</body></html>'''
open(os.path.join(D, 'poster-a2.html'), 'w').write(html)
print('ok')
