// Kelana splash screen, shared by the booth and the POS. It is written into
// index.html, so it shows before any script has loaded. The app takes it away
// with the helper in each app's lib/splash.ts.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const logo = readFileSync(
  fileURLToPath(new URL('../../../apps/pos/public/kelana-logo.svg', import.meta.url)),
  'utf8'
);
const [lines, mark, shine, star, elana] = [
  ...logo.matchAll(/<path fill="[^"]*"(?: fill-rule="evenodd")? d="([^"]*)"/g),
].map((m) => m[1].trim());
const strokes = lines
  .split(/(?=M )/)
  .map((d, i) => `<path class="ks-line" style="--i:${i}" fill="#515543" d="${d.trim()}"/>`);

const css = `
@property --ks-hole{syntax:'<length-percentage>';inherits:false;initial-value:0px}
/* Moved so that the letters, without the speed lines, sit above the text. */#kelana-splash{position:fixed;inset:0;z-index:2147483000;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:30px;overflow:hidden;background:radial-gradient(circle at 50% 46%,#4f93c9 0,#2f6c9f 45%,#1d456b 100%);color:#fff;font-family:'Plus Jakarta Sans Variable',system-ui,sans-serif;text-align:center}
#kelana-splash::before{content:'';position:absolute;left:50%;top:50%;width:220vmax;height:220vmax;margin:-110vmax;background:repeating-conic-gradient(#ffffff14 0 10deg,#0000 10deg 20deg);animation:ks-turn 40s linear infinite}
#kelana-splash svg{position:relative;left:calc(min(74vw,520px)*-.057);width:min(74vw,520px);overflow:visible;filter:drop-shadow(0 8px 14px #0f2a4466)}
#kelana-splash path{stroke:#fff;stroke-width:44;stroke-linejoin:round;paint-order:stroke}
#kelana-splash .ks-shine{stroke:none}
#kelana-splash :is(path,g){transform-box:fill-box;transform-origin:center}
.ks-mark{animation:ks-pop .5s cubic-bezier(.2,1.35,.4,1) .06s both}
.ks-name{animation:ks-slide .45s cubic-bezier(.2,1.2,.4,1) .2s both}
.ks-line{animation:ks-dash .45s cubic-bezier(.2,.8,.3,1) calc(.12s + var(--i)*.07s) both,ks-rush 1.5s ease-in-out calc(.9s + var(--i)*.12s) infinite}
.ks-star{animation:ks-star .4s cubic-bezier(.2,1.6,.4,1) .32s both,ks-twinkle 1.5s ease-in-out .9s infinite}
#kelana-splash p{margin:0;position:relative;font-weight:800;font-size:24px;letter-spacing:-.01em;animation:ks-rise .4s ease-out .22s both}
#kelana-splash small{position:absolute;inset:auto 24px max(32px,env(safe-area-inset-bottom));font-size:15px;color:#fff;animation:ks-fade .4s 10s both}
#kelana-splash.ks-out{pointer-events:none;animation:ks-open .42s cubic-bezier(.6,0,.3,1) forwards;-webkit-mask:radial-gradient(circle,#0000 var(--ks-hole),#000 calc(var(--ks-hole) + 1px));mask:radial-gradient(circle,#0000 var(--ks-hole),#000 calc(var(--ks-hole) + 1px))}
@keyframes ks-pop{from{opacity:0;transform:scale(.6) rotate(-8deg)}}
@keyframes ks-turn{to{transform:rotate(1turn)}}
@keyframes ks-dash{from{opacity:0;transform:translateX(-160px)}}
@keyframes ks-slide{from{opacity:0;transform:translateX(-120px)}}
@keyframes ks-rush{50%{transform:translateX(-34px) scaleX(.82)}}
@keyframes ks-star{from{opacity:0;transform:scale(0) rotate(-90deg)}}
@keyframes ks-twinkle{50%{transform:scale(.68) rotate(45deg)}}
@keyframes ks-rise{from{opacity:0;transform:translateY(10px)}}
@keyframes ks-fade{from{opacity:0}}
@keyframes ks-open{to{--ks-hole:75vmax}}
@media (prefers-reduced-motion:reduce){#kelana-splash *,#kelana-splash::before{animation:none}#kelana-splash small{animation:ks-fade 0s 10s both}#kelana-splash.ks-out{animation-duration:.01s}}
@media print{#kelana-splash{display:none}}
`.replace(/\n/g, '');

/**
 * @param {{ label: string, guest?: [pattern: string, label: string], only?: string, slow: string }} options
 * `guest` shows another name on addresses that match its pattern.
 * `only` leaves the splash out on every address that does not match.
 */
export const kelanaSplash = ({ label, guest, only, slow }) => {
  // Written in place, so the other name never flashes first.
  const text = guest
    ? `<script>document.currentScript.parentNode.textContent=new RegExp(${JSON.stringify(guest[0])}).test(location.pathname+location.hash)?${JSON.stringify(guest[1])}:${JSON.stringify(label)}</script>`
    : label;
  // First inside the splash, so it is gone before anything is drawn.
  const skip = only
    ? `<script>new RegExp(${JSON.stringify(only)}).test(location.pathname+location.hash)||document.currentScript.parentNode.remove()</script>`
    : '';
  return {
    name: 'kelana-splash',
    transformIndexHtml: (html) =>
      html.replace(
        '<div id="root"></div>',
        `<div id="kelana-splash" role="status">${skip}<style>${css}</style><svg viewBox="37 27 2532 711" aria-hidden="true"><path class="ks-name" fill="#5e4d42" d="${elana}"/><g class="ks-mark"><path fill="#537796" fill-rule="evenodd" d="${mark}"/><path class="ks-shine" fill="#fff" d="${shine}"/></g>${strokes.join('')}<path class="ks-star" fill="#cfad63" d="${star}"/></svg><p>${text}</p><small>${slow}</small></div>
    <div id="root"></div>`
      ),
  };
};
