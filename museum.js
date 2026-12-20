// 3D 展廳。改寫自先前的展廳原型：展品由呼叫端傳入，而不是寫死。
// createMuseum(EXHIBITS, { onBack }) -> { resume, pause, destroy, go }
function createMuseum(EXHIBITS, hooks) {
  'use strict';
  hooks = hooks || {};
  var root = document.getElementById('museum');
  root.innerHTML =
    '<div id="m-stage"><canvas id="m-gl" aria-label="3D 展廳，可拖曳環顧，點擊畫作靠近"></canvas></div>' +
    '<div id="m-fallback"><p>這個瀏覽器無法顯示 3D 場景，下面列出同樣的展品。</p><ul id="m-fallback-list"></ul></div>' +
    '<div class="hud"><div class="mbrand"><h1>DARK MUSEUM</h1><span class="sample">你的展廳</span><button type="button" class="back" id="m-back">← 回到結果</button></div>' +
    '<div class="where" id="m-where" aria-live="polite"></div><nav id="m-nav" aria-label="展廳"></nav></div>' +
    '<div class="mhint" id="m-hint">↑ ↓ ← → 或 WASD 移動　·　拖曳或 Q E 轉向　·　點地面前進　·　點畫作靠近　·　F 坐下 / 站起　·　1–5 切換展廳　·　V 切換視角</div>' +
    '<button type="button" class="sitbtn" id="m-sit" hidden></button>' +
    '<div id="m-welcome" class="welcome" role="dialog" aria-label="展廳介紹" hidden></div>' +
    '<aside id="m-panel" hidden aria-label="展品說明"></aside>';

  var ROOMS = {
    lobby: { intro: '這是你的展廳。三間展室對應三個維度，真實之室把結果放在一起看。走進門就能看展，點畫作會打開說明；用方向鍵或 WASD 移動，點地面也能走過去。', label: '大廳', sub: '入口', d: [0, 0], hex: 0xe9e6df, css: '#ebe8e1', short: '大廳' },
    A: { intro: '這間展廳對應「自戀」，共 3 件展品：一座依你的作答長出來的雕塑、你最清晰的一面，以及意外的一面。點展品，看它說了你什麼。', label: '鏡像之室', sub: '自戀', d: [0, -1], hex: 0xd0a96a, css: '#d0a96a', short: 'A 鏡像' },
    B: { intro: '這間展廳對應「馬基維利主義」，共 3 件展品：一座依你的作答長出來的雕塑、你最清晰的一面，以及意外的一面。點展品，看它說了你什麼。', label: '操盤者之室', sub: '馬基維利主義', d: [1, 0], hex: 0x58b3a8, css: '#58b3a8', short: 'B 操盤者' },
    C: { intro: '這間展廳對應「精神病態相關傾向」，共 3 件展品：一座依你的作答長出來的雕塑、你最清晰的一面，以及意外的一面。點展品，看它說了你什麼。', label: '無聲之室', sub: '精神病態相關傾向', d: [0, 1], hex: 0x8fa9de, css: '#8fa9de', short: 'C 無聲' },
    D: { intro: '這間展廳把三種力量放在一起：你的整體形狀、心裡互相拉扯或一致的聲音，以及此刻的你。', label: '真實之室', sub: '綜合與矛盾', d: [-1, 0], hex: 0xd9738f, css: '#d9738f', short: 'D 真實' }
  };
  var ORDER = ['lobby', 'A', 'B', 'C', 'D'];
  var TAGNAME = { score: '量表分數', obs: '回答觀察', ai: 'AI 推測' };

  var $ = function (id) { return document.getElementById('m-' + id); };
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var dead = false, running = true, looping = false, built = false;
  function roomCenter(k) { var d = ROOMS[k].d; return { x: d[0] * 12, z: d[1] * 12 }; }
  function cellOf(x, z) {
    if (Math.abs(x) < 6 && Math.abs(z) < 6) return 'lobby';
    if (Math.abs(x) > Math.abs(z)) return x > 0 ? 'B' : 'D';
    return z > 0 ? 'C' : 'A';
  }
  function angDiff(a, b) { return ((a - b + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI; }
  function ease(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function walkEase(p) { var a = 0.1, b = 0.16, v = 1 / (1 - a / 2 - b / 2); if (p < a) return v * p * p / (2 * a); if (p > 1 - b) { var q = 1 - p; return 1 - v * q * q / (2 * b); } return v * (p - a / 2); }
  function smooth(a, b, x) { var t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }
  function seeded(seed) { var s = (seed * 9973 + 7) >>> 0 || 1; return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

  $('back').addEventListener('click', function () { if (hooks.onBack) hooks.onBack(); });

  var nav = $('nav');
  ORDER.forEach(function (k) {
    var b = document.createElement('button');
    b.type = 'button'; b.textContent = ROOMS[k].short;
    b.style.setProperty('--c', ROOMS[k].css); b.dataset.room = k;
    b.addEventListener('click', function () { goRoom(k); });
    nav.appendChild(b);
  });

  var panel = $('panel');
  function openPanel(ex) {
    hideWelcome();
    var r = ROOMS[ex.room];
    root.style.setProperty('--accent', r.css);
    panel.innerHTML = '';
    var top = document.createElement('div'); top.className = 'ptop';
    var no = document.createElement('span'); no.className = 'no'; no.textContent = '展品編號 ' + ex.id;
    var cl = document.createElement('button'); cl.type = 'button'; cl.className = 'close'; cl.textContent = '關閉';
    cl.addEventListener('click', closePanel);
    top.appendChild(no); top.appendChild(cl); panel.appendChild(top);
    var h = document.createElement('h2'); h.textContent = ex.title; panel.appendChild(h);
    var rm = document.createElement('p'); rm.className = 'room'; rm.textContent = '展廳 ' + ex.room + '｜' + r.label + '（' + r.sub + '）'; panel.appendChild(rm);
    var q = document.createElement('blockquote'); q.textContent = ex.quote; panel.appendChild(q);
    var h3 = document.createElement('h3'); h3.textContent = '展品說明'; panel.appendChild(h3);
    if (ex.desc) {
      ex.desc.forEach(function (t) { var p = document.createElement('p'); p.className = 'desc'; p.textContent = t; panel.appendChild(p); });
    } else {
      var ul = document.createElement('ul');
      ex.ev.forEach(function (e) {
        var li = document.createElement('li');
        var t = document.createElement('span'); t.className = 'tag ' + e[0]; t.textContent = TAGNAME[e[0]];
        var s = document.createElement('span'); s.textContent = e[1];
        li.appendChild(t); li.appendChild(s); ul.appendChild(li);
      });
      panel.appendChild(ul);
    }
    var ask = document.createElement('div'); ask.className = 'ask';
    var sm = document.createElement('small'); sm.textContent = '反思問題';
    ask.appendChild(sm); ask.appendChild(document.createTextNode(ex.ask)); panel.appendChild(ask);
    panel.hidden = false; panel.scrollTop = 0;
    resize();
    cl.focus({ preventScroll: true });
  }
  function closePanel() { panel.hidden = true; resize(); }

  var fl = $('fallback-list');
  EXHIBITS.forEach(function (ex) {
    var li = document.createElement('li'), b = document.createElement('button');
    b.type = 'button'; b.textContent = ex.id + '　' + ex.title + '　（' + ROOMS[ex.room].label + '）';
    b.addEventListener('click', function () { openPanel(ex); });
    li.appendChild(b); fl.appendChild(li);
  });

  /* ---------- WebGL ---------- */
  var canvas = $('gl'), renderer = null;
  try {
    if (!window.THREE) throw new Error('no three');
    renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true });
  } catch (e) {
    renderer = null;
    root.classList.add('nogl');
    $('hint').hidden = true;
    return { resume: function () {}, pause: function () {}, destroy: function () { root.innerHTML = ''; }, go: function (id) { EXHIBITS.forEach(function (x) { if (x.id === id) openPanel(x); }); }, webgl: false };
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputEncoding = THREE.sRGBEncoding;

  var scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0c0e13);
  scene.fog = new THREE.Fog(0x0c0e13, 12, 34);
  var camera = new THREE.PerspectiveCamera(68, 1, 0.1, 80);
  camera.rotation.order = 'YXZ';
  var EYE = 1.65, H = 4.6, HALF = 6, DOORW = 3.2;

  function canvasTex(w, h, draw) {
    var c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    var t = new THREE.CanvasTexture(c);
    t.encoding = THREE.sRGBEncoding; t.anisotropy = 4;
    return t;
  }
  function hex(n) { return '#' + ('000000' + n.toString(16)).slice(-6); }

  function drawArt(ctx, w, h, kind, seed, accent) {
    var r = seeded(seed), g;
    g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#171a22'); g.addColorStop(1, '#090b10');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    ctx.lineWidth = 2;
    var i;
    if (kind === 'mirror') {
      var cx = w * (0.45 + r() * 0.1), cy = h * 0.46;
      for (i = 0; i < 16; i++) {
        ctx.strokeStyle = accent; ctx.globalAlpha = 0.55 - i * 0.03;
        ctx.beginPath(); ctx.ellipse(cx, cy, 36 + i * 15, 56 + i * 21, 0, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.globalAlpha = 1; ctx.fillStyle = '#05060a';
      ctx.beginPath(); ctx.arc(cx, cy - 52, 40, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(cx, cy + 110, 96, 124, 0, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 0.28; ctx.fillStyle = accent;
      ctx.beginPath(); ctx.arc(cx + 34 + r() * 24, cy - 40, 40, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(cx + 34 + r() * 24, cy + 122, 96, 124, 0, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
    } else if (kind === 'chess') {
      var cols = 6, rows = 8, cw = w / cols, ch = (h - 120) / rows;
      for (var y = 0; y < rows; y++) for (var x = 0; x < cols; x++) {
        ctx.fillStyle = (x + y) % 2 ? '#10131a' : '#1c212c';
        ctx.fillRect(x * cw, 60 + y * ch, cw, ch);
      }
      var pts = [];
      for (i = 0; i < 7; i++) pts.push([cw * (0.5 + Math.floor(r() * cols)), 60 + ch * (0.5 + Math.floor(r() * rows))]);
      ctx.strokeStyle = accent; ctx.globalAlpha = 0.5; ctx.lineWidth = 1.5;
      ctx.beginPath(); pts.forEach(function (p, j) { j ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]); }); ctx.stroke();
      ctx.globalAlpha = 1;
      pts.forEach(function (p, j) {
        ctx.fillStyle = j === 0 ? accent : '#07080c'; ctx.strokeStyle = accent;
        ctx.beginPath(); ctx.arc(p[0], p[1], j === 0 ? 24 : 15, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      });
    } else if (kind === 'void') {
      for (i = 0; i < 9; i++) {
        var bx = r() * w, by = r() * h, s = 70 + r() * 170, a = r() * 6.28;
        ctx.fillStyle = accent; ctx.globalAlpha = 0.05 + r() * 0.1;
        ctx.beginPath(); ctx.moveTo(bx, by);
        ctx.lineTo(bx + Math.cos(a) * s, by + Math.sin(a) * s);
        ctx.lineTo(bx + Math.cos(a + 1.9) * s * 0.6, by + Math.sin(a + 1.9) * s * 0.6);
        ctx.closePath(); ctx.fill();
      }
      ctx.globalAlpha = 1;
      var px = w * (0.3 + r() * 0.4), py = h * (0.3 + r() * 0.35);
      g = ctx.createRadialGradient(px, py, 0, px, py, 150);
      g.addColorStop(0, accent); g.addColorStop(0.08, accent); g.addColorStop(0.09, 'rgba(0,0,0,0)');
      ctx.globalAlpha = 0.9; ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      ctx.globalAlpha = 0.18; ctx.fillStyle = accent; ctx.beginPath(); ctx.arc(px, py, 120, 0, 6.3); ctx.fill();
      ctx.globalAlpha = 1;
    } else {
      var half = w / 2;
      g = ctx.createLinearGradient(0, 0, half, h); g.addColorStop(0, '#3b2a22'); g.addColorStop(1, '#14100e');
      ctx.fillStyle = g; ctx.fillRect(0, 0, half, h);
      g = ctx.createLinearGradient(half, 0, w, h); g.addColorStop(0, '#13202e'); g.addColorStop(1, '#090c12');
      ctx.fillStyle = g; ctx.fillRect(half, 0, half, h);
      var off = 40 + r() * 50;
      ctx.fillStyle = '#d9a46a'; ctx.beginPath(); ctx.arc(half * 0.5, h * 0.4, 60, 0, 6.3); ctx.fill();
      ctx.fillRect(half * 0.5 - 58, h * 0.4 + 70, 116, 190);
      ctx.fillStyle = '#7fa6d9'; ctx.globalAlpha = 0.85;
      ctx.beginPath(); ctx.arc(half * 1.5, h * 0.4 + off, 60, 0, 6.3); ctx.fill();
      ctx.fillRect(half * 1.5 - 58, h * 0.4 + off + 70, 116, 190 - off * 0.5);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = accent; ctx.lineWidth = 4; ctx.setLineDash([14, 10]);
      ctx.beginPath(); ctx.moveTo(half, 0); ctx.lineTo(half, h); ctx.stroke(); ctx.setLineDash([]);
    }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(255,255,255,.07)'; ctx.lineWidth = 2; ctx.strokeRect(1, 1, w - 2, h - 2);
  }

  /* ---------- 依作答生成的畫作：每題一種母題，作答決定大小、密度與方向；「最清晰」是單一焦點，「意外」是被打破的規律 ---------- */
  function drawArt2(ctx, w, h, A, accent) {
    var r = seeded(A.seed), i, g, k;
    var DC = { M: '#d9a441', N: '#e07aa8', P: '#4fb8c4' };
    function bg(role) {
      if (role === 'odd') { g = ctx.createRadialGradient(w * 0.7, h * 0.25, 20, w * 0.5, h * 0.5, h * 0.9); g.addColorStop(0, '#22252f'); g.addColorStop(1, '#07080c'); }
      else if (role === 'clear') { g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#1b1e27'); g.addColorStop(1, '#08090d'); }
      else { g = ctx.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#1c1a22'); g.addColorStop(1, '#0a090d'); }
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    }
    // 一個母題畫在 (x0,y0,ww,hh) 的範圍內；t＝0–1 的作答強度；odd＝要被打破的那一個元素（-1 表示沒有）
    function motif(m, x0, y0, ww, hh, t, col, odd, rr) {
      var cx = x0 + ww / 2, cy = y0 + hh / 2, n, j, el = [];
      ctx.save(); ctx.beginPath(); ctx.rect(x0, y0, ww, hh); ctx.clip();
      var put = function (j, fn) { var o = j === odd; ctx.globalAlpha = o ? 1 : ctx.globalAlpha; ctx.strokeStyle = ctx.fillStyle = o ? '#f4f1ea' : col; fn(o); };
      if (m === 0) {               // 同心環
        n = 3 + Math.round(t * 9);
        for (j = 0; j < n; j++) { ctx.globalAlpha = 0.25 + 0.6 * (1 - j / n); ctx.lineWidth = 1 + t * 3; put(j, function (o) { ctx.beginPath(); ctx.ellipse(cx + (o ? 30 : 0), cy + (o ? -20 : 0), 14 + j * (8 + 14 * t), (14 + j * (8 + 14 * t)) * (1.05 + 0.3 * rr()), 0, 0, 6.3); ctx.stroke(); }); }
      } else if (m === 1) {        // 格子
        var cols = 4 + Math.round(t * 4), cw = ww / (cols + 1);
        for (j = 0; j < cols * Math.round(cols * hh / ww); j++) { var gx = j % cols, gy = Math.floor(j / cols), s = cw * (0.25 + 0.55 * t * (0.6 + 0.4 * rr()));
          ctx.globalAlpha = 0.25 + 0.6 * rr(); put(j, function (o) { ctx.save(); ctx.translate(x0 + cw * (gx + 1), y0 + cw * (gy + 1)); if (o) ctx.rotate(0.6); ctx.fillRect(-s / 2, -s / 2, s, s); ctx.restore(); }); }
      } else if (m === 2) {        // 放射
        n = 10 + Math.round(t * 40); var R = Math.min(ww, hh) * (0.18 + 0.3 * t);
        for (j = 0; j < n; j++) { var a = j / n * 6.283 + rr() * 0.1, L = R * (0.5 + rr()); ctx.globalAlpha = 0.35 + 0.5 * rr(); ctx.lineWidth = 1 + 2 * t;
          put(j, function (o) { var aa = o ? a + 0.5 : a; ctx.beginPath(); ctx.moveTo(cx + Math.cos(aa) * 16, cy + Math.sin(aa) * 16); ctx.lineTo(cx + Math.cos(aa) * L * (o ? 1.6 : 1), cy + Math.sin(aa) * L * (o ? 1.6 : 1)); ctx.stroke(); }); }
        ctx.globalAlpha = 0.9; ctx.fillStyle = col; ctx.beginPath(); ctx.arc(cx, cy, 6 + 10 * t, 0, 6.3); ctx.fill();
      } else if (m === 3) {        // 波
        n = 5 + Math.round(t * 7); var amp = 6 + 34 * t, fr = 0.015 + 0.02 * rr();
        for (j = 0; j < n; j++) { var yy = y0 + hh * (j + 1) / (n + 1), ph = rr() * 6; ctx.globalAlpha = 0.3 + 0.5 * rr(); ctx.lineWidth = 1.5 + 2 * t;
          put(j, function (o) { ctx.beginPath(); for (var x = x0; x <= x0 + ww; x += 6) { var yv = yy + Math.sin(x * fr * (o ? 2.3 : 1) + ph) * amp * (o ? 1.8 : 1); x === x0 ? ctx.moveTo(x, yv) : ctx.lineTo(x, yv); } ctx.stroke(); }); }
      } else if (m === 4) {        // 山層
        n = 3 + Math.round(t * 4);
        for (j = 0; j < n; j++) { var base = y0 + hh * (0.35 + 0.6 * j / n), top = hh * (0.12 + 0.35 * t) * (1 - j / n * 0.5); ctx.globalAlpha = 0.25 + 0.65 * (j + 1) / n;
          put(j, function (o) { ctx.beginPath(); ctx.moveTo(x0, y0 + hh); ctx.lineTo(x0, base); var pk = x0 + ww * (0.2 + 0.6 * rr()); ctx.lineTo(pk, base - top * (o ? 1.7 : 1)); ctx.lineTo(x0 + ww, base - top * 0.3); ctx.lineTo(x0 + ww, y0 + hh); ctx.closePath(); if (o) { ctx.fillStyle = col; ctx.globalAlpha = 0.35; ctx.fill(); ctx.globalAlpha = 1; ctx.strokeStyle = '#f4f1ea'; ctx.lineWidth = 3; ctx.stroke(); } else ctx.fill(); }); }
      } else if (m === 5) {        // 星群
        n = 6 + Math.round(t * 22); for (j = 0; j < n; j++) el.push([x0 + ww * (0.1 + 0.8 * rr()), y0 + hh * (0.1 + 0.8 * rr())]);
        ctx.lineWidth = 1; ctx.globalAlpha = 0.35; ctx.strokeStyle = col; ctx.beginPath();
        for (j = 1; j < n; j++) { var q = el[Math.floor(rr() * j)]; ctx.moveTo(q[0], q[1]); ctx.lineTo(el[j][0], el[j][1]); } ctx.stroke();
        for (j = 0; j < n; j++) { ctx.globalAlpha = 0.6 + 0.4 * rr(); put(j, function (o) { ctx.beginPath(); ctx.arc(el[j][0], el[j][1], (2 + 6 * t * rr()) * (o ? 2.5 : 1), 0, 6.3); ctx.fill(); }); }
      } else if (m === 6) {        // 螺旋
        n = 20 + Math.round(t * 60); var turns = 2 + 3 * t;
        for (j = 0; j < n; j++) { var u = j / n, aa = u * turns * 6.283, rad = 8 + u * Math.min(ww, hh) * 0.42; ctx.globalAlpha = 0.3 + 0.7 * u;
          put(j, function (o) { ctx.beginPath(); ctx.arc(cx + Math.cos(aa) * rad * (o ? 1.25 : 1), cy + Math.sin(aa) * rad * (o ? 1.25 : 1), (1.5 + 5 * u * (0.4 + t)) * (o ? 2.2 : 1), 0, 6.3); ctx.fill(); }); }
      } else {                     // 碎片
        n = 5 + Math.round(t * 16);
        for (j = 0; j < n; j++) { var bx = x0 + ww * rr(), by = y0 + hh * rr(), s2 = 20 + (40 + 110 * t) * rr(), a2 = rr() * 6.28; ctx.globalAlpha = 0.12 + 0.35 * rr();
          put(j, function (o) { ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + Math.cos(a2) * s2, by + Math.sin(a2) * s2); ctx.lineTo(bx + Math.cos(a2 + 1.9) * s2 * 0.6, by + Math.sin(a2 + 1.9) * s2 * 0.6); ctx.closePath(); o ? ctx.stroke() : ctx.fill(); }); }
      }
      ctx.restore(); ctx.globalAlpha = 1;
    }
    var T = function (v) { return 0.3 + 0.7 * Math.max(0, Math.min(1, (v - 1) / 4)); };   // 低分也保留一定密度，畫面不會空掉
    if (A.role === 'clear') {             // 最清晰的一面：母題鋪在下層，正中一個銳利的焦點
      bg('clear');
      motif(A.motif, 30, 40, w - 60, h - 80, T(A.v), accent, -1, r);
      var fx = w * 0.5, fy = h * (A.v >= 3 ? 0.38 : 0.62), R0 = 26 + 40 * T(A.v);
      ctx.globalAlpha = 0.18; ctx.fillStyle = accent; ctx.beginPath(); ctx.arc(fx, fy, R0 * 2.6, 0, 6.3); ctx.fill();
      ctx.globalAlpha = 1; ctx.fillStyle = '#f4f1ea'; ctx.beginPath(); ctx.arc(fx, fy, R0 * 0.55, 0, 6.3); ctx.fill();
      ctx.strokeStyle = '#f4f1ea'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(fx, fy, R0, 0, 6.3); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(fx, fy + (A.v >= 3 ? R0 : -R0)); ctx.lineTo(fx, A.v >= 3 ? h - 40 : 40); ctx.stroke();
    } else if (A.role === 'odd') {        // 意外的一面：規律之中，有一個不一樣的元素
      bg('odd');
      motif(A.motif, 24, 24, w - 48, h - 48, T(A.v), accent, 1 + Math.floor(r() * 4), r);
      ctx.strokeStyle = 'rgba(244,241,234,.55)'; ctx.lineWidth = 1.5; ctx.setLineDash([3, 7]);
      var ex0 = A.v > A.exp ? 0.25 : 0.75; ctx.beginPath(); ctx.moveTo(w * ex0, 0); ctx.lineTo(w * (1 - ex0), h); ctx.stroke(); ctx.setLineDash([]);
    } else if (A.role === 'pair') {       // 兩種聲音：左右兩個母題，中間一道縫
      bg('pair');
      motif(A.a.motif, 0, 0, w / 2 - 6, h, T(A.a.v), DC[A.d] || accent, -1, r);
      motif(A.b.motif, w / 2 + 6, 0, w / 2 - 6, h, T(A.b.v), '#9fb4d9', -1, r);
      ctx.strokeStyle = accent; ctx.lineWidth = 3; ctx.setLineDash([14, 10]); ctx.beginPath(); ctx.moveTo(w / 2, 0); ctx.lineTo(w / 2, h); ctx.stroke(); ctx.setLineDash([]);
    } else if (A.role === 'one') {        // 一致的聲音：同一個母題，左右對稱
      bg('pair');
      ctx.save(); motif(A.motif, 0, 0, w / 2, h, T(A.v), accent, -1, seeded(A.seed)); ctx.restore();
      ctx.save(); ctx.translate(w, 0); ctx.scale(-1, 1); motif(A.motif, 0, 0, w / 2, h, T(A.v), accent, -1, seeded(A.seed)); ctx.restore();
    } else if (A.role === 'now') {        // 此刻的你：三個光球，大小＝三項的百分位，互相重疊
      bg('pair');
      ctx.globalCompositeOperation = 'lighter';
      [['M', 0.5, 0.33], ['N', 0.33, 0.6], ['P', 0.67, 0.6]].forEach(function (q) {
        var p = A.pct[q[0]] / 100, R1 = 50 + 130 * p, x = w * q[1], y = h * q[2];
        g = ctx.createRadialGradient(x, y, 0, x, y, R1); g.addColorStop(0, DC[q[0]]); g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.globalAlpha = 0.5 + 0.5 * p; ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
        for (k = 0; k < 4; k++) { ctx.globalAlpha = 0.25; ctx.strokeStyle = DC[q[0]]; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x, y, R1 * (0.4 + k * 0.2), 0, 6.3); ctx.stroke(); }
      });
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(255,255,255,.07)'; ctx.lineWidth = 2; ctx.strokeRect(1, 1, w - 2, h - 2);
  }

  function textTex(w, h, lines, opts) {
    return canvasTex(w, h, function (ctx) {
      ctx.clearRect(0, 0, w, h);
      if (opts.bg) { ctx.fillStyle = opts.bg; ctx.fillRect(0, 0, w, h); }
      ctx.textBaseline = 'middle'; ctx.textAlign = opts.align || 'center';
      lines.forEach(function (l) {
        ctx.font = l.font; ctx.fillStyle = l.color;
        if ('letterSpacing' in ctx) ctx.letterSpacing = l.spacing || '0px';
        ctx.fillText(l.text, (opts.align === 'left' ? 28 : w / 2), l.y);
      });
    });
  }

  function build() {
    var STD = THREE.MeshStandardMaterial;
    var wallMat = new STD({ color: 0x2a2d36, roughness: 0.95 });
    var trimMat = new STD({ color: 0x1d1f27, roughness: 0.8 });
    var floorTex = canvasTex(128, 128, function (ctx, w, h) {
      ctx.fillStyle = '#15171d'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(255,255,255,.06)'; ctx.lineWidth = 2; ctx.strokeRect(0, 0, w, h);
    });
    floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping; floorTex.repeat.set(22, 22);
    var floor = new THREE.Mesh(new THREE.PlaneGeometry(44, 44), new STD({ map: floorTex, roughness: 0.7, metalness: 0.1 }));
    floor.rotation.x = -Math.PI / 2; scene.add(floor);
    var ceil = new THREE.Mesh(new THREE.PlaneGeometry(44, 44), new STD({ color: 0x101217, roughness: 1 }));
    ceil.rotation.x = Math.PI / 2; ceil.position.y = H; scene.add(ceil);

    function box(x, y, z, w, h, d, mat) {
      var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z); scene.add(m); return m;
    }
    var T = 0.3, L = 12 + T;
    var seg = (HALF - DOORW / 2);
    [[0, -1], [1, 0], [0, 1], [-1, 0]].forEach(function (d) {
      var ns = d[0] === 0, off = HALF;
      [-1, 1].forEach(function (s) {
        var along = s * (DOORW / 2 + seg / 2);
        if (ns) box(along, H / 2, d[1] * off, seg + (s ? 0.15 : 0), H, T, wallMat);
        else box(d[0] * off, H / 2, along, T, H, seg + 0.15, wallMat);
      });
      if (ns) box(0, 3.4 + (H - 3.4) / 2, d[1] * off, DOORW, H - 3.4, T, trimMat);
      else box(d[0] * off, 3.4 + (H - 3.4) / 2, 0, T, H - 3.4, DOORW, trimMat);
    });
    ['A', 'B', 'C', 'D'].forEach(function (k) {
      var d = ROOMS[k].d, c = roomCenter(k);
      if (d[0] === 0) {
        box(c.x, H / 2, c.z + d[1] * HALF, L, H, T, wallMat);
        box(c.x - HALF, H / 2, c.z, T, H, L, wallMat);
        box(c.x + HALF, H / 2, c.z, T, H, L, wallMat);
      } else {
        box(c.x + d[0] * HALF, H / 2, c.z, T, H, L, wallMat);
        box(c.x, H / 2, c.z - HALF, L, H, T, wallMat);
        box(c.x, H / 2, c.z + HALF, L, H, T, wallMat);
      }
    });

    scene.add(new THREE.HemisphereLight(0x8a93a8, 0x12141a, 0.4));
    ORDER.forEach(function (k) {
      var c = roomCenter(k);
      var p = new THREE.PointLight(ROOMS[k].hex, k === 'lobby' ? 0.9 : 1.25, 17, 1.4);
      p.position.set(c.x, 3.7, c.z); scene.add(p);
    });

    ['A', 'B', 'C', 'D'].forEach(function (k) {
      var d = ROOMS[k].d, r = ROOMS[k];
      var tex = textTex(768, 200, [
        { text: k + '　' + r.label, font: '700 62px "Noto Serif TC", serif', color: r.css, y: 80, spacing: '4px' },
        { text: r.sub, font: '400 34px "Noto Sans TC", sans-serif', color: '#a5a39b', y: 146 }
      ], {});
      var sign = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 0.78), new THREE.MeshBasicMaterial({ map: tex, transparent: true }));
      sign.position.set(d[0] * (HALF - 0.2), 4.0, d[1] * (HALF - 0.2));
      sign.rotation.y = Math.atan2(-d[0], -d[1]);
      scene.add(sign);
      var strip = new THREE.Mesh(new THREE.PlaneGeometry(DOORW, 0.22), new THREE.MeshBasicMaterial({ color: r.hex }));
      strip.rotation.x = -Math.PI / 2; strip.position.set(d[0] * HALF, 0.012, d[1] * HALF);
      if (d[0] !== 0) strip.rotation.z = Math.PI / 2;
      scene.add(strip);
    });

    var plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.8, 0.9, 32), new STD({ color: 0x1d1f27, roughness: 0.6 }));
    plinth.position.set(0, 0.45, 0); scene.add(plinth);
    var ring = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.025, 8, 48), new THREE.MeshBasicMaterial({ color: 0xebe8e1 }));
    ring.rotation.x = Math.PI / 2; ring.position.set(0, 0.92, 0); scene.add(ring);
    var title = textTex(512, 160, [
      { text: 'DARK MUSEUM', font: '700 44px "Noto Serif TC", serif', color: '#ebe8e1', y: 56, spacing: '8px' },
      { text: '歡迎來到你的另一面', font: '400 30px "Noto Sans TC", sans-serif', color: '#a5a39b', y: 112 }
    ], {});
    var tp = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.6), new THREE.MeshBasicMaterial({ map: title, transparent: true }));
    tp.position.set(0, 1.5, 0); scene.add(tp);
    scene.userData.title = tp;
    ['A', 'B', 'C', 'D'].forEach(function (k) {
      var c = roomCenter(k), d = ROOMS[k].d;
      var bm = box(c.x, 0.3, c.z, d[0] === 0 ? 2.6 : 0.8, 0.46, d[0] === 0 ? 0.8 : 2.6, new STD({ color: 0x241f1b, roughness: 0.8 }));
      bm.userData.bench = k; benchList.push(bm);
    });

    /* ---------- 裝飾：大廳與四間展廳各有主題。只是外觀，不影響計分，也不遮住展品 ---------- */
    var anim = scene.userData.anim = [];
    var BASIC = THREE.MeshBasicMaterial;
    var DIMC = { M: 0xd9a441, N: 0xe07aa8, P: 0x4fb8c4 };
    function glow(col, op) { return new BASIC({ color: col, transparent: op != null, opacity: op == null ? 1 : op }); }
    function loc(k, u, v) { var c = roomCenter(k), d = ROOMS[k].d; return { x: c.x + d[0] * v - d[1] * u, z: c.z + d[1] * v + d[0] * u }; }
    function wallAt(k, side, s, off) {
      var d = ROOMS[k].d, a = HALF - T / 2 - off;
      var p = side === 'far' ? loc(k, s, a) : side === 'R' ? loc(k, a, s) : loc(k, -a, s);
      var yaw = side === 'far' ? Math.atan2(-d[0], -d[1]) : side === 'R' ? Math.atan2(d[1], -d[0]) : Math.atan2(-d[1], d[0]);
      return { x: p.x, z: p.z, yaw: yaw };
    }
    var WALLSPOTS = [['far', -3.9], ['far', 3.9], ['L', -3.9], ['L', 3.9], ['R', -3.9], ['R', 3.9]];
    function floorDecal(geo, mat, x, z) { var m = new THREE.Mesh(geo, mat); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.016, z); scene.add(m); return m; }
    function ringDecal(x, z, r0, r1, mat) { return floorDecal(new THREE.RingGeometry(r0, r1, 72), mat, x, z); }
    function stripOn(k, side, s, col) {
      var w = wallAt(k, side, s, 0.03), m = new THREE.Mesh(new THREE.BoxGeometry(0.07, 3.4, 0.04), glow(col));
      m.position.set(w.x, 2.4, w.z); m.rotation.y = w.yaw; scene.add(m);
    }

    /* 大廳：地面羅盤（四條光帶指向四間展廳）、四根角柱、緩慢旋轉的光環、門兩側的旗幟 */
    ['A', 'B', 'C', 'D'].forEach(function (k) {
      var d = ROOMS[k].d, col = ROOMS[k].hex;
      var sp = floorDecal(new THREE.PlaneGeometry(4.1, 0.14), glow(col, 0.8), d[0] * 3.1, d[1] * 3.1);
      if (d[0] === 0) sp.rotation.z = Math.PI / 2;
      [-1, 1].forEach(function (s) {
        var u = s * 3.9, off = 0.04, g = new THREE.Group();
        g.position.set(d[0] * (5.85 - off) - d[1] * u, 2.4, d[1] * (5.85 - off) + d[0] * u);
        g.rotation.y = Math.atan2(-d[0], -d[1]);
        g.add(new THREE.Mesh(new THREE.PlaneGeometry(0.62, 2.5), new STD({ color: 0x1a1c24, roughness: 0.9, side: THREE.DoubleSide })));
        var st = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.12), glow(col)); st.position.set(0, 1.05, 0.01); g.add(st);
        var dm = new THREE.Mesh(new THREE.CircleGeometry(0.17, 4), glow(col)); dm.position.set(0, 0.25, 0.01); g.add(dm);
        var dm2 = new THREE.Mesh(new THREE.CircleGeometry(0.08, 4), glow(col)); dm2.position.set(0, -0.35, 0.01); g.add(dm2);
        scene.add(g);
      });
    });
    ringDecal(0, 0, 2.2, 2.26, glow(0xebe8e1, 0.35)); ringDecal(0, 0, 3.5, 3.56, glow(0xebe8e1, 0.25)); ringDecal(0, 0, 4.8, 4.84, glow(0xebe8e1, 0.18));
    [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(function (s, i) {
      var x = s[0] * 4.9, z = s[1] * 4.9, col = ROOMS['ABCD'.charAt(i)].hex;
      var cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.32, H, 18), new STD({ color: 0x20232c, roughness: 0.7 }));
      cyl.position.set(x, H / 2, z); scene.add(cyl);
      [3.7, 0.5].forEach(function (y) { var b = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.03, 8, 28), glow(col)); b.rotation.x = Math.PI / 2; b.position.set(x, y, z); scene.add(b); });
      solids.push({ x: x, z: z, r: 0.55 });
    });
    var halo = new THREE.Group(); halo.position.set(0, H - 0.5, 0);
    var hr = new THREE.Mesh(new THREE.TorusGeometry(3.4, 0.04, 8, 96), glow(0xebe8e1)); hr.rotation.x = Math.PI / 2; halo.add(hr);
    ['A', 'B', 'C', 'D'].forEach(function (k) {
      var d = ROOMS[k].d;
      var s = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 10), glow(ROOMS[k].hex)); s.position.set(d[0] * 3.4, 0, d[1] * 3.4); halo.add(s);
      var w = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.5, 4), glow(0x77777c)); w.position.set(d[0] * 3.4, 0.25, d[1] * 3.4); halo.add(w);
    });
    scene.add(halo); anim.push(function (dt) { halo.rotation.y += dt * 0.08; });

    /* A 鏡像之室：金框長鏡、地面同心圈、懸掛的光球、四角的金球 */
    var mirrorTex = canvasTex(128, 320, function (ctx, w, h) {
      var g = ctx.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, '#e9eef7'); g.addColorStop(0.35, '#8f98ab'); g.addColorStop(0.55, '#5d6679'); g.addColorStop(1, '#cfd6e4');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(255,255,255,.22)'; ctx.beginPath(); ctx.moveTo(w * 0.15, 0); ctx.lineTo(w * 0.45, 0); ctx.lineTo(w * 0.1, h); ctx.lineTo(-w * 0.2, h); ctx.fill();
    });
    var goldFrame = new STD({ color: 0xb08a43, roughness: 0.35, metalness: 0.7, emissive: 0xd0a96a, emissiveIntensity: 0.18 });
    var mirrorMat = new BASIC({ map: mirrorTex });
    WALLSPOTS.forEach(function (m) {
      var w = wallAt('A', m[0], m[1], 0.05), g = new THREE.Group();
      g.position.set(w.x, 2.35, w.z); g.rotation.y = w.yaw;
      g.add(new THREE.Mesh(new THREE.BoxGeometry(1.25, 3.0, 0.08), goldFrame));
      var p = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 2.75), mirrorMat); p.position.z = 0.05; g.add(p);
      scene.add(g);
    });
    (function () {
      var c = roomCenter('A');
      ringDecal(c.x, c.z, 1.6, 1.64, glow(0xd0a96a, 0.4)); ringDecal(c.x, c.z, 2.3, 2.36, glow(0xd0a96a, 0.5)); ringDecal(c.x, c.z, 3.0, 3.04, glow(0xd0a96a, 0.3));
      var orbs = [];
      for (var i = 0; i < 7; i++) {
        var a = i / 7 * Math.PI * 2, rr = 1.2 + (i % 2) * 0.5, by = 3.0 + (i % 3) * 0.35;
        var sph = new THREE.Mesh(new THREE.SphereGeometry(0.12 + (i % 3) * 0.04, 16, 12), glow(0xe8c47a));
        sph.position.set(c.x + Math.cos(a) * rr, by, c.z + Math.sin(a) * rr); scene.add(sph);
        var wire = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, H - by, 4), glow(0x8a7a52));
        wire.position.set(sph.position.x, by + (H - by) / 2, sph.position.z); scene.add(wire);
        orbs.push({ m: sph, by: by, ph: i });
      }
      anim.push(function (dt, t) { orbs.forEach(function (o) { o.m.position.y = o.by + Math.sin(t * 0.8 + o.ph) * 0.08; }); });
      [[-4.7, -4.7], [-4.7, 4.7], [4.7, -4.7], [4.7, 4.7]].forEach(function (uv) {
        var p = loc('A', uv[0], uv[1]);
        var col = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.0, 0.5), new STD({ color: 0x22201d, roughness: 0.6 })); col.position.set(p.x, 0.5, p.z); scene.add(col);
        var o = new THREE.Mesh(new THREE.SphereGeometry(0.3, 24, 18), new STD({ color: 0xd9b46a, metalness: 0.9, roughness: 0.25, emissive: 0xd0a96a, emissiveIntensity: 0.35 })); o.position.set(p.x, 1.32, p.z); scene.add(o);
        solids.push({ x: p.x, z: p.z, r: 0.5 });
      });
    })();

    /* B 操盤者之室：棋盤地面、被線牽著的小棋子、牆上的青綠光條 */
    (function () {
      var c = roomCenter('B');
      var chessTex = canvasTex(256, 256, function (ctx, w, h) {
        for (var i = 0; i < 6; i++) for (var j = 0; j < 6; j++) { ctx.fillStyle = (i + j) % 2 ? '#18332f' : '#0c1817'; ctx.fillRect(i * w / 6, j * h / 6, w / 6 + 1, h / 6 + 1); }
        ctx.strokeStyle = 'rgba(88,179,168,.55)'; ctx.lineWidth = 6; ctx.strokeRect(3, 3, w - 6, h - 6);
      });
      var bd = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 4.2), new STD({ map: chessTex, roughness: 0.6 }));
      bd.rotation.x = -Math.PI / 2; bd.position.set(c.x, 0.014, c.z); scene.add(bd);
      WALLSPOTS.forEach(function (m) { stripOn('B', m[0], m[1], 0x58b3a8); });
      var prof = [[0.001, 0], [0.18, 0], [0.18, 0.05], [0.1, 0.1], [0.07, 0.34], [0.13, 0.39], [0.13, 0.42], [0.07, 0.45], [0.001, 0.45]].map(function (p) { return new THREE.Vector2(p[0] * 1.8, p[1] * 1.8); });
      var pawnGeo = new THREE.LatheGeometry(prof, 24), pawnMat = new STD({ color: 0x1f3d3a, roughness: 0.4, metalness: 0.3, emissive: 0x58b3a8, emissiveIntensity: 0.25 });
      var tm = glow(0x58b3a8, 0.8), puppets = [];
      [[-4.5, -4.3], [-4.5, 4.3], [4.5, -4.3], [4.5, 4.3]].forEach(function (uv, i) {
        var p = loc('B', uv[0], uv[1]), g = new THREE.Group(); g.position.set(p.x, H, p.z);
        var st = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 1.1, 4), tm); st.position.y = -0.55; g.add(st);
        var bar = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.04, 0.04), new STD({ color: 0x2a3a39, roughness: 0.5 })); bar.position.y = -1.1; g.add(bar);
        var bar2 = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.4), new STD({ color: 0x2a3a39, roughness: 0.5 })); bar2.position.y = -1.1; g.add(bar2);
        var pw = new THREE.Mesh(pawnGeo, pawnMat); pw.position.y = -3.7; g.add(pw);
        var hd = new THREE.Mesh(new THREE.SphereGeometry(0.17, 18, 14), pawnMat); hd.position.y = -2.74; g.add(hd);
        var pos = new Float32Array([-0.3, -1.1, 0, -0.1, -2.9, 0, 0.3, -1.1, 0, 0.1, -2.9, 0, 0, -1.1, 0.2, 0, -2.6, 0, 0, -1.1, -0.2, 0, -2.6, 0]);
        var lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        g.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x58b3a8, transparent: true, opacity: 0.8 })));
        scene.add(g); puppets.push({ g: g, ph: i * 1.7 });
        solids.push({ x: p.x, z: p.z, r: 0.45 });
      });
      anim.push(function (dt, t) { puppets.forEach(function (q) { q.g.rotation.z = Math.sin(t * 0.9 + q.ph) * 0.05; q.g.rotation.x = Math.cos(t * 0.7 + q.ph) * 0.03; }); });
    })();

    /* C 無聲之室：吸音尖劈牆面、向外擴散的漣漪、緩緩飄落的微塵 */
    (function () {
      var c = roomCenter('C');
      var cone = new THREE.ConeGeometry(0.184, 0.2, 4); cone.rotateY(Math.PI / 4); cone.rotateX(Math.PI / 2); cone.translate(0, 0, 0.1);
      var foamMat = new STD({ color: 0x262d3d, roughness: 1, emissive: 0x1a2438, emissiveIntensity: 0.45 });
      var backMat = new STD({ color: 0x0f131b, roughness: 1 });
      var COLS = 6, ROWS = 9, SP = 0.26;
      WALLSPOTS.forEach(function (m) {
        var w = wallAt('C', m[0], m[1], 0.02), g = new THREE.Group();
        g.position.set(w.x, 2.35, w.z); g.rotation.y = w.yaw;
        var bk = new THREE.Mesh(new THREE.PlaneGeometry(COLS * SP + 0.08, ROWS * SP + 0.08), backMat); bk.position.z = 0.005; g.add(bk);
        var im = new THREE.InstancedMesh(cone, foamMat, COLS * ROWS), mt = new THREE.Matrix4();
        for (var i = 0; i < COLS; i++) for (var j = 0; j < ROWS; j++) { mt.setPosition((i - (COLS - 1) / 2) * SP, (j - (ROWS - 1) / 2) * SP, 0.01); im.setMatrixAt(i * ROWS + j, mt); }
        g.add(im); scene.add(g);
      });
      var rings = [];
      [1.7, 2.5, 3.3, 4.1, 4.9].forEach(function (r, i) {
        var mat = glow(0x8fa9de, 0.5 - i * 0.08); ringDecal(c.x, c.z, r, r + 0.035, mat); rings.push({ mat: mat, base: 0.5 - i * 0.08, i: i });
      });
      anim.push(function (dt, t) { rings.forEach(function (r) { r.mat.opacity = r.base * (0.55 + 0.45 * Math.sin(t * 0.9 - r.i * 0.9)); }); });
      var N = 110, pp = new Float32Array(N * 3), rnd = seeded(77), sp = [];
      for (var i = 0; i < N; i++) { pp[i * 3] = c.x + (rnd() - 0.5) * 10.4; pp[i * 3 + 1] = rnd() * H; pp[i * 3 + 2] = c.z + (rnd() - 0.5) * 10.4; sp.push(0.5 + rnd()); }
      var pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pp, 3));
      scene.add(new THREE.Points(pg, new THREE.PointsMaterial({ color: 0xbcd0ff, size: 0.06, transparent: true, opacity: 0.6, depthWrite: false })));
      anim.push(function (dt) { for (var i = 0; i < N; i++) { pp[i * 3 + 1] -= dt * 0.1 * sp[i]; if (pp[i * 3 + 1] < 0) pp[i * 3 + 1] += H; } pg.attributes.position.needsUpdate = true; });
    })();

    /* D 真實之室：地面三角（三個維度的頂點）、懸浮碎片、牆上三色光條 */
    (function () {
      var c = roomCenter('D'), R = 2.5, keys = ['M', 'N', 'P'], V = [];
      keys.forEach(function (kk, i) { var a = Math.PI / 2 + i * Math.PI * 2 / 3; V.push({ x: c.x + Math.cos(a) * R, z: c.z + Math.sin(a) * R }); });
      keys.forEach(function (kk, i) {
        var p = V[i], q = V[(i + 1) % 3], dx = q.x - p.x, dz = q.z - p.z, len = Math.hypot(dx, dz);
        var e = new THREE.Mesh(new THREE.BoxGeometry(len, 0.02, 0.07), glow(DIMC[kk], 0.85));
        e.position.set((p.x + q.x) / 2, 0.02, (p.z + q.z) / 2); e.rotation.y = -Math.atan2(dz, dx); scene.add(e);
        floorDecal(new THREE.CircleGeometry(0.26, 32), glow(DIMC[kk], 0.9), p.x, p.z);
        stripOn('D', WALLSPOTS[i * 2][0], WALLSPOTS[i * 2][1], DIMC[kk]); stripOn('D', WALLSPOTS[i * 2 + 1][0], WALLSPOTS[i * 2 + 1][1], DIMC[kk]);
      });
      ringDecal(c.x, c.z, 0.3, 0.34, glow(0xebe8e1, 0.5));
      var shards = [];
      for (var i = 0; i < 9; i++) {
        var a = i * 0.7, rr = 1.3 + (i % 4) * 0.55, kk = keys[i % 3];
        var sm = new THREE.Mesh(new THREE.CircleGeometry(0.26 + 0.09 * (i % 3), 3), new BASIC({ color: DIMC[kk], transparent: true, opacity: 0.78, side: THREE.DoubleSide }));
        sm.position.set(c.x + Math.cos(a) * rr, 2.5 + 0.5 * Math.sin(i * 1.3), c.z + Math.sin(a) * rr);
        sm.rotation.x = 0.5 + i * 0.37; scene.add(sm); shards.push({ m: sm, by: sm.position.y, ph: i, sp: 0.25 + 0.04 * i });
      }
      anim.push(function (dt, t) { shards.forEach(function (s) { s.m.rotation.y += dt * s.sp; s.m.position.y = s.by + Math.sin(t * 0.6 + s.ph) * 0.1; }); });
    })();

    var hits = [];

    /* ---------- 3D 展品：形狀完全由作答結果決定，沒有隨機成分 ---------- */
    var DIMHUE = { M: 0xd9a441, N: 0xe07aa8, P: 0x4fb8c4 };
    function unitMats(col) {
      return {
        on: new STD({ color: col, emissive: col, emissiveIntensity: 0.9, roughness: 0.4 }),
        range: new STD({ color: col, emissive: col, emissiveIntensity: 0.35, roughness: 0.4, transparent: true, opacity: 0.45 }),
        off: new STD({ color: 0x2a2d36, emissive: 0x15171c, roughness: 0.8 })
      };
    }
    // 20 個單位：前 floor(lo/5) 個實心亮，到 ceil(hi/5) 個半亮，其餘暗灰；答題少於 3 題全暗
    function unitStates(dt) {
      var out = [], ok = dt.n >= 3, lo5 = Math.floor(dt.lo / 5), hi5 = Math.ceil(dt.hi / 5);
      for (var i = 0; i < 20; i++) out.push(!ok ? 'off' : i < lo5 ? 'on' : i < hi5 ? 'range' : 'off');
      return out;
    }
    function cylBetween(p, q, rad, mat) {
      var v = new THREE.Vector3().subVectors(q, p), len = v.length();
      var m = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, len, 6), mat);
      m.position.copy(p).add(q).multiplyScalar(0.5);
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize());
      return m;
    }
    function bead(rad) { return new THREE.Mesh(new THREE.SphereGeometry(rad, 14, 10), new THREE.MeshBasicMaterial({ color: 0xffffff })); }
    function labelSprite(text, col) {
      var s = new THREE.Sprite(new THREE.SpriteMaterial({ map: textTex(256, 96, [{ text: text, font: '500 44px "Noto Sans TC", sans-serif', color: col, y: 58 }], {}), transparent: true, depthTest: false }));
      s.scale.set(0.9, 0.34, 1); s.renderOrder = 4; return s;
    }
    /* ---------- 神經網路生成的專屬造型：外形由 6 維潛在座標 z 決定，珠子／絲線／漣漪來自 27 題的實際作答與模型推測 ---------- */
    function bloomGeo(z, o) {
      var SEG = 96, ROW = 44, pos = [], col = [], idx = [], i, j, k, MM = [2, 3, 4, 5, 3, 6];
      var tw = 1.4 * Math.tanh(z[5] / 1.5), A = [], PH = [];
      for (k = 0; k < 6; k++) { A.push(0.2 * Math.tanh(z[k] / 1.4) * (o.amp || 1)); PH.push(z[k] * 1.3 + k * 1.1); }
      for (j = 0; j <= ROW; j++) {
        var y = j / ROW, rb = o.rb(y) * (1 + 0.3 * Math.tanh(z[3] / 1.5) * Math.cos(Math.PI * 2 * y) + 0.22 * Math.tanh(z[4] / 1.5) * Math.sin(Math.PI * 3 * y));
        for (i = 0; i <= SEG; i++) {
          var th = i / SEG * Math.PI * 2, s = 0;
          for (k = 0; k < 6; k++) s += A[k] * Math.sin(Math.PI * Math.min(1, y * 0.9 + 0.05 + k * 0.03)) * Math.cos(MM[k] * th + PH[k] + tw * y);
          var r = rb * (1 + s);
          pos.push(Math.cos(th) * r, y * o.h, Math.sin(th) * r);
          if (o.grad) { var c = o.grad(y); col.push(c[0], c[1], c[2]); }
        }
      }
      for (j = 0; j < ROW; j++) for (i = 0; i < SEG; i++) { var a0 = j * (SEG + 1) + i, b0 = a0 + 1, c0 = a0 + SEG + 1, d0 = c0 + 1; idx.push(a0, c0, b0, b0, c0, d0); }
      var g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      if (o.grad) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.setIndex(idx); g.computeVertexNormals();
      return g;
    }
    function nnBeads(spin, grp, acc, place) {      // 實心＝你的答案；半透明幽靈＝模型對沒答題的推測
      var solid = new STD({ color: acc, emissive: acc, emissiveIntensity: 0.8, roughness: 0.35 });
      var ghost = new STD({ color: acc, emissive: acc, emissiveIntensity: 0.55, roughness: 0.5, transparent: true, opacity: 0.32, depthWrite: false });
      grp.ids.forEach(function (id, j) {
        var ans = grp.act[j] > 0, v = ans ? grp.act[j] : grp.ev[j];
        var m = new THREE.Mesh(new THREE.SphereGeometry(0.035 + 0.02 * v, 14, 10), ans ? solid : ghost);
        place(m, j, v, ans); spin.add(m);
      });
    }
    function fillNN(spin, dt, acc) {
      var z = dt.z, mesh, j, hue = '#' + ('000000' + acc.toString(16)).slice(-6);
      var two = function (v) { return Math.tanh(v / 1.5); };
      if (dt.kind === 'nn_mirror') {          // 鏡像之室：z 決定外形的鏡面體，作答與推測是繞著它的螺旋珠子
        var gm = bloomGeo(z, { h: 1.55, amp: 1.9, rb: function (y) { return 0.42 * Math.pow(Math.sin(Math.PI * y), 0.7) * (1 + 0.15 * Math.sin(y * 5)); } });
        mesh = new THREE.Mesh(gm, new STD({ color: 0xcfd8e6, metalness: 0.7, roughness: 0.2, emissive: 0x2a3644, side: THREE.DoubleSide }));
        mesh.position.y = 0.05; spin.add(mesh);
        nnBeads(spin, dt.g, acc, function (m, j, v) { var a = j * 2.399 + z[0], y = 0.2 + j * 0.15, r = 0.95 + 0.1 * (v - 3); m.position.set(Math.cos(a) * r, y, Math.sin(a) * r); });
      } else if (dt.kind === 'nn_strings') {   // 操盤者之室：絲線牽著的形體；線＝題，粗細＝作答，牽的高度＝分數
        var gs = bloomGeo(z, { h: 1.05, amp: 1.8, rb: function (y) { return 0.3 * Math.pow(Math.sin(Math.PI * y), 0.6) * (1 + 0.35 * Math.cos(y * 3)); } });
        mesh = new THREE.Mesh(gs, new STD({ color: 0xe6e0d2, roughness: 0.4, emissive: 0x2c2a24, side: THREE.DoubleSide }));
        mesh.position.y = 0.04; spin.add(mesh);
        [0, Math.PI / 2].forEach(function (r) { var b = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.04, 0.05), new STD({ color: 0x3a3a40, roughness: 0.5 })); b.rotation.y = r; b.position.y = 2.4; spin.add(b); });
        var tr = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.02, 8, 48), new STD({ color: 0x3a3a40, roughness: 0.5 })); tr.rotation.x = Math.PI / 2; tr.position.y = 2.32; spin.add(tr);
        var onM = new STD({ color: acc, emissive: acc, emissiveIntensity: 0.9, roughness: 0.4 });
        var offM = new STD({ color: acc, emissive: acc, emissiveIntensity: 0.4, roughness: 0.5, transparent: true, opacity: 0.3, depthWrite: false });
        dt.g.ids.forEach(function (id, j) {
          var ans = dt.g.act[j] > 0, v = ans ? dt.g.act[j] : dt.g.ev[j], a = j / 9 * Math.PI * 2 + z[1] * 0.2;
          var top = new THREE.Vector3(Math.cos(a) * 0.7, 2.32, Math.sin(a) * 0.7);
          var ba = a + 0.4 * two(z[2]), rr = 0.3 * Math.pow(Math.sin(Math.PI * Math.min(1, (0.25 + 0.12 * v) / 1.05)), 0.6) * 1.1;
          var bot = new THREE.Vector3(Math.cos(ba) * (rr + 0.04), 0.04 + 0.25 + 0.12 * v, Math.sin(ba) * (rr + 0.04));
          spin.add(cylBetween(top, bot, ans ? 0.006 + 0.0045 * v : 0.008, ans ? onM : offM));
        });
      } else if (dt.kind === 'nn_ripple') {     // 無聲之室：玻璃罩下由 z 決定外形的鐘，向外擴散的橢圓漣漪（一圈一題）
        mesh = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.25, 0.05, 48), new STD({ color: 0x15171d, roughness: 0.7 }));
        mesh.position.y = 0.025; spin.add(mesh);
        var gb = bloomGeo(z, { h: 0.78, amp: 1.2, rb: function (y) { return 0.36 * Math.pow(Math.sin(Math.PI * Math.min(1, y * 1.05)), 0.45) * (1 - 0.55 * y); } });
        mesh = new THREE.Mesh(gb, new STD({ color: 0xa58b5a, metalness: 0.4, roughness: 0.4, emissive: 0x2a2314, side: THREE.DoubleSide }));
        mesh.position.y = 0.05; spin.add(mesh);
        mesh = new THREE.Mesh(new THREE.SphereGeometry(0.5, 28, 16, 0, Math.PI * 2, 0, Math.PI / 2), new STD({ color: 0xcfe0ff, transparent: true, opacity: 0.16, roughness: 0.1, side: THREE.DoubleSide, depthWrite: false }));
        mesh.scale.y = 1.5; mesh.position.y = 0.05; spin.add(mesh);
        var rOn = new STD({ color: acc, emissive: acc, emissiveIntensity: 0.9, roughness: 0.4 });
        var rOff = new STD({ color: acc, emissive: acc, emissiveIntensity: 0.4, roughness: 0.5, transparent: true, opacity: 0.3, depthWrite: false });
        dt.g.ids.forEach(function (id, j) {
          var ans = dt.g.act[j] > 0, v = ans ? dt.g.act[j] : dt.g.ev[j];
          var m = new THREE.Mesh(new THREE.TorusGeometry(0.58 + j * 0.072 + 0.025 * (v - 3), ans ? 0.006 + 0.0045 * v : 0.007, 6, 72), ans ? rOn : rOff);
          m.scale.set(1 + 0.12 * two(z[j % 6]), 1 - 0.12 * two(z[(j + 3) % 6]), 1);
          m.rotation.x = Math.PI / 2; m.rotation.z = z[(j + 1) % 6] * 0.5; m.position.y = 0.065; spin.add(m);
        });
      } else if (dt.kind === 'nn_bloom') {      // 真實之室：整體的潛在形狀，三圈珠子是 27 題（金＝M、粉＝N、青＝P）
        var HM = 0xd9a441, HN = 0xe07aa8, HP = 0x4fb8c4;
        var cl = function (h) { return [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255]; };
        var c0 = cl(HM), c1 = cl(HN), c2 = cl(HP);
        var gd = bloomGeo(z, { h: 1.7, amp: 1.8, rb: function (y) { return 0.4 * Math.pow(Math.sin(Math.PI * y), 0.65) * (1 + 0.3 * Math.sin(y * 7)); },
          grad: function (y) { var t = y < 0.5 ? y * 2 : (y - 0.5) * 2, A = y < 0.5 ? c0 : c1, B = y < 0.5 ? c1 : c2; return [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t]; } });
        mesh = new THREE.Mesh(gd, new STD({ vertexColors: true, roughness: 0.45, emissive: 0x222222, side: THREE.DoubleSide }));
        spin.add(mesh);
        dt.groups.forEach(function (gr, gi) {
          var hu = { M: HM, N: HN, P: HP }[gr.d], y0 = [0.42, 0.85, 1.28][gi];
          nnBeads(spin, gr, hu, function (m, j, v) { var a = j / 9 * Math.PI * 2 + gi * 0.7 + z[gi] * 0.3; m.position.set(Math.cos(a) * (0.95 + 0.1 * (v - 3)), y0 + 0.05 * Math.sin(j * 1.7), Math.sin(a) * (0.95 + 0.1 * (v - 3))); });
          var ringM = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.008, 6, 64), new THREE.MeshBasicMaterial({ color: hu, transparent: true, opacity: 0.35 }));
          ringM.rotation.x = Math.PI / 2; ringM.position.y = y0; spin.add(ringM);
        });
      }
    }
    /* ---------- 8 種結構不同的造型（晶簇、繩結、珊瑚、疊石、螺貝、星環、扭塔、陶瓶）：種類由答題型態選，細節由每題作答與 6 維座標 z 決定 ---------- */
    function fillForm(spin, dt, acc) {
      var z = dt.z, th = function (v) { return Math.tanh(v / 1.5); };
      var DC = { M: 0xd9a441, N: 0xe07aa8, P: 0x4fb8c4 }, multi = dt.groups.length > 1;
      var el = [];                                   // 每一題：v＝1–5（有答用實際作答，沒答用推測）、t＝0–1、ans、顏色、所屬組
      dt.groups.forEach(function (g, gi) { g.ids.forEach(function (id, j) { var ans = g.act[j] > 0, v = ans ? g.act[j] : g.ev[j]; el.push({ v: v, t: (v - 1) / 4, ans: ans, col: multi ? DC[g.d] : acc, g: gi, j: j }); }); });
      var n = el.length, mc = {};
      function mat(e) {
        var k = e.col + (e.ans ? 's' : 'g');
        if (!mc[k]) mc[k] = e.ans ? new STD({ color: e.col, emissive: e.col, emissiveIntensity: 0.55, roughness: 0.35, metalness: 0.1 })
                                  : new STD({ color: e.col, emissive: e.col, emissiveIntensity: 0.4, roughness: 0.5, transparent: true, opacity: 0.28, depthWrite: false });
        return mc[k];
      }
      var BODY = { A: 0xcfd8e6, B: 0xe6e0d2, C: 0xa58b5a, D: 0xd8cbd6 }[dt.room] || 0xdddddd;
      var body = new STD({ color: BODY, metalness: dt.room === 'A' ? 0.6 : 0.25, roughness: 0.35, emissive: 0x1c1c22 });
      var up = new THREE.Vector3(0, 1, 0), m, i, s = multi ? 0.8 : 1;
      function orient(o, dir) { o.quaternion.setFromUnitVectors(up, dir.clone().normalize()); }
      var f = dt.fam;
      if (f === 0) {                                  // 晶簇：岩座上放射出的晶柱
        m = new THREE.Mesh(new THREE.DodecahedronGeometry(0.38, 0), body); m.scale.set(1, 0.45, 1); m.position.y = 0.14; m.rotation.y = z[0]; spin.add(m);
        var spread = 0.55 + 0.35 * (th(z[1]) + 1) / 2;
        el.forEach(function (e, k) {
          var a = k * 2.399 + z[0], el2 = 0.15 + spread * Math.sqrt((k + 0.5) / n) * 1.2;
          var dir = new THREE.Vector3(Math.sin(el2) * Math.cos(a), Math.cos(el2), Math.sin(el2) * Math.sin(a));
          var L = (0.4 + 0.95 * e.t) * s, w = (0.06 + 0.04 * e.t) * s;
          var c = new THREE.Mesh(new THREE.OctahedronGeometry(1, 0), mat(e)); c.scale.set(w, L / 2, w);
          orient(c, dir); c.position.copy(dir.clone().multiplyScalar(0.12 + L / 2)).add(new THREE.Vector3(0, 0.22, 0)); spin.add(c);
        });
      } else if (f === 1) {                           // 繩結：環面結，珠子串在結上
        var PQ = [[2, 3], [2, 5], [3, 4], [3, 5], [2, 7], [3, 7]], pq = PQ[Math.min(5, Math.floor((th(z[2]) + 1) / 2 * 6))], R = 0.42 + 0.08 * th(z[3]);
        var gk = new THREE.Group(); gk.position.y = 1.05; gk.rotation.x = 0.35 * th(z[4]); gk.rotation.z = 0.35 * th(z[5]); spin.add(gk);
        gk.add(new THREE.Mesh(new THREE.TorusKnotGeometry(R, 0.045, 220, 10, pq[0], pq[1]), body));
        el.forEach(function (e, k) {
          var u = (k + 0.5) / n * Math.PI * 2 * pq[0], qu = pq[1] / pq[0] * u, cs = Math.cos(qu);
          var b = new THREE.Mesh(new THREE.SphereGeometry((0.035 + 0.05 * e.t) * s, 14, 10), mat(e));
          b.position.set(R * (2 + cs) * 0.5 * Math.cos(u), R * (2 + cs) * 0.5 * Math.sin(u), R * Math.sin(qu) * 0.5); gk.add(b);
        });
        spin.add(cylBetween(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 1.05 - R * 1.4, 0), 0.025, body));
      } else if (f === 2) {                           // 珊瑚：主幹分出三叢，每根末梢是一題
        var top = new THREE.Vector3(0, 0.55 + 0.15 * th(z[3]), 0), open = 0.35 + 0.3 * (th(z[1]) + 1) / 2;
        spin.add(cylBetween(new THREE.Vector3(0, 0, 0), top, 0.07, body));
        var K = multi ? 3 : 3, per = Math.ceil(n / K);
        for (var cI = 0; cI < K; cI++) {
          var a0 = cI / K * Math.PI * 2 + z[0], mid = top.clone().add(new THREE.Vector3(Math.cos(a0) * 0.28, 0.32, Math.sin(a0) * 0.28));
          spin.add(cylBetween(top, mid, 0.04, body));
          for (var q = 0; q < per; q++) {
            var e = el[cI * per + q]; if (!e) break;
            var aa = a0 + (q - (per - 1) / 2) * open * (multi ? 0.45 : 0.6), L2 = (0.35 + 0.75 * e.t) * s, tilt = 0.35 + 0.5 * (th(z[2]) + 1) / 2;
            var tip = mid.clone().add(new THREE.Vector3(Math.cos(aa) * Math.sin(tilt) * L2, Math.cos(tilt) * L2, Math.sin(aa) * Math.sin(tilt) * L2));
            spin.add(cylBetween(mid, tip, (0.012 + 0.016 * e.t) * s, mat(e)));
            var bb = new THREE.Mesh(new THREE.SphereGeometry((0.025 + 0.02 * e.t) * s, 10, 8), mat(e)); bb.position.copy(tip); spin.add(bb);
          }
        }
      } else if (f === 3) {                           // 疊石：一塊石頭一題，由下往上疊（27 題時三座並排）
        var cols = multi ? dt.groups.length : 1;
        for (var gI = 0; gI < cols; gI++) {
          var cx = cols > 1 ? Math.cos(gI / cols * Math.PI * 2 + z[0]) * 0.42 : 0, cz = cols > 1 ? Math.sin(gI / cols * Math.PI * 2 + z[0]) * 0.42 : 0, y = 0;
          el.filter(function (e) { return e.g === gI; }).forEach(function (e, k) {
            var r = (0.1 + 0.17 * e.t) * (cols > 1 ? 0.75 : 1), hh = r * (0.45 + 0.15 * Math.sin(k * 2.1 + z[1]));
            var st = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), mat(e)); st.scale.set(r, hh, r * 0.85);
            st.rotation.y = k * 1.3 + z[2]; st.position.set(cx + 0.07 * th(z[3]) * Math.sin(k * 1.7 + z[4]), y + hh, cz + 0.07 * th(z[5]) * Math.cos(k * 1.3)); y += hh * 1.9; spin.add(st);
          });
        }
      } else if (f === 4) {                           // 螺貝：上升收窄的螺旋，棘刺朝外
        var turns = 2.3 + 1.2 * (th(z[0]) + 1) / 2, pts = [], H = 1.6, pw = 1 + 0.4 * th(z[1]);
        var sp = function (t) { var a = t * turns * Math.PI * 2, R2 = 0.08 + 0.5 * Math.pow(1 - t, pw); return new THREE.Vector3(Math.cos(a) * R2, 0.1 + H * t, Math.sin(a) * R2); };
        for (i = 0; i <= 120; i++) pts.push(sp(i / 120));
        spin.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 240, 0.045, 8, false), body));
        el.forEach(function (e, k) {
          var t = 0.04 + 0.92 * (k + 0.5) / n, p = sp(t), out = new THREE.Vector3(p.x, 0.25 * (th(z[2]) + 1), p.z).normalize(), L3 = (0.12 + 0.38 * e.t) * s;
          var c = new THREE.Mesh(new THREE.ConeGeometry((0.03 + 0.02 * e.t) * s, L3, 8), mat(e)); orient(c, out); c.position.copy(p.clone().add(out.clone().multiplyScalar(L3 / 2))); spin.add(c);
        });
      } else if (f === 5) {                           // 星環：中心球與一題一圈的傾斜環
        m = new THREE.Mesh(new THREE.SphereGeometry(0.17, 24, 16), body); m.position.y = 1.1; spin.add(m);
        spin.add(cylBetween(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.93, 0), 0.02, body));
        el.forEach(function (e, k) {
          var tr = new THREE.Mesh(new THREE.TorusGeometry(0.26 + 0.62 * (k + 1) / n, (0.006 + 0.016 * e.t) * (multi ? 0.8 : 1), 6, 72), mat(e));
          tr.position.y = 1.1; tr.rotation.set(k * 0.7 * (0.4 + 0.6 * (th(z[0]) + 1) / 2) + z[1], k * 0.9 + z[2], th(z[3]) * k * 0.15); spin.add(tr);
        });
      } else if (f === 6) {                           // 扭塔：一層一題，逐層扭轉
        var tw = (0.12 + 0.25 * Math.abs(th(z[0]))) * (z[0] < 0 ? -1 : 1) * (multi ? 0.33 : 1), lean = 0.25 * th(z[1]), hh2 = 1.8 / n, depth = 0.35 + 0.35 * (th(z[2]) + 1) / 2;
        el.forEach(function (e, k) {
          var w = 0.22 + 0.5 * e.t, sl = new THREE.Mesh(new THREE.BoxGeometry(w, hh2 * 0.82, w * depth), mat(e));
          sl.position.set(lean * k / n, hh2 * (k + 0.5), 0.15 * th(z[3]) * Math.sin(k / n * Math.PI)); sl.rotation.y = k * tw; spin.add(sl);
        });
        spin.add(cylBetween(new THREE.Vector3(0, 0, 0), new THREE.Vector3(lean, 1.8, 0), 0.02, body));
      } else {                                        // 陶瓶：輪廓就是作答，稜角數由 z 決定
        var SEGS = [4, 5, 6, 8, 12, 48][Math.min(5, Math.floor((th(z[0]) + 1) / 2 * 6))], pr = [new THREE.Vector2(0.001, 0), new THREE.Vector2(0.2, 0)], H2 = 1.6;
        var rr = el.map(function (e) { return 0.1 + 0.33 * e.t; }), yy = el.map(function (e, k) { return 0.08 + H2 * (k + 0.5) / n; });
        for (i = 0; i < n - 1; i++) for (var u2 = 0; u2 < 4; u2++) { var w2 = (1 - Math.cos(Math.PI * u2 / 4)) / 2; pr.push(new THREE.Vector2(rr[i] + (rr[i + 1] - rr[i]) * w2, yy[i] + (yy[i + 1] - yy[i]) * u2 / 4)); }
        pr.push(new THREE.Vector2(rr[n - 1], yy[n - 1]), new THREE.Vector2(rr[n - 1] * (1 + 0.4 * th(z[1])) + 0.04, yy[n - 1] + 0.1));
        m = new THREE.Mesh(new THREE.LatheGeometry(pr, SEGS), new STD({ color: BODY, metalness: 0.2, roughness: 0.4, emissive: 0x1c1c22, side: THREE.DoubleSide, flatShading: SEGS < 12 })); m.rotation.y = z[2]; spin.add(m);
        el.forEach(function (e, k) { var ring = new THREE.Mesh(new THREE.TorusGeometry(rr[k] + 0.012, (0.012 + 0.006 * e.t) * (multi ? 0.7 : 1), 6, Math.max(SEGS, 24)), mat(e)); ring.rotation.x = Math.PI / 2; ring.position.y = yy[k]; spin.add(ring); });
      }
    }
    function fillSculpture(spin, ex, acc) {
      var dt = ex.data, i, a, mats, st, mesh;
      var col = '#' + ('000000' + acc.toString(16)).slice(-6);
      if (dt.kind === 'nn_form') { fillForm(spin, dt, acc); return; }
      if (dt.kind.indexOf('nn_') === 0) { fillNN(spin, dt, acc); return; }
      if (dt.kind === 'mirror') {            // 鏡像之室：圓鏡＋一圈 20 根光芒
        mats = unitMats(acc); st = unitStates(dt);
        mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.05, 48), new STD({ color: 0xc6d6e6, metalness: 0.5, roughness: 0.15, emissive: 0x2a3644 }));
        mesh.rotation.x = Math.PI / 2; mesh.position.y = 1.35; spin.add(mesh);
        mesh = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.03, 10, 48), new STD({ color: 0x8e8a80, metalness: 0.6, roughness: 0.3 }));
        mesh.position.y = 1.35; spin.add(mesh);
        mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 0.64, 10), new STD({ color: 0x3a3a40, roughness: 0.5 }));
        mesh.position.y = 0.32; spin.add(mesh);
        for (i = 0; i < 20; i++) {
          a = -Math.PI / 2 - (i + 0.5) / 20 * Math.PI * 2;
          mesh = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.28, 8), mats[st[i]]);
          mesh.position.set(Math.cos(a) * 0.92, 1.35 + Math.sin(a) * 0.92, 0);
          mesh.rotation.z = a - Math.PI / 2; spin.add(mesh);
        }
        if (dt.n >= 3) { a = -Math.PI / 2 - dt.pct / 100 * Math.PI * 2; mesh = bead(0.05); mesh.position.set(Math.cos(a) * 0.72, 1.35 + Math.sin(a) * 0.72, 0.04); spin.add(mesh); }
      } else if (dt.kind === 'strings') {    // 操盤者之室：棋子＋20 條絲線
        mats = unitMats(acc); st = unitStates(dt);
        var prof = [[0.001, 0], [0.3, 0], [0.3, 0.06], [0.18, 0.12], [0.12, 0.5], [0.2, 0.56], [0.2, 0.6], [0.12, 0.64], [0.001, 0.64]].map(function (p) { return new THREE.Vector2(p[0], p[1]); });
        mesh = new THREE.Mesh(new THREE.LatheGeometry(prof, 28), new STD({ color: 0xe6e0d2, roughness: 0.45, emissive: 0x2c2a24 }));
        mesh.position.y = 0.04; spin.add(mesh);
        mesh = new THREE.Mesh(new THREE.SphereGeometry(0.16, 20, 14), new STD({ color: 0xe6e0d2, roughness: 0.45, emissive: 0x2c2a24 }));
        mesh.position.y = 0.82; spin.add(mesh);
        [0, Math.PI / 2].forEach(function (r) { mesh = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.04, 0.05), new STD({ color: 0x3a3a40, roughness: 0.5 })); mesh.rotation.y = r; mesh.position.y = 2.4; spin.add(mesh); });
        mesh = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.02, 8, 48), new STD({ color: 0x3a3a40, roughness: 0.5 })); mesh.rotation.x = Math.PI / 2; mesh.position.y = 2.32; spin.add(mesh);
        mesh = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.018, 8, 36), new STD({ color: 0x3a3a40, roughness: 0.5 })); mesh.rotation.x = Math.PI / 2; mesh.position.y = 0.5; spin.add(mesh);
        for (i = 0; i < 20; i++) {
          a = i / 20 * Math.PI * 2;
          var top = new THREE.Vector3(Math.cos(a) * 0.7, 2.32, Math.sin(a) * 0.7), bot = new THREE.Vector3(Math.cos(a + 0.5) * 0.26, 0.5, Math.sin(a + 0.5) * 0.26);
          spin.add(cylBetween(top, bot, st[i] === 'off' ? 0.008 : 0.016, mats[st[i]]));
        }
        if (dt.n >= 3) { a = dt.pct / 100 * Math.PI * 2; mesh = bead(0.05); mesh.position.set(Math.cos(a) * 0.7, 2.32, Math.sin(a) * 0.7); spin.add(mesh); }
      } else if (dt.kind === 'ripple') {     // 無聲之室：玻璃罩下沒有鈴舌的鐘，向外擴散 20 圈漣漪
        mats = unitMats(acc); st = unitStates(dt);
        mesh = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.25, 0.05, 48), new STD({ color: 0x15171d, roughness: 0.7 }));
        mesh.position.y = 0.025; spin.add(mesh);
        var bp = [[0.001, 0], [0.38, 0], [0.36, 0.05], [0.3, 0.25], [0.22, 0.5], [0.12, 0.62], [0.1, 0.7], [0.001, 0.72]].map(function (p) { return new THREE.Vector2(p[0], p[1]); });
        mesh = new THREE.Mesh(new THREE.LatheGeometry(bp, 28), new STD({ color: 0xa58b5a, metalness: 0.4, roughness: 0.4, emissive: 0x2a2314, side: THREE.DoubleSide }));
        mesh.position.y = 0.05; spin.add(mesh);
        mesh = new THREE.Mesh(new THREE.SphereGeometry(0.5, 28, 16, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xcfe0ff, transparent: true, opacity: 0.16, roughness: 0.1, side: THREE.DoubleSide, depthWrite: false }));
        mesh.scale.y = 1.5; mesh.position.y = 0.05; spin.add(mesh);
        for (i = 0; i < 20; i++) {
          mesh = new THREE.Mesh(new THREE.TorusGeometry(0.58 + i * 0.033, st[i] === 'off' ? 0.008 : 0.013, 6, 72), mats[st[i]]);
          mesh.rotation.x = Math.PI / 2; mesh.position.y = 0.065; spin.add(mesh);
        }
        if (dt.n >= 3) { mesh = bead(0.05); mesh.position.set(0, 0.1, 0.58 + Math.min(19, dt.pct / 5) * 0.033); spin.add(mesh); }
      } else if (dt.kind === 'shape') {      // 真實之室：三根柱子，高度＝百分位，半透明段＝合理範圍
        var NAMES = { N: '自戀', M: '馬基維利', P: '精神病態' }, HMAX = 1.8;
        mesh = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.015, 6, 48), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 }));
        mesh.rotation.x = Math.PI / 2; mesh.position.y = HMAX * 0.5; spin.add(mesh);   // 第 50 百分位
        dt.dims.forEach(function (x, j) {
          var an = Math.PI / 2 + j * Math.PI * 2 / 3, px = Math.cos(an) * 0.4, pz = Math.sin(an) * 0.4, hue = DIMHUE[x.d], ok = x.n >= 3;
          var h = ok ? Math.max(0.03, x.pct / 100 * HMAX) : 0.05;
          mesh = new THREE.Mesh(new THREE.CylinderGeometry(ok ? 0.16 : 0.05, ok ? 0.16 : 0.05, h, 24), ok ? new STD({ color: hue, emissive: hue, emissiveIntensity: 0.7, roughness: 0.4 }) : new STD({ color: 0x2a2d36, emissive: 0x15171c, roughness: 0.8 }));
          mesh.position.set(px, h / 2, pz); spin.add(mesh);
          if (ok) {
            var rh = Math.max(0.03, (x.hi - x.lo) / 100 * HMAX);
            mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, rh, 24, 1, true), new STD({ color: hue, emissive: hue, emissiveIntensity: 0.3, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false }));
            mesh.position.set(px, x.lo / 100 * HMAX + rh / 2, pz); spin.add(mesh);
            mesh = bead(0.06); mesh.position.set(px, h, pz); spin.add(mesh);
          }
          var lb = labelSprite(NAMES[x.d], '#' + ('000000' + hue.toString(16)).slice(-6));
          lb.scale.set(0.7, 0.26, 1); lb.position.set(Math.cos(an) * 0.84, 0.16, Math.sin(an) * 0.84); spin.add(lb);
        });
      }
    }
    function make3D(ex, pos, n) {
      var R = ROOMS[ex.room], px = pos.x + n.x * 2.4, pz = pos.z + n.z * 2.4;
      var base = new THREE.Group(); base.position.set(px, 0, pz); base.rotation.y = Math.atan2(n.x, n.z); scene.add(base);
      var plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.85, 0.9, 32), new STD({ color: 0x1d1f27, roughness: 0.6, emissive: R.hex, emissiveIntensity: 0.06 }));
      plinth.position.y = 0.45; base.add(plinth);
      var rim = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.02, 8, 48), new THREE.MeshBasicMaterial({ color: R.hex }));
      rim.rotation.x = Math.PI / 2; rim.position.y = 0.9; base.add(rim);
      var pt = textTex(512, 112, [{ text: ex.id + '　' + ex.title, font: '500 34px "Noto Sans TC", sans-serif', color: '#ebe8e1', y: 56 }], { bg: '#0f1117' });
      var plaque = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.21), new THREE.MeshBasicMaterial({ map: pt }));
      plaque.position.set(0, 0.5, 0.82); base.add(plaque);
      var spin = new THREE.Group(); spin.position.y = 0.9; base.add(spin);
      fillSculpture(spin, ex, R.hex);
      var ms = [plinth, plaque];
      spin.traverse(function (o) { if (o.isMesh) ms.push(o); });
      ms.forEach(function (m) { m.userData.ex = ex; m.userData.spin = spin; hits.push(m); sculptHits.push(m); });
      solids.push({ x: px, z: pz, r: ex.data.kind === 'ripple' ? 1.3 : 0.95 });
      sculpts.push({ group: spin, pausedUntil: 0 });
      var lt = new THREE.PointLight(R.hex, 0.9, 6, 1.6); lt.position.set(px + n.x * 1.3, 3.0, pz + n.z * 1.3); scene.add(lt);
      ex._a = { x: px, z: pz, nx: n.x, nz: n.z };
    }

    EXHIBITS.forEach(function (ex) {
      var k = ex.room, d = ROOMS[k].d, c = roomCenter(k);
      var pos, n;
      if (ex.wall === 'far') { pos = { x: c.x + d[0] * HALF, z: c.z + d[1] * HALF }; n = { x: -d[0], z: -d[1] }; }
      else {
        var p = ex.wall === 'left' ? { x: -d[1], z: d[0] } : { x: d[1], z: -d[0] };
        pos = { x: c.x + p.x * HALF, z: c.z + p.z * HALF }; n = { x: -p.x, z: -p.z };
      }
      if (ex.data) { make3D(ex, pos, n); return; }
      var g = new THREE.Group();
      g.position.set(pos.x + n.x * (T / 2 + 0.02), 2.4, pos.z + n.z * (T / 2 + 0.02));
      g.rotation.y = Math.atan2(n.x, n.z);
      var frame = new THREE.Mesh(new THREE.BoxGeometry(2.5, 3.0, 0.1), new STD({ color: 0x1b1d24, emissive: ROOMS[k].hex, emissiveIntensity: 0.12, roughness: 0.5, metalness: 0.4 }));
      g.add(frame);
      var art = canvasTex(512, 640, function (ctx, w, h) { if (ex.art) drawArt2(ctx, w, h, ex.art, hex(ROOMS[k].hex)); else drawArt(ctx, w, h, ex.kind, ex.seed, hex(ROOMS[k].hex)); });
      var paint = new THREE.Mesh(new THREE.PlaneGeometry(2.28, 2.84), new THREE.MeshBasicMaterial({ map: art }));
      paint.position.z = 0.06; g.add(paint);
      var plaqueTex = textTex(512, 112, [
        { text: ex.id + '　' + ex.title, font: '500 34px "Noto Sans TC", sans-serif', color: '#ebe8e1', y: 56 }
      ], { bg: '#0f1117' });
      var plaque = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.42), new THREE.MeshBasicMaterial({ map: plaqueTex }));
      plaque.position.set(0, -1.82, 0.03); g.add(plaque);
      frame.userData.ex = ex; paint.userData.ex = ex; plaque.userData.ex = ex;
      hits.push(frame, paint, plaque);
      scene.add(g);
      ex._a = { x: pos.x, z: pos.z, nx: n.x, nz: n.z };
    });
    avatar = makeAvatar(); scene.add(avatar);
    return hits;
  }

  /* 代表使用者的小人：白色圓潤人偶（大圓頭、兩顆小眼睛、會擺動的手腳），三顆繞身的光球代表三個分數。腳下光環隨展廳換色，頭上有「你」 */
  function makeAvatar() {
    var STD = THREE.MeshStandardMaterial, g = new THREE.Group();
    var skin = new STD({ color: 0xf3f1ec, roughness: 0.42, metalness: 0.02, emissive: 0x3a3833 });
    // 膠囊（r128 沒有 CapsuleGeometry）：從關節往下長 L，兩端是半球
    function capsule(r, L, mat) {
      var pts = [], i, a;
      for (i = 0; i <= 8; i++) { a = -Math.PI / 2 + i / 8 * Math.PI / 2; pts.push(new THREE.Vector2(Math.max(0.0005, Math.cos(a) * r), -L + Math.sin(a) * r)); }
      for (i = 0; i <= 8; i++) { a = i / 8 * Math.PI / 2; pts.push(new THREE.Vector2(Math.max(0.0005, Math.cos(a) * r), Math.sin(a) * r)); }
      return new THREE.Mesh(new THREE.LatheGeometry(pts, 20), mat);
    }
    function joint(parent, x, y, z) { var j = new THREE.Group(); j.position.set(x, y, z); parent.add(j); return j; }
    var prof = [[0.0005, 0.72], [0.15, 0.75], [0.2, 0.83], [0.195, 0.95], [0.19, 1.05], [0.215, 1.18], [0.205, 1.27], [0.14, 1.34], [0.06, 1.37], [0.0005, 1.375]]
      .map(function (p) { return new THREE.Vector2(p[0], p[1]); });
    // 一具身體（主體與三個影子共用同一套結構，影子每格複製主體的關節角度）
    function body(parent, mat, eyes) {
      var torso = new THREE.Mesh(new THREE.LatheGeometry(prof, 28), mat); torso.scale.z = 0.78; parent.add(torso);
      var neck = joint(parent, 0, 1.36, 0), head = new THREE.Mesh(new THREE.SphereGeometry(0.25, 32, 24), mat);
      head.position.y = 0.24; neck.add(head);
      if (eyes) { var eyeM = new THREE.MeshBasicMaterial({ color: 0x15161a }); [-1, 1].forEach(function (s) { var e = new THREE.Mesh(new THREE.SphereGeometry(0.028, 12, 8), eyeM); e.scale.set(0.8, 1.25, 0.5); e.position.set(s * 0.075, 0.27, -0.235); neck.add(e); }); }
      var rig = { hip: [], knee: [], sh: [], el: [], neck: neck };
      [-1, 1].forEach(function (s) {
        var hip = joint(parent, s * 0.1, 0.8, 0); hip.add(capsule(0.088, 0.36, mat));
        var knee = joint(hip, 0, -0.38, 0); knee.add(capsule(0.076, 0.34, mat));
        var foot = new THREE.Mesh(new THREE.SphereGeometry(0.075, 16, 10), mat); foot.scale.set(1.05, 0.6, 1.5); foot.position.set(0, -0.4, -0.04); knee.add(foot);
        var sh = joint(parent, s * 0.245, 1.25, 0); sh.rotation.z = s * 0.14; sh.add(capsule(0.066, 0.26, mat));
        var el = joint(sh, 0, -0.28, 0); el.add(capsule(0.06, 0.22, mat));
        var hand = new THREE.Mesh(new THREE.SphereGeometry(0.075, 14, 10), mat); hand.position.y = -0.3; el.add(hand);
        rig.hip.push(hip); rig.knee.push(knee); rig.sh.push(sh); rig.el.push(el);
      });
      return rig;
    }
    g.userData.rig = body(g, skin, true);
    /* 三顆繞身的光球＝三個分數：金＝馬基維利、粉＝自戀、青＝精神病態。分數越高越大、越亮、離身體越近；
       答題太少的維度是一顆不發光的暗灰小球 */
    var pr = (hooks && hooks.profile) || null, HUE = { M: 0xd9a441, N: 0xe07aa8, P: 0x4fb8c4 };
    var orbTex = canvasTex(64, 64, function (ctx) { var gg = ctx.createRadialGradient(32, 32, 0, 32, 32, 32); gg.addColorStop(0, 'rgba(255,255,255,1)'); gg.addColorStop(0.3, 'rgba(255,255,255,.4)'); gg.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = gg; ctx.fillRect(0, 0, 64, 64); });
    var orbit = new THREE.Group(); g.add(orbit); g.userData.orbit = orbit; g.userData.orbs = [];
    ['M', 'N', 'P'].forEach(function (d, i) {
      var x = pr && pr[d], ok = !!(x && x.n >= 3), t = ok ? Math.max(0, Math.min(1, x.pct / 100)) : 0, col = new THREE.Color(ok ? HUE[d] : 0x4a4b52);
      var a0 = i / 3 * Math.PI * 2, R = 0.66 - 0.2 * t, y = 0.95 + 0.2 * i, rr = ok ? 0.038 + 0.042 * t : 0.028;
      var hold = new THREE.Group(); hold.position.set(Math.cos(a0) * R, y, Math.sin(a0) * R); orbit.add(hold);
      hold.add(new THREE.Mesh(new THREE.SphereGeometry(rr, 18, 12), new THREE.MeshBasicMaterial({ color: col })));
      var hit = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })); hold.add(hit); orbHits.push(hit);   // 光球很小又在轉，點擊範圍放大
      if (ok) { var gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: orbTex, color: col, transparent: true, opacity: 0.4 + 0.5 * t, depthWrite: false, blending: THREE.AdditiveBlending })); gl.scale.setScalar(0.2 + 0.32 * t); hold.add(gl); }
      g.userData.orbs.push({ g: hold, y: y, ph: i * 2.1 });
    });
    var shadow = new THREE.Mesh(new THREE.CircleGeometry(0.36, 32), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.012; g.add(shadow); g.userData.shadow = shadow;
    ringMat = new THREE.MeshBasicMaterial({ color: 0xebe8e1, transparent: true, opacity: 0.85, side: THREE.DoubleSide });
    var ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.48, 40), ringMat);
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.014; g.add(ring); g.userData.ring = ring;
    var tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: textTex(128, 128, [{ text: '你', font: '500 78px "Noto Sans TC", sans-serif', color: '#ebe8e1', y: 66 }], {}), transparent: true, depthTest: false }));
    tag.scale.set(0.32, 0.32, 1); tag.position.y = 2.05; tag.renderOrder = 5; g.add(tag);
    g.scale.setScalar(0.8);
    return g;
  }


  /* 第三人稱：鏡頭在小人身後上方；靠牆時把鏡頭拉近，避免穿牆 */
  function renderFrame() {
    var px = camera.position.x, py = camera.position.y, pz = camera.position.z;
    if (third && avatar) {
      var fx = -Math.sin(yaw), fz = -Math.cos(yaw), d = BACK;
      // 鏡頭距離平滑變化，避免走動時一跳一跳；長椅很矮，鏡頭不必避開
      // 從小人往後一小步一小步檢查，碰到第一道牆就停（從遠端往回找，會穿過門洞看到隔壁展廳，造成跳動）
      d = 0.3; while (d + 0.05 <= BACK && camInside(px - fx * (d + 0.05), pz - fz * (d + 0.05), false)) d += 0.05;
      if (d + 0.05 <= BACK) { var lo2 = d, hi2 = d + 0.05; for (var bi = 0; bi < 6; bi++) { var mid2 = (lo2 + hi2) / 2; if (camInside(px - fx * mid2, pz - fz * mid2, false)) lo2 = mid2; else hi2 = mid2; } d = lo2; }   // 細分到連續值，避免 5 公分一格的跳動
      var dw = d;                                                                   // 牆：一定要避開
      d = 0.3; while (d + 0.05 <= dw && camInside(px - fx * (d + 0.05), pz - fz * (d + 0.05), true)) d += 0.05;   // 3D 展品：最好避開，但慢慢移
      var nowR = performance.now(), cdt = Math.min(0.1, (nowR - (camLast || nowR)) / 1000); camLast = nowR;
      if (camD == null || cdt === 0) camD = d;
      else camD += (d - camD) * (1 - Math.exp(-(d < camD ? 7 : 3) * cdt));   // 平滑拉近／退回，不再一格一格跳
      d = Math.min(dw, camD);
      var t = performance.now() / 1000, bob = moving ? Math.abs(Math.sin(t * 8)) * 0.045 : 0;
      var sitting = seated;
      avatar.scale.setScalar(0.8);
      var fyaw = sitting && seat ? seat.yaw : yaw, ffx = -Math.sin(fyaw), ffz = -Math.cos(fyaw);
      // 坐下時往椅子前緣挪一點，讓小腿垂在椅子外
      avatar.position.set(px + (sitting ? ffx * 0.2 : 0), sitting ? -0.06 : bob, pz + (sitting ? ffz * 0.2 : 0));
      avatar.rotation.set(0, fyaw + debugTurn, moving && !sitting ? Math.sin(t * 8) * 0.04 : 0);
      avatarShow = avatarShow ? d > 0.75 : d > 1.0; avatar.visible = avatarShow;   // 加遲滯，避免在臨界距離閃爍
      var rg = avatar.userData.rig;
      if (rg) {
        var sw = moving && !sitting ? Math.sin(t * 9) : 0, idle = moving ? 0 : Math.sin(t * 1.6) * 0.04;
        for (var si2 = 0; si2 < 2; si2++) {
          var sg2 = si2 ? -1 : 1, w = sw * sg2;                         // 左右腳相反
          if (sitting) {
            rg.hip[si2].rotation.x = 1.5; rg.knee[si2].rotation.x = -1.45;
            rg.sh[si2].rotation.x = 0.55; rg.el[si2].rotation.x = 0.6;
          } else {
            rg.hip[si2].rotation.x = w * 0.55;                           // 正值＝往前跨
            rg.knee[si2].rotation.x = -(Math.max(0, -w) * 0.95 + (moving ? 0.12 : 0.02));   // 腳往後時膝蓋彎
            rg.sh[si2].rotation.x = -w * 0.5 + idle;                     // 手和腳反向擺
            rg.el[si2].rotation.x = moving ? 0.35 + Math.max(0, -w) * 0.3 : 0.08;
          }
        }
        rg.neck.rotation.x = sitting ? 0.08 : (moving ? 0.06 : idle * 0.5);
        avatar.userData.ring.visible = avatar.userData.shadow.visible = !sitting;
        // 光球：繞著小人慢慢轉，各自輕輕上下浮動；走路時轉快一點
        avatar.userData.orbit.rotation.y = t * (moving ? 1.6 : 0.9);
        avatar.userData.orbs.forEach(function (o) { o.g.position.y = o.y + Math.sin(t * 1.8 + o.ph) * 0.05; });
      }
      camera.position.set(px - fx * d, EYE + LIFT, pz - fz * d);
    } else if (avatar) avatar.visible = false;
    viewPos = { x: camera.position.x, y: camera.position.y, z: camera.position.z };
    renderer.render(scene, camera);
    camera.position.set(px, py, pz);
  }
  var orbHits = [];
  var camD = null, camLast = 0, avatarShow = true, debugTurn = 0;   // debugTurn 只給測試用（從正面看小人）
  // 鏡頭能放的位置：大廳、四個展室與門洞內，離牆 0.25 以上（不管展臺和長椅）
  function camInside(x, z, withSolids) {
    var Mc = 0.25, k, c, d;
    if (withSolids) for (var si = 0; si < solids.length; si++) { var so = solids[si], rr = so.r * 0.9; if ((x - so.x) * (x - so.x) + (z - so.z) * (z - so.z) < rr * rr) return false; }
    if (Math.abs(x) <= HALF - Mc && Math.abs(z) <= HALF - Mc) return true;
    for (k = 0; k < 4; k++) {
      var kk = 'ABCD'.charAt(k); c = roomCenter(kk); d = ROOMS[kk].d;
      if (Math.abs(x - c.x) <= HALF - Mc && Math.abs(z - c.z) <= HALF - Mc) return true;
      if (d[0] === 0 ? (Math.abs(x) <= DOORW / 2 - Mc && Math.abs(z - d[1] * HALF) <= 0.6) : (Math.abs(z) <= DOORW / 2 - Mc && Math.abs(x - d[0] * HALF) <= 0.6)) return true;
    }
    return false;
  }
  function standFor(ex) {
    var a = ex._a, yw = Math.atan2(a.nx, a.nz), dist = third ? 4.9 - BACK + 0.3 : 4.9;
    var x = a.x + a.nx * dist, z = a.z + a.nz * dist;
    if (third) { x -= Math.cos(yw) * 1.5; z += Math.sin(yw) * 1.5; }   // 小人站在畫作的側邊，不擋住畫和名牌
    return { x: x, z: z, yaw: yw };
  }

  /* ---------- camera control ---------- */
  var yaw = 0, pitch = 0, yawT = 0, pitchT = 0, flight = null;
  camera.position.set(0, EYE, 3.2);   // 大廳入口側，面向中央展臺
  var solids = [], sculpts = [], sculptHits = [], benchList = [], seat = null, seated = false, sitTween = null, pendingSit = null, third = true, avatar = null, ringMat = null, viewPos = null, moving = false, BACK = 3.4, LIFT = 1.1, TILT = -0.15;
  function applyCam() { camera.rotation.set(pitch + (third ? TILT : 0), yaw, 0); }

  function pathBetween(a, b) {
    var ca = cellOf(a.x, a.z), cb = cellOf(b.x, b.z), pts = [a];
    function door(k) { var d = ROOMS[k].d; return { x: d[0] * HALF, z: d[1] * HALF }; }
    function gate(k) { var d = ROOMS[k].d; return { x: d[0] * 3.4, z: d[1] * 3.4 }; }
    if (ca !== cb) {
      if (ca !== 'lobby') pts.push(door(ca), gate(ca));
      if (cb !== 'lobby') pts.push(gate(cb), door(cb));
    }
    pts.push(b);
    return pts;
  }
  function flyTo(x, z, finalYaw) {
    if (seat && !pendingSit) { seat = null; seated = false; sitTween = null; }
    var from = { x: camera.position.x, z: camera.position.z };
    var pts = pathBetween(from, { x: x, z: z }), segs = [], total = 0;
    for (var i = 1; i < pts.length; i++) {
      var dx = pts[i].x - pts[i - 1].x, dz = pts[i].z - pts[i - 1].z, len = Math.hypot(dx, dz);
      if (len > 0.001) { segs.push({ a: pts[i - 1], dx: dx, dz: dz, len: len, yaw: Math.atan2(-dx, -dz), start: total }); total += len; }
    }
    if (!segs.length) { yawT = finalYaw; pitchT = 0; return; }
    flight = { segs: segs, total: total, T: Math.max(0.5, total / 4.2), t: 0, final: finalYaw };
  }
  function goRoom(k) {
    closePanel();
    var c = roomCenter(k), d = ROOMS[k].d;
    if (k === 'lobby') flyTo(0, 3.2, 0);
    else flyTo(c.x - d[0] * 3, c.z - d[1] * 3, Math.atan2(-d[0], -d[1]));
  }
  function goExhibit(ex) { var st = standFor(ex); openPanel(ex); flyTo(st.x, st.z, st.yaw); }

  var hits = [], ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), drag = null;
  // 長椅只有在同一個展廳裡才能點（射線不會被牆擋住，所以要自己限制）
  function pickBench(e) { var h = castAt(e, benchList), k = h ? h.object.userData.bench : null; return k && cellOf(camera.position.x, camera.position.z) === k ? k : null; }
  function pick(e) { var h = castAt(e, hits); return h ? h.object.userData.ex : null; }
  function castAt(e, list) {
    var r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    var cp = camera.position.clone();
    if (viewPos) camera.position.set(viewPos.x, viewPos.y, viewPos.z);   // 用畫面上實際的鏡頭位置做射線
    camera.updateMatrixWorld(true);
    ray.setFromCamera(ndc, camera);
    camera.position.copy(cp); camera.updateMatrixWorld(true);
    return ray.intersectObjects(list, false)[0] || null;
  }
  function walkToPoint(e) {
    var r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    var cp = camera.position.clone();
    if (viewPos) camera.position.set(viewPos.x, viewPos.y, viewPos.z);
    camera.updateMatrixWorld(true);
    ray.setFromCamera(ndc, camera);
    camera.position.copy(cp); camera.updateMatrixWorld(true);
    var pt = new THREE.Vector3();
    if (!ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), pt)) return;
    if (!walkable(pt.x, pt.z, true)) return;
    var dx = pt.x - cp.x, dz = pt.z - cp.z;
    var fy = Math.hypot(dx, dz) > 0.5 ? Math.atan2(-dx, -dz) : yaw;
    closePanel();
    flyTo(pt.x, pt.z, fy);
  }
  canvas.addEventListener('pointerdown', function (e) { var sh = castAt(e, sculptHits); drag = { x: e.clientX, y: e.clientY, moved: false, spin: sh ? sh.object.userData.spin : null }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', function (e) {
    if (drag) {
      var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) > 5) { drag.moved = true; canvas.classList.add('dragging'); }
      if (drag.moved && drag.spin) {
        drag.spin.rotation.y += dx * 0.012;
        sculpts.forEach(function (s) { if (s.group === drag.spin) s.pausedUntil = performance.now() + 2500; });
        drag.x = e.clientX; drag.y = e.clientY;
      } else if (drag.moved) {
        yaw += dx * 0.0042; pitch += dy * 0.003;
        pitch = Math.max(-0.7, Math.min(0.7, pitch));
        yawT = yaw; pitchT = pitch; flight = null;
        drag.x = e.clientX; drag.y = e.clientY;
      }
    } else canvas.classList.toggle('over', !!(pick(e) || pickBench(e) || (avatar && avatar.visible && castAt(e, orbHits))));
  });
  canvas.addEventListener('pointerup', function (e) {
    var d = drag; drag = null; canvas.classList.remove('dragging');
    if (d && !d.moved && avatar && avatar.visible && castAt(e, orbHits)) { showOrbInfo(); return; }
    if (d && !d.moved) { var ex = pick(e); if (ex) goExhibit(ex); else { var bk = pickBench(e); if (bk) clickBench(bk); else walkToPoint(e); } }
  });
  /* 鍵盤移動：↑↓ 前進後退，←→ 左右平移（WASD 同），Q/E 轉向，1–5 直接去某個展廳 */
  var MOVE = { ArrowUp: 'f', w: 'f', W: 'f', ArrowDown: 'b', s: 'b', S: 'b', ArrowLeft: 'l', a: 'l', A: 'l', ArrowRight: 'r', d: 'r', D: 'r', q: 'tl', Q: 'tl', e: 'tr', E: 'tr' };
  var held = {};
  var SPEED = 3.4, TURN = 1.7, M = 0.5, DW = DOORW / 2 - 0.4;
  // 可走區域：大廳、四個展室，加上四個門洞；中央展臺與四張長椅是障礙物
  function walkable(x, z, ignoreBench) {
    if (x * x + z * z < 1.0) return false;                       // 大廳展臺
    for (var si = 0; si < solids.length; si++) { var so = solids[si]; if ((x - so.x) * (x - so.x) + (z - so.z) * (z - so.z) < so.r * so.r) return false; }   // 3D 展品的展臺
    var k, c, d;
    for (k = 0; k < 4 && !ignoreBench; k++) {                     // 長椅
      var key = 'ABCD'.charAt(k); c = roomCenter(key); d = ROOMS[key].d;
      var hw = (d[0] === 0 ? 1.3 : 0.4) + 0.4, hd = (d[0] === 0 ? 0.4 : 1.3) + 0.4;
      if (Math.abs(x - c.x) < hw && Math.abs(z - c.z) < hd) return false;
    }
    if (Math.abs(x) <= HALF - M && Math.abs(z) <= HALF - M) return true;
    for (k = 0; k < 4; k++) {
      var kk = 'ABCD'.charAt(k); c = roomCenter(kk); d = ROOMS[kk].d;
      if (Math.abs(x - c.x) <= HALF - M && Math.abs(z - c.z) <= HALF - M) return true;
      if (d[0] === 0 ? (Math.abs(x) <= DW && Math.abs(z - d[1] * HALF) <= 0.6) : (Math.abs(z) <= DW && Math.abs(x - d[0] * HALF) <= 0.6)) return true;
    }
    return false;
  }
  /* ---- 長椅：走近後按 F（或點按鈕、點長椅）坐下；方向鍵站起來 ---- */
  var BENCH_HALF = { A: [1.3, 0.4], C: [1.3, 0.4], B: [0.4, 1.3], D: [0.4, 1.3] };
  function nearestBench(x, z) {
    var best = null, bd = 1.25;
    ['A', 'B', 'C', 'D'].forEach(function (k) {
      var c = roomCenter(k), h = BENCH_HALF[k];
      var dd = Math.hypot(Math.max(Math.abs(x - c.x) - h[0], 0), Math.max(Math.abs(z - c.z) - h[1], 0));
      if (dd < bd) { bd = dd; best = k; }
    });
    return best;
  }
  function outwardYaw(k) { var d = ROOMS[k].d; return Math.atan2(-d[0], -d[1]); }
  function lobbySide(k, dist) { var c = roomCenter(k), d = ROOMS[k].d; return { x: c.x - d[0] * dist, z: c.z - d[1] * dist }; }
  function sitAt(k) {
    var c = roomCenter(k), d = ROOMS[k].d, x = camera.position.x, z = camera.position.z;
    var along = d[0] === 0 ? (x - c.x) : (z - c.z), slot = along >= 0 ? 0.6 : -0.6;
    var to = d[0] === 0 ? { x: c.x + slot, z: c.z } : { x: c.x, z: c.z + slot };
    flight = null; pendingSit = null;
    seat = { key: k, x: to.x, z: to.z, yaw: outwardYaw(k) };
    sitTween = { t: 0, T: 0.45, from: { x: x, z: z }, to: to, sit: true };
    closePanel();
  }
  function standUp() {
    if (!seat) return;
    var p = lobbySide(seat.key, 1.5);
    seated = false;
    sitTween = { t: 0, T: 0.35, from: { x: camera.position.x, z: camera.position.z }, to: p, sit: false };
  }
  function toggleSit() {
    if (seat) { if (seated) standUp(); return; }
    var k = nearestBench(camera.position.x, camera.position.z);
    if (k) sitAt(k);
  }
  function clickBench(k) {
    if (seat && seat.key === k) { if (seated) standUp(); return; }
    if (nearestBench(camera.position.x, camera.position.z) === k) { sitAt(k); return; }
    var p = lobbySide(k, 1.5);
    pendingSit = k; flyTo(p.x, p.z, outwardYaw(k));
  }
  var sitBtn = $('sit');
  sitBtn.addEventListener('click', toggleSit);
  function updateSitUI() {
    var label = null;
    var key = ('ontouchstart' in window) ? '' : '（F）';   // 觸控裝置沒有鍵盤，不顯示快捷鍵
    if (seat) label = seated ? '站起來' + key : null;
    else if (nearestBench(camera.position.x, camera.position.z)) label = '坐下' + key;
    sitBtn.hidden = !label;
    if (label && sitBtn.textContent !== label) sitBtn.textContent = label;
  }
  function stepSit(dt) {
    if (sitTween) {
      sitTween.t += dt;
      var u = Math.min(1, sitTween.t / sitTween.T), e = ease(u);
      camera.position.set(sitTween.from.x + (sitTween.to.x - sitTween.from.x) * e, EYE, sitTween.from.z + (sitTween.to.z - sitTween.from.z) * e);
      if (sitTween.sit) { yawT = seat.yaw; }
      if (u >= 1) { if (sitTween.sit) seated = true; else seat = null; sitTween = null; }
    }
    if (pendingSit && !flight && !seat) { var k = pendingSit; pendingSit = null; if (nearestBench(camera.position.x, camera.position.z) === k) sitAt(k); }
  }

  function walk(dt) {
    moving = false;
    var f = (held.f ? 1 : 0) - (held.b ? 1 : 0), r = (held.r ? 1 : 0) - (held.l ? 1 : 0), t = (held.tl ? 1 : 0) - (held.tr ? 1 : 0);
    if (!f && !r && !t) return;
    pendingSit = null;
    if (seat) {   // 坐著時：左右（←→／AD／QE）只轉視角，前後才會站起來
      if (seated && !f) { var tt = t + (held.l ? 1 : 0) - (held.r ? 1 : 0); if (tt) { yaw += tt * TURN * dt; yawT = yaw; } return; }
      if (seated) standUp();
      return;
    }
    flight = null;
    moving = !!(f || r);
    if (t) { yaw += t * TURN * dt; yawT = yaw; }
    if (f || r) {
      var len = Math.hypot(f, r), sp = SPEED * dt / len;
      var dx = (-Math.sin(yaw) * f + Math.cos(yaw) * r) * sp, dz = (-Math.cos(yaw) * f - Math.sin(yaw) * r) * sp;
      var x = camera.position.x, z = camera.position.z;
      if (!walkable(x, z) || walkable(x + dx, z + dz)) { x += dx; z += dz; }  // 站在障礙物裡（例如飛行終點）時先自由走出來
      // 撞牆時沿著牆滑動
      else if (walkable(x + dx, z)) x += dx;
      else if (walkable(x, z + dz)) z += dz;
      camera.position.set(x, EYE, z);
    }
  }
  function onKey(e) {
    if (root.hidden || dead || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape') { closePanel(); return; }
    if (e.key >= '1' && e.key <= '5') { goRoom(ORDER[+e.key - 1]); return; }
    if (e.key === 'v' || e.key === 'V') { third = !third; return; }
    if (e.key === 'f' || e.key === 'F') { toggleSit(); return; }
    var m = MOVE[e.key];
    if (!m) return;
    e.preventDefault();
    held[m] = true;
  }
  function onKeyUp(e) { var m = MOVE[e.key]; if (m) held[m] = false; }
  function onBlur() { held = {}; }
  window.addEventListener('keydown', onKey);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);

  /* ---------- loop ---------- */
  var lastCell = '', whereEl = $('where'), last = performance.now();
  /* 第一次走進某個展廳時，浮出一張這個廳的介紹卡（每個廳只出現一次） */
  var welcome = $('welcome'), seenRoom = {};
  function hideWelcome() { welcome.hidden = true; }
  /* 點到小人身邊的光球：說明三顆光球代表什麼 */
  function showOrbInfo() {
    var pr = (hooks && hooks.profile) || {}, ROWS = [['N', '#e07aa8', '粉色', '自戀', '被看見的渴望'], ['M', '#d9a441', '金色', '馬基維利主義', '策略與布局'], ['P', '#4fb8c4', '青色', '精神病態相關傾向', '衝動與邊界']];
    welcome.innerHTML = ''; welcome.style.setProperty('--wc', '#ebe8e1');
    var h = document.createElement('h2'); h.textContent = '你身邊的三顆光球';
    var sb = document.createElement('div'); sb.className = 'wsub'; sb.textContent = '它們是你的三種力量';
    var p = document.createElement('p'); p.textContent = '這三顆光球一路跟著你。光球越大、越亮、離你越近，代表這股力量在你身上越強。';
    welcome.appendChild(h); welcome.appendChild(sb); welcome.appendChild(p);
    ROWS.forEach(function (r) {
      var x = pr[r[0]], ok = !!(x && x.n >= 3), lv = !ok ? '這次答的題太少，光球沒有亮起來' : x.pct > 65 ? '在你身上偏強' : x.pct < 35 ? '在你身上偏弱' : '在你身上中等';
      var row = document.createElement('p'); row.className = 'orbrow';
      var dot = document.createElement('span'); dot.className = 'orbdot'; dot.style.background = ok ? r[1] : '#4a4b52';
      row.appendChild(dot); row.appendChild(document.createTextNode(r[2] + '：' + r[3] + '（' + r[4] + '）— ' + lv));
      welcome.appendChild(row);
    });
    var b = document.createElement('button'); b.type = 'button'; b.textContent = '知道了'; b.addEventListener('click', hideWelcome);
    welcome.appendChild(b); welcome.hidden = false;
  }
  function showWelcome(k) {
    var r = ROOMS[k]; if (!r.intro) return;
    welcome.innerHTML = '';
    welcome.style.setProperty('--wc', r.css);
    var h = document.createElement('h2'); h.textContent = k === 'lobby' ? '大廳' : '展廳 ' + k + '　' + r.label;
    var s = document.createElement('div'); s.className = 'wsub'; s.textContent = r.sub;
    var p = document.createElement('p'); p.textContent = r.intro;
    var b = document.createElement('button'); b.type = 'button'; b.textContent = '知道了';
    b.addEventListener('click', hideWelcome);
    welcome.appendChild(h); welcome.appendChild(s); welcome.appendChild(p); welcome.appendChild(b);
    welcome.hidden = false;
  }
  function setWhere(k) {
    var r = ROOMS[k];
    whereEl.innerHTML = '';
    var b = document.createElement('b'); b.textContent = k === 'lobby' ? '大廳' : '展廳 ' + k + '　' + r.label; b.style.color = r.css;
    whereEl.appendChild(b);
    whereEl.appendChild(document.createTextNode(k === 'lobby' ? '點上方展廳，或看向門牌走進去' : r.sub));
    root.style.setProperty('--accent', r.css);
    if (ringMat) ringMat.color.setHex(r.hex);
    Array.prototype.forEach.call(nav.children, function (el) { el.setAttribute('aria-current', el.dataset.room === k ? 'true' : 'false'); });
  }
  function step(dt) {
    if (!reduce && scene.userData.anim) { var tNow = performance.now() / 1000; scene.userData.anim.forEach(function (f) { f(dt, tNow); }); }
    if (!reduce) { var nowMs = performance.now(); sculpts.forEach(function (s) { if (nowMs > s.pausedUntil && !(drag && drag.spin === s.group && drag.moved)) s.group.rotation.y += dt * 0.35; }); }
    walk(dt);
    stepSit(dt);
    if (flight) {
      flight.t += dt;
      var p = Math.min(1, flight.t / flight.T), s = walkEase(p) * flight.total, sg = flight.segs[flight.segs.length - 1];
      for (var i = 0; i < flight.segs.length; i++) { if (s <= flight.segs[i].start + flight.segs[i].len) { sg = flight.segs[i]; break; } }
      var u = Math.min(1, Math.max(0, (s - sg.start) / sg.len));
      camera.position.set(sg.a.x + sg.dx * u, EYE, sg.a.z + sg.dz * u);
      yawT = yaw + angDiff(sg.yaw, yaw) * (1 - smooth(0.72, 1, p)) + angDiff(flight.final, yaw) * smooth(0.72, 1, p);
      pitchT = 0;
      if (p >= 1) { yawT = flight.final; flight = null; }
    }
    if (!drag || !drag.moved) {
      var k = 1 - Math.exp(-6 * dt);
      yaw += angDiff(yawT, yaw) * k; pitch += (pitchT - pitch) * k;
    }
    if (flight) moving = true;
    applyCam();
    updateSitUI();
    var cell = cellOf(camera.position.x, camera.position.z);
    if (cell !== lastCell) { lastCell = cell; setWhere(cell); hideWelcome(); if (!seenRoom[cell]) { seenRoom[cell] = true; showWelcome(cell); } }
    if (scene.userData.title) scene.userData.title.rotation.y = Math.atan2(camera.position.x, camera.position.z);
  }
  function frame(now) {
    if (!running || dead) { looping = false; return; }
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    step(dt);
    renderFrame();
    requestAnimationFrame(frame);
  }
  function kick() { if (built && running && !dead && !looping) { looping = true; last = performance.now(); requestAnimationFrame(frame); } }

  function resize() {
    if (dead || root.hidden) return;
    var phone = window.innerWidth <= 720;
    root.classList.toggle('sheet', !panel.hidden && phone);
    var r = $('stage').getBoundingClientRect(), w = r.width, h = Math.max(1, r.height);
    if (w < 1) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    var side = (!panel.hidden && !phone) ? panel.getBoundingClientRect().width : 0;
    if (side) camera.setViewOffset(w, h, side / 2, 0, w, h); else camera.clearViewOffset();
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);

  var fontsReady = (document.fonts && document.fonts.load)
    ? Promise.race([
        Promise.all([document.fonts.load('700 40px "Noto Serif TC"', '鏡像之室'), document.fonts.load('400 30px "Noto Sans TC"', '自戀')]),
        new Promise(function (res) { setTimeout(res, 1800); })
      ])
    : Promise.resolve();
  fontsReady.catch(function () {}).then(function () {
    if (dead) return;
    hits = build(); built = true;
    resize(); setWhere('lobby'); kick();
  });

  return {
    webgl: true,
    resume: function () { running = true; resize(); kick(); },
    pause: function () { running = false; },
    destroy: function () {
      dead = true; running = false;
      window.removeEventListener('keydown', onKey); window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur); window.removeEventListener('resize', resize);
      try { renderer.dispose(); } catch (e) {}
      root.innerHTML = '';
    },
    go: function (id) { EXHIBITS.forEach(function (x) { if (x.id === id) goExhibit(x); }); },
    goRoom: goRoom,
    // 測試用：停掉迴圈，手動前進並畫一格
    _pos: function () { return { view: viewPos, x: camera.position.x, z: camera.position.z, yaw: yaw, third: third, avatarVisible: !!(avatar && avatar.visible), seated: seated, seatKey: seat && seat.key, sitLabel: sitBtn.hidden ? null : sitBtn.textContent }; },
    _spin: function () { return sculpts.map(function (s) { return s.group.rotation.y; }); },
    _project: function (id) {   // 測試用：展品中心在畫面上的位置（用實際渲染的鏡頭）
      var ex = EXHIBITS.filter(function (x) { return x.id === id; })[0], a = ex._a, cp = camera.position.clone();
      if (viewPos) camera.position.set(viewPos.x, viewPos.y, viewPos.z);
      camera.updateMatrixWorld(true);
      var v = new THREE.Vector3(a.x + a.nx * 0.2, 2.4, a.z + a.nz * 0.2).project(camera);
      camera.position.copy(cp); camera.updateMatrixWorld(true);
      var r = canvas.getBoundingClientRect();
      return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height, inFront: v.z < 1 };
    },
    _projectBench: function (k) {
      var c = roomCenter(k), cp = camera.position.clone();
      if (viewPos) camera.position.set(viewPos.x, viewPos.y, viewPos.z);
      camera.updateMatrixWorld(true);
      var v = new THREE.Vector3(c.x, 0.5, c.z).project(camera);
      camera.position.copy(cp); camera.updateMatrixWorld(true);
      var r = canvas.getBoundingClientRect();
      return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height, inFront: v.z < 1 };
    },
    _turnAvatar: function (r) { debugTurn = r; },
    _orbScreen: function (i) {   // 測試用：某顆光球在畫面上的位置
      var v = new THREE.Vector3(), cp = camera.position.clone(); orbHits[i].getWorldPosition(v);
      if (viewPos) camera.position.set(viewPos.x, viewPos.y, viewPos.z); camera.updateMatrixWorld(true);
      v.project(camera); camera.position.copy(cp); camera.updateMatrixWorld(true);
      var r = canvas.getBoundingClientRect(); return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height };
    },
    _step: function (dt, n) { for (var i = 0; i < (n || 1); i++) step(dt); renderFrame(); }
  };
}
