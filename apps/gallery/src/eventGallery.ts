import { themeTokenCssVars, type BoothTheme } from '@photo-booth/types';

export interface EventGallerySlide {
  token: string;
  /** Framed result image (served via /d/:token/framed.png). */
  image: string;
  /** Scannable QR (SVG data URL) pointing at the guest's own /p/:token page. */
  qr: string | null;
  link: string;
}

const esc = (value: string): string =>
  value.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);

/** Swipeable slideshow of every framed result of an event, each with its QR. */
export const renderEventGallery = (params: { name: string; slides: EventGallerySlide[]; theme: BoothTheme }): string => {
  const themeVars = Object.entries(themeTokenCssVars(params.theme))
    .map(([name, value]) => `${name}:${value};`)
    .join('');
  const title = esc(params.name || 'Galeri Event');
  const slides = params.slides
    .map(
      (s, i) => `<section class="slide" data-i="${i}">
  <div class="card">
    <img src="${esc(s.image)}" alt="Foto ${i + 1}" loading="${i < 2 ? 'eager' : 'lazy'}" decoding="async"/>
    ${s.qr ? `<a class="qr" href="${esc(s.link)}" target="_blank" rel="noopener"><img src="${s.qr}" alt="QR foto ${i + 1}"/><span>Scan untuk simpan</span></a>` : ''}
  </div>
</section>`,
    )
    .join('');
  const empty = params.slides.length === 0;
  return `<!doctype html>
<html lang="id"><head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"/>
<meta name="robots" content="noindex"/>
<title>${title} · Galeri Kelana</title>
<style>
:root{${themeVars} --bg:var(--pbx-ui-bg); --panel:var(--pbx-ui-panel); --hi:var(--pbx-ui-hi); color-scheme:dark}
*{box-sizing:border-box} html,body{margin:0;height:100%}
body{display:flex;flex-direction:column;color:#fff;background:linear-gradient(180deg,var(--bg),var(--panel));font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;overflow:hidden}
header{padding:calc(14px + env(safe-area-inset-top,0px)) 18px 8px;text-align:center}
h1{margin:0;font-size:1.2rem;font-weight:800}
.count{margin:2px 0 0;font-size:.82rem;color:rgba(255,255,255,.6)}
.track{flex:1;min-height:0;display:flex;overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none;-webkit-overflow-scrolling:touch}
.track::-webkit-scrollbar{display:none}
.slide{flex:0 0 100%;scroll-snap-align:center;display:flex;align-items:center;justify-content:center;padding:8px 16px;min-height:0}
.card{position:relative;max-height:100%;max-width:100%;display:flex;align-items:center;justify-content:center}
.card>img{display:block;max-height:calc(100svh - 150px);max-width:100%;width:auto;height:auto;border-radius:8px;box-shadow:0 18px 44px rgba(0,0,0,.55);background:#fff}
.qr{position:absolute;right:8px;bottom:8px;display:grid;gap:2px;justify-items:center;padding:6px;border-radius:10px;background:#fff;color:#222;text-decoration:none;font-size:.6rem;font-weight:700;box-shadow:0 4px 14px rgba(0,0,0,.4)}
.qr img{width:min(26vw,104px);height:auto;display:block}
.nav{position:fixed;top:50%;transform:translateY(-50%);width:44px;height:44px;border-radius:50%;border:0;background:rgba(0,0,0,.45);color:#fff;font-size:1.4rem;cursor:pointer;display:none}
.nav.l{left:10px}.nav.r{right:10px}
@media (hover:hover) and (pointer:fine){.nav{display:block}}
.empty{margin:auto;color:rgba(255,255,255,.6);padding:24px;text-align:center}
</style></head><body>
<header><h1>${title}</h1><p class="count" id="count">${empty ? '' : `1 / ${params.slides.length}`}</p></header>
${empty ? '<p class="empty">Belum ada foto untuk event ini.</p>' : `<main class="track" id="track">${slides}</main>
<button class="nav l" id="prev" aria-label="Sebelumnya">‹</button><button class="nav r" id="next" aria-label="Berikutnya">›</button>`}
<script>
(function(){
  var t=document.getElementById('track'); if(!t) return;
  var n=${params.slides.length}, c=document.getElementById('count');
  function idx(){return Math.max(0,Math.min(n-1,Math.round(t.scrollLeft/t.clientWidth)));}
  function go(i){t.scrollTo({left:Math.max(0,Math.min(n-1,i))*t.clientWidth,behavior:'smooth'});}
  t.addEventListener('scroll',function(){c.textContent=(idx()+1)+' / '+n;},{passive:true});
  document.getElementById('prev').onclick=function(){go(idx()-1)};
  document.getElementById('next').onclick=function(){go(idx()+1)};
  addEventListener('keydown',function(e){if(e.key==='ArrowRight')go(idx()+1);if(e.key==='ArrowLeft')go(idx()-1);});
})();
</script></body></html>`;
};
