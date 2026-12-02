/* Isleby by White Dragon. Rewritten from victorqribeiro/isocity (MIT, © 2019 Victor Ribeiro).
   Tiles: Kenney "Isometric Landscape" (CC0). 2 Dec 2026. */
(function () {
  'use strict';
  var N = 8, TW = 128, TH = 64, COLS = 12, ROWS = 6, SW = 130, SH = 230;
  var OX = 520, OY = 140;
  var $ = function (s) { return document.querySelector(s); };
  var bg = $('#bg'), fg = $('#fg'), cb = bg.getContext('2d'), cf = fg.getContext('2d');
  var tilesEl = $('#tiles'), toast = $('#toast'), undoBtn = $('#undo');
  var sheet = new Image();
  var map = [], tool = 0, painting = false, undoStack = [], lastCell = -1, strokeSaved = false;
  for (var i = 0; i < N * N; i++) map.push(0);

  // State <-> URL hash: one byte per square, written as URL-safe base64 (own implementation).
  var B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  function encode(bytes) {
    var out = '';
    for (var i = 0; i < bytes.length; i += 3) {
      var a = bytes[i], b = bytes[i + 1], c = bytes[i + 2];
      var n = (a << 16) | ((b || 0) << 8) | (c || 0);
      out += B64[(n >> 18) & 63] + B64[(n >> 12) & 63];
      out += (b === undefined) ? '' : B64[(n >> 6) & 63];
      out += (c === undefined) ? '' : B64[n & 63];
    }
    return out;
  }
  function decode(str) {
    var out = [], buf = 0, bits = 0;
    for (var i = 0; i < str.length; i++) {
      var v = B64.indexOf(str[i]);
      if (v < 0) return null;
      buf = (buf << 6) | v; bits += 6;
      if (bits >= 8) { bits -= 8; out.push((buf >> bits) & 255); }
    }
    return out;
  }
  function saveHash() {
    var h = encode(map);
    if (location.hash.slice(1) !== h) window.history.replaceState(null, '', '#' + h);
    try { localStorage.setItem('isleby-town', h); } catch (e) {}
  }
  function loadState(h) {
    var bytes = h ? decode(h) : null;
    if (!bytes || bytes.length !== N * N) return false;
    for (var i = 0; i < N * N; i++) map[i] = bytes[i] < COLS * ROWS ? bytes[i] : 0;
    return true;
  }

  function tileAt(ctx, row, col, t) {
    var sx = (t % COLS) * SW, sy = Math.floor(t / COLS) * SH;
    var x = OX + (col - row) * TW / 2, y = OY + (row + col) * TH / 2;
    ctx.drawImage(sheet, sx, sy, SW, SH, x - SW / 2, y - 130, SW, SH);
  }
  function draw() {
    cb.clearRect(0, 0, bg.width, bg.height);
    for (var r = 0; r < N; r++) for (var c = 0; c < N; c++) tileAt(cb, r, c, map[r * N + c]);
  }
  function highlight(cell) {
    cf.clearRect(0, 0, fg.width, fg.height);
    if (cell < 0) return;
    var r = Math.floor(cell / N), c = cell % N;
    var x = OX + (c - r) * TW / 2, y = OY + (r + c) * TH / 2;
    cf.beginPath(); cf.moveTo(x, y); cf.lineTo(x + TW / 2, y + TH / 2); cf.lineTo(x, y + TH); cf.lineTo(x - TW / 2, y + TH / 2); cf.closePath();
    cf.fillStyle = 'rgba(3,105,161,0.22)'; cf.fill(); cf.lineWidth = 2; cf.strokeStyle = 'rgba(3,105,161,0.85)'; cf.stroke();
  }
  function cellFrom(e) {
    var rect = fg.getBoundingClientRect();
    var px = (e.clientX - rect.left) * fg.width / rect.width, py = (e.clientY - rect.top) * fg.height / rect.height;
    var u = (px - OX) / (TW / 2), v = (py - OY) / (TH / 2);
    var col = Math.floor((u + v) / 2), row = Math.floor((v - u) / 2);
    return (row >= 0 && row < N && col >= 0 && col < N) ? row * N + col : -1;
  }
  function place(cell, t) {
    if (cell < 0 || map[cell] === t) return;
    if (!strokeSaved) { undoStack.push(map.slice()); if (undoStack.length > 50) undoStack.shift(); strokeSaved = true; undoBtn.disabled = false; }
    map[cell] = t; draw();
  }
  fg.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  fg.addEventListener('pointerdown', function (e) {
    painting = true; strokeSaved = false; fg.setPointerCapture(e.pointerId);
    var cell = cellFrom(e); lastCell = cell; place(cell, e.button === 2 ? 0 : tool); highlight(cell);
  });
  fg.addEventListener('pointermove', function (e) {
    var cell = cellFrom(e);
    if (painting && cell !== lastCell) { place(cell, e.buttons === 2 ? 0 : tool); lastCell = cell; }
    if (e.pointerType === 'mouse') highlight(cell);
  });
  function end() { if (painting) { painting = false; saveHash(); } }
  fg.addEventListener('pointerup', end); fg.addEventListener('pointercancel', end);
  fg.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse') highlight(-1); });

  function say(msg) { toast.textContent = msg; toast.classList.add('on'); clearTimeout(say.t); say.t = setTimeout(function () { toast.classList.remove('on'); }, 1800); }
  function select(t) {
    tool = t;
    var prev = tilesEl.querySelector('[aria-selected="true"]'); if (prev) prev.setAttribute('aria-selected', 'false');
    var el = tilesEl.children[t]; if (el) el.setAttribute('aria-selected', 'true');
  }
  function buildPalette() {
    var scale = 0.36;
    for (var t = 0; t < COLS * ROWS; t++) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'tile'; b.setAttribute('role', 'option'); b.setAttribute('aria-selected', 'false');
      b.setAttribute('aria-label', 'Tile ' + (t + 1));
      var s = document.createElement('span');
      s.style.backgroundSize = (COLS * SW * scale) + 'px ' + (ROWS * SH * scale) + 'px';
      s.style.backgroundPosition = (-(t % COLS) * SW * scale) + 'px ' + (-Math.floor(t / COLS) * SH * scale) + 'px';
      b.appendChild(s);
      (function (tt) { b.addEventListener('click', function () { select(tt); }); })(t);
      tilesEl.appendChild(b);
    }
  }
  $('#erase').addEventListener('click', function () { select(0); say('Erase: tap squares to clear them'); });
  $('#clear').addEventListener('click', function () {
    undoStack.push(map.slice()); undoBtn.disabled = false;
    for (var i = 0; i < map.length; i++) map[i] = 0; draw(); saveHash(); say('New town started. Undo to bring it back.');
  });
  undoBtn.addEventListener('click', function () {
    if (!undoStack.length) return; map = undoStack.pop(); undoBtn.disabled = !undoStack.length; draw(); saveHash();
  });
  $('#share').addEventListener('click', function () {
    saveHash();
    var url = location.href;
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(function () { say('Link copied. Anyone with it sees your town.'); }, function () { say('Copy the address bar to share your town.'); });
    else say('Copy the address bar to share your town.');
    if (window.loopTrack) window.loopTrack('share', {});
  });
  $('#png').addEventListener('click', function () {
    var out = document.createElement('canvas'); out.width = bg.width; out.height = bg.height;
    var o = out.getContext('2d'); o.fillStyle = '#F5F5F7'; o.fillRect(0, 0, out.width, out.height); o.drawImage(bg, 0, 0);
    o.fillStyle = '#5B6474'; o.font = '600 18px -apple-system, system-ui, sans-serif'; o.fillText('Made with Isleby', 24, out.height - 24);
    out.toBlob(function (blob) {
      var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'isleby-town.png';
      document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
      say('Image saved');
    });
    if (window.loopTrack) window.loopTrack('save_png', {});
  });
  window.addEventListener('hashchange', function () { if (loadState(location.hash.slice(1))) draw(); });

  sheet.onload = function () {
    var h = location.hash.slice(1), stored = null;
    try { stored = localStorage.getItem('isleby-town'); } catch (e) {}
    if (!loadState(h) && stored) loadState(stored);
    buildPalette(); select(13); draw();
  };
  sheet.src = 'tiles.webp';
})();
