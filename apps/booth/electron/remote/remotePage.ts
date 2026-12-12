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
  .head-right { display: flex; align-items: center; gap: 12px; }
  .refresh { width: 44px; height: 44px; border-radius: 50%; background: #3a3640; font-size: 22px; line-height: 1; padding: 0; box-shadow: none; letter-spacing: 0; }
  .refresh.spin { animation: spin .7s linear infinite; }
  @keyframes spin { to { transform: rotate(360deg); } }
  .retry { margin-top: 16px; min-height: 56px; padding: 0 28px; background: #3a3640; font-size: 16px; box-shadow: none; }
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
  <div class="head-right">
    <button type="button" class="refresh" id="refresh" aria-label="Segarkan" title="Segarkan">&#8635;</button>
    <div class="dot" id="dot" title="Koneksi"></div>
  </div>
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
  var es = null;
  var lastSeen = Date.now();
  var refreshEl = document.getElementById('refresh');

  function setOnline(on) { dotEl.className = 'dot' + (on ? ' on' : ''); }

  // Ask the booth to report its buttons again, and show what the server has now.
  function resync() {
    return fetch('/resync' + q, { method: 'POST' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (state) { if (state) { lastSeen = Date.now(); setOnline(true); hintEl.textContent = 'Layar booth'; render(state); } })
      .catch(function () { setOnline(false); hintEl.textContent = 'Tidak terhubung ke booth'; });
  }

  function render(state) {
    titleEl.textContent = TITLES[state.screen] || state.screen || 'Booth';
    lastActions = state.actions || [];
    box.textContent = '';
    if (!lastActions.length) {
      var empty = document.createElement('div');
      empty.className = 'empty';
      empty.textContent = 'Tidak ada tombol di layar ini. Kalau booth sedang menunggu, ketuk Segarkan.';
      var again = document.createElement('button');
      again.type = 'button';
      again.className = 'retry';
      again.textContent = 'Segarkan';
      again.addEventListener('click', function () { refreshAll(); });
      empty.appendChild(document.createElement('br'));
      empty.appendChild(again);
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
      .then(function (r) { if (r.status === 409) resync(); })
      .catch(function () { setOnline(false); reconnect(); })
      .then(function () { setTimeout(function () { locked = false; el.classList.remove('pressed'); }, 350); });
  }

  function connect() {
    if (es) { es.close(); es = null; }
    es = new EventSource('/events' + q);
    es.onopen = function () { lastSeen = Date.now(); setOnline(true); hintEl.textContent = 'Layar booth'; };
    es.onmessage = function (event) {
      lastSeen = Date.now();
      setOnline(true);
      hintEl.textContent = 'Layar booth';
      try { render(JSON.parse(event.data)); } catch (e) { /* ignore a bad frame */ }
    };
    es.addEventListener('ping', function () { lastSeen = Date.now(); setOnline(true); });
    // The browser retries by itself, but iOS can leave it closed for good: make sure it comes back.
    es.onerror = function () {
      setOnline(false);
      hintEl.textContent = 'Terputus, menyambung ulang…';
      setTimeout(function () { if (!es || es.readyState === 2) reconnect(); }, 2000);
    };
  }

  function reconnect() { connect(); resync(); }

  function refreshAll() {
    refreshEl.classList.add('spin');
    reconnect();
    setTimeout(function () { refreshEl.classList.remove('spin'); }, 800);
  }
  refreshEl.addEventListener('click', refreshAll);

  // Coming back to the page (screen unlocked, app switched back, Wi-Fi returned): reconnect now.
  document.addEventListener('visibilitychange', function () { if (!document.hidden) reconnect(); });
  window.addEventListener('pageshow', function () { reconnect(); });
  window.addEventListener('online', function () { reconnect(); });

  // Watchdog: the booth pings every 8s; silence means a dead connection even if the browser says open.
  setInterval(function () {
    if (Date.now() - lastSeen > 25000) { setOnline(false); hintEl.textContent = 'Menyambung ulang…'; reconnect(); }
  }, 5000);

  // No buttons on screen: ask the booth to report again until some show up.
  setInterval(function () { if (!document.hidden && !lastActions.length) resync(); }, 3000);

  connect();
})();
</script>
</body>
</html>`;
