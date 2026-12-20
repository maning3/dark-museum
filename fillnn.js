    /* ---------- 神經網路生成的專屬造型：外形由 6 維潛在座標 z 決定，珠子／絲線／漣漪來自 27 題的實際作答與模型推測 ---------- */
    function bloomGeo(z, o) {
      var SEG = 96, ROW = 44, pos = [], col = [], idx = [], i, j, k, MM = [2, 3, 4, 5, 3, 6];
      var tw = 1.4 * Math.tanh(z[5] / 1.5), A = [], PH = [];
      for (k = 0; k < 6; k++) { A.push(0.2 * Math.tanh(z[k] / 1.4) * (o.amp || 1)); PH.push(z[k] * 1.3 + k * 1.1); }
      for (j = 0; j <= ROW; j++) {
        var y = j / ROW, rb = o.rb(y);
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
        var gm = bloomGeo(z, { h: 1.55, amp: 1, rb: function (y) { return 0.42 * Math.pow(Math.sin(Math.PI * y), 0.7) * (1 + 0.15 * Math.sin(y * 5)); } });
        mesh = new THREE.Mesh(gm, new STD({ color: 0xcfd8e6, metalness: 0.7, roughness: 0.2, emissive: 0x2a3644, side: THREE.DoubleSide }));
        mesh.position.y = 0.05; spin.add(mesh);
        nnBeads(spin, dt.g, acc, function (m, j, v) { var a = j * 2.399 + z[0], y = 0.2 + j * 0.15, r = 0.95 + 0.1 * (v - 3); m.position.set(Math.cos(a) * r, y, Math.sin(a) * r); });
      } else if (dt.kind === 'nn_strings') {   // 操盤者之室：絲線牽著的形體；線＝題，粗細＝作答，牽的高度＝分數
        var gs = bloomGeo(z, { h: 1.05, amp: 0.9, rb: function (y) { return 0.3 * Math.pow(Math.sin(Math.PI * y), 0.6) * (1 + 0.35 * Math.cos(y * 3)); } });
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
        var gb = bloomGeo(z, { h: 0.78, amp: 0.55, rb: function (y) { return 0.36 * Math.pow(Math.sin(Math.PI * Math.min(1, y * 1.05)), 0.45) * (1 - 0.55 * y); } });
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
        var gd = bloomGeo(z, { h: 1.7, amp: 1.1, rb: function (y) { return 0.4 * Math.pow(Math.sin(Math.PI * y), 0.65) * (1 + 0.3 * Math.sin(y * 7)); },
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
