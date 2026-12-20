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

