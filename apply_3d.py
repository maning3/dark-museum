import json
MJ = []   # museum.js edits
EX = []   # exhibits.js edits

# ---------- exhibits.js : 給 4 件展品附上 3D 用的資料 ----------
EX.append(("""        ask: ASK.score[d]
      });""", """        ask: ASK.score[d],
        data: { kind: { N: 'mirror', M: 'strings', C: 'ripple', P: 'ripple' }[d], dim: d, pct: mid, lo: lo, hi: hi, n: r.n }
      });"""))
EX.append(("""             ['obs', '這項共答了 ' + r.n + ' 題，估計的標準誤 ' + r.se.toFixed(2)]],""",
"""             ['obs', '這項共答了 ' + r.n + ' 題，估計的標準誤 ' + r.se.toFixed(2)],
             ['score', r.n < 3 ? '展品形狀：這項答題太少，20 個單位全部維持暗灰，不列入判讀'
               : '展品形狀：' + { N: '鏡子外圈 20 根光芒', M: '20 條絲線', P: '20 圈漣漪' }[d] + '，實心亮起前 ' + Math.floor(lo / 5) + ' 個（合理範圍的下限以內），半亮到第 ' + Math.ceil(hi / 5) + ' 個（合理範圍的上限），白色小球標出估計的百分位']],"""))
EX.append(("""      ask: ASK.shape
    });""", """      ask: ASK.shape,
      data: { kind: 'shape', dims: dims.map(d => ({ d: d, pct: Math.round(res[d].pct), lo: Math.round(res[d].pctLo), hi: Math.round(res[d].pctHi), n: res[d].n })) }
    });"""))
EX.append(("""      ev: dims.map(d => ['score', DIM_NAME[d] + '：第 ' + Math.round(res[d].pct) + ' 百分位（' + Math.round(res[d].pctLo) + '–' + Math.round(res[d].pctHi) + '）']),""",
"""      ev: dims.map(d => ['score', DIM_NAME[d] + '：第 ' + Math.round(res[d].pct) + ' 百分位（' + Math.round(res[d].pctLo) + '–' + Math.round(res[d].pctHi) + '）'])
        .concat([['score', '展品形狀：三根柱子的高度＝百分位，柱頂外的半透明段＝合理範圍，中間的白環是第 50 百分位；答題少於 3 題的維度只顯示暗灰細柱']]),"""))
# 注意：score 展品的 kind 欄位要對應房間（A=自戀 mirror，B=馬基維利 strings，C=精神病態 ripple）
EX[0] = (EX[0][0], EX[0][1].replace("{ N: 'mirror', M: 'strings', C: 'ripple', P: 'ripple' }[d]", "{ N: 'mirror', M: 'strings', P: 'ripple' }[d]"))

# ---------- museum.js ----------
MJ.append(("var benchList = [], seat = null,", "var solids = [], sculpts = [], sculptHits = [], benchList = [], seat = null,"))

# 障礙物
MJ.append(("    if (x * x + z * z < 1.0) return false;                       // 大廳展臺\n",
"""    if (x * x + z * z < 1.0) return false;                       // 大廳展臺
    for (var si = 0; si < solids.length; si++) { var so = solids[si]; if ((x - so.x) * (x - so.x) + (z - so.z) * (z - so.z) < so.r * so.r) return false; }   // 3D 展品的展臺
"""))

# 建立 3D 展品
MJ.append(("""    var hits = [];
    EXHIBITS.forEach(function (ex) {
      var k = ex.room, d = ROOMS[k].d, c = roomCenter(k);
      var pos, n;
      if (ex.wall === 'far') { pos = { x: c.x + d[0] * HALF, z: c.z + d[1] * HALF }; n = { x: -d[0], z: -d[1] }; }
      else {
        var p = ex.wall === 'left' ? { x: -d[1], z: d[0] } : { x: d[1], z: -d[0] };
        pos = { x: c.x + p.x * HALF, z: c.z + p.z * HALF }; n = { x: -p.x, z: -p.z };
      }
""", """    var hits = [];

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
    function fillSculpture(spin, ex, acc) {
      var dt = ex.data, i, a, mats, st, mesh;
      var col = '#' + ('000000' + acc.toString(16)).slice(-6);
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
          lb.position.set(px, HMAX + 0.3, pz); spin.add(lb);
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
"""))

# 拖曳：在 3D 展品上拖曳 = 旋轉展品，其他地方 = 轉視角
MJ.append(("canvas.addEventListener('pointerdown', function (e) { drag = { x: e.clientX, y: e.clientY, moved: false }; canvas.setPointerCapture(e.pointerId); });",
"canvas.addEventListener('pointerdown', function (e) { var sh = castAt(e, sculptHits); drag = { x: e.clientX, y: e.clientY, moved: false, spin: sh ? sh.object.userData.spin : null }; canvas.setPointerCapture(e.pointerId); });"))
MJ.append(("""      if (drag.moved) {
        yaw += dx * 0.0042; pitch += dy * 0.003;""", """      if (drag.moved && drag.spin) {
        drag.spin.rotation.y += dx * 0.012;
        sculpts.forEach(function (s) { if (s.group === drag.spin) s.pausedUntil = performance.now() + 2500; });
        drag.x = e.clientX; drag.y = e.clientY;
      } else if (drag.moved) {
        yaw += dx * 0.0042; pitch += dy * 0.003;"""))

# 自轉
MJ.append(("""  function step(dt) {
    walk(dt);""", """  function step(dt) {
    if (!reduce) { var nowMs = performance.now(); sculpts.forEach(function (s) { if (nowMs > s.pausedUntil && !(drag && drag.spin === s.group && drag.moved)) s.group.rotation.y += dt * 0.35; }); }
    walk(dt);"""))

m = open('museum.js', encoding='utf-8').read()
for a, b in MJ:
    assert m.count(a) == 1, a[:60]
    m = m.replace(a, b)
open('museum.js', 'w', encoding='utf-8').write(m)
x = open('exhibits.js', encoding='utf-8').read()
for a, b in EX:
    assert x.count(a) == 1, a[:60]
    x = x.replace(a, b)
open('exhibits.js', 'w', encoding='utf-8').write(x)
json.dump({'museum': [{"old_text": a, "new_text": b} for a, b in MJ], 'exhibits': [{"old_text": a, "new_text": b} for a, b in EX]}, open('/tmp/3d_edits.json', 'w'), ensure_ascii=False)
print('ok')
