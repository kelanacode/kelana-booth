/**
 * The phone remote page, served as one self-contained document (no build step,
 * no external files, so it keeps working with no internet at the venue).
 * Written without backticks or template placeholders on purpose: it is a plain
 * string here.
 */
export const REMOTE_PAGE = String.raw`<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="theme-color" content="#141214">
<title>Kelana Remote</title>
<style>
  * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
  html, body { margin: 0; height: 100%; background: #141214; color: #fff;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
  body { display: flex; flex-direction: column; padding: env(safe-area-inset-top) 14px env(safe-area-inset-bottom); }
  header { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 14px 2px 10px; }
  .screen { font-size: 12px; letter-spacing: .16em; text-transform: uppercase; color: #9a96a0; font-weight: 700; }
  .title { font-size: 26px; font-weight: 900; letter-spacing: -.02em; margin-top: 2px; }
  .dot { width: 12px; height: 12px; border-radius: 50%; background: #d33; flex: none; box-shadow: 0 0 0 4px rgba(221,51,51,.2); }
  .dot.on { background: #2ecc71; box-shadow: 0 0 0 4px rgba(46,204,113,.2); }
  main { flex: 1; overflow-y: auto; display: grid; align-content: start; grid-template-columns: 1fr 1fr; gap: 12px; padding: 6px 0 20px; }
  button { font: inherit; border: 0; border-radius: 18px; color: #fff; font-weight: 900; text-transform: uppercase;
    letter-spacing: .06em; touch-action: manipulation; transition: transform .08s, opacity .15s; }
  button:active:not(:disabled) { transform: scale(.97); }
  button:disabled { opacity: .35; }
  .primary { grid-column: 1 / -1; min-height: 112px; font-size: 24px; background: #e8467c; box-shadow: 0 6px 0 rgba(0,0,0,.35); }
  .secondary { min-height: 84px; font-size: 17px; background: #3a3640; box-shadow: 0 5px 0 rgba(0,0,0,.35); padding: 0 10px; }
  .danger { background: #8a2b2b; }
  .list { grid-column: 1 / -1; min-height: 64px; font-size: 16px; background: #2a2630; text-align: left; padding: 0 18px;
    text-transform: none; letter-spacing: 0; box-shadow: 0 4px 0 rgba(0,0,0,.3); }
  .empty { grid-column: 1 / -1; text-align: center; color: #9a96a0; padding: 60px 10px; font-size: 16px; line-height: 1.5; }
  .pressed { outline: 3px solid #fff; }
</style>
</head>
<body>
<header>
  <div>
    <div class="screen" id="hint">Layar booth</div>
    <div class="title" id="title">Menyambungkan…</div>
  </div>
  <div class="dot" id="dot" title="Koneksi"></div>
</header>
<main id="buttons"><div class="empty">Menunggu booth…</div></main>
<script>
(function () {
  var TITLES = {
    CONTEXT_BUMPER: 'Layar awal', UNLOCK: 'Voucher', TUTORIAL: 'Tutorial', SELECT_FRAME: 'Pilih frame',
    PHOTO_CAPTURE: 'Ambil foto', PHOTO_REVIEW: 'Cek foto', ARRANGE: 'Atur foto', EFFECTS: 'Filter & GIF',
    PRINT_QR: 'Hasil & QR', COMPLETE: 'Selesai'
  };
  var token = new URLSearchParams(location.search).get('t') || '';
  var q = '?t=' + encodeURIComponent(token);
  var titleEl = document.getElementById('title');
  var hintEl = document.getElementById('hint');
  var dotEl = document.getElementById('dot');
  var box = document.getElementById('buttons');
  var lastActions = [];
  var locked = false;

  function setOnline(on) { dotEl.className = 'dot' + (on ? ' on' : ''); }

  function render(state) {
    titleEl.textContent = TITLES[state.screen] || state.screen || 'Booth';
    lastActions = state.actions || [];
    box.textContent = '';
    if (!lastActions.length) {
      var empty = document.createElement('div');
      empty.className = 'empty';
      empty.textContent = 'Tidak ada tombol di layar ini. Booth berjalan sendiri.';
      box.appendChild(empty);
      return;
    }
    lastActions.forEach(function (action) {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = action.label;
      b.disabled = !!action.disabled;
      var kind = action.kind || 'secondary';
      b.className = kind === 'list' ? 'list' : kind + (kind === 'danger' ? ' secondary' : '');
      b.addEventListener('click', function () {
        // Destructive buttons (end the guest's session) ask first, so a stray tap does nothing.
        if (kind === 'danger' && !window.confirm(action.label + '? Sesi tamu saat ini akan diakhiri.')) return;
        press(action.id, b);
      });
      box.appendChild(b);
    });
  }

  function press(id, el) {
    if (locked) return;
    locked = true;
    el.classList.add('pressed');
    if (navigator.vibrate) navigator.vibrate(25);
    fetch('/cmd' + q, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: id }) })
      .catch(function () { setOnline(false); })
      .then(function () { setTimeout(function () { locked = false; el.classList.remove('pressed'); }, 350); });
  }

  function connect() {
    var es = new EventSource('/events' + q);
    es.onopen = function () { setOnline(true); };
    es.onmessage = function (event) {
      setOnline(true);
      hintEl.textContent = 'Layar booth';
      try { render(JSON.parse(event.data)); } catch (e) { /* ignore a bad frame */ }
    };
    es.onerror = function () {
      setOnline(false);
      hintEl.textContent = 'Terputus, menyambung ulang…';
    };
  }
  connect();
})();
</script>
</body>
</html>`;
