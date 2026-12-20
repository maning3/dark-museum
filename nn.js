// 遮罩自編碼器的瀏覽器端前向運算。權重是用 17,715 位真實 SD3 受測者訓練出來的（見 nn_train.py 與 README）。
// 輸入：已作答題目（計分方向 1–5）；輸出：6 維潛在座標（已標準化）、全部 27 題各選項的預測機率與預測期望值。
(function (root) {
  function decode(model) {
    var W = {};
    Object.keys(model.tensors).forEach(function (k) {
      var t = model.tensors[k], bin = atob(t.b64), n = bin.length, a = new Float32Array(n);
      for (var i = 0; i < n; i++) { var v = bin.charCodeAt(i); if (v > 127) v -= 256; a[i] = v * t.scale; }
      W[k] = a;
    });
    return W;
  }
  function dense(x, W, b, nin, nout, relu) {
    var y = new Float32Array(nout), i, o;
    for (o = 0; o < nout; o++) y[o] = b[o];
    for (i = 0; i < nin; i++) { var xi = x[i]; if (xi === 0) continue; var row = i * nout; for (o = 0; o < nout; o++) y[o] += xi * W[row + o]; }
    if (relu) for (o = 0; o < nout; o++) if (y[o] < 0) y[o] = 0;
    return y;
  }
  function NN(model) {
    this.m = model; this.W = decode(model); this.items = model.items; this.K = model.items.length;
    this.idx = {}; var self = this; model.items.forEach(function (k, j) { self.idx[k] = j; });
  }
  // answers: { 'M1': 3, ... } 只放有作答的題（計分方向）。回傳 { z:[6], p:[27][5], ev:[27], obs:[27] }
  NN.prototype.predict = function (answers) {
    var K = this.K, W = this.W, x = new Float32Array(K * 6), obs = [], j;
    for (j = 0; j < K; j++) {
      var a = answers[this.items[j]];
      if (a != null) { x[j * 5 + (a - 1)] = 1; x[K * 5 + j] = 1; obs.push(1); } else obs.push(0);
    }
    var d = this.m.dims;
    var h1 = dense(x, W.W1, W.b1, d[0], d[1], true), h2 = dense(h1, W.W2, W.b2, d[1], d[2], true);
    var zr = dense(h2, W.W3, W.b3, d[2], d[3], false), z = [];
    for (j = 0; j < d[3]; j++) z.push((zr[j] - this.m.zmean[j]) / this.m.zstd[j]);
    var d1 = dense(zr, W.V1, W.c1, d[3], d[2], true), d2 = dense(d1, W.V2, W.c2, d[2], d[1], true), lo = dense(d2, W.V3, W.c3, d[1], K * 5, false);
    var p = [], ev = [], evOf = {}, pOf = {};
    for (j = 0; j < K; j++) {
      var mx = -1e9, c, s = 0, e = 0, row = [];
      for (c = 0; c < 5; c++) if (lo[j * 5 + c] > mx) mx = lo[j * 5 + c];
      for (c = 0; c < 5; c++) { row.push(Math.exp(lo[j * 5 + c] - mx)); s += row[c]; }
      for (c = 0; c < 5; c++) { row[c] /= s; e += row[c] * (c + 1); }
      p.push(row); ev.push(e); evOf[this.items[j]] = e; pOf[this.items[j]] = row;
    }
    return { z: z, p: p, ev: ev, obs: obs, evOf: evOf, pOf: pOf };
  };
  // 答題型態：每個維度 9 題的作答輪廓（有答用實際作答、沒答用推測），減去自己的平均後，依與 8 個型態中心的距離由近到遠排序；D 用 6 維座標 z。
  NN.prototype.types = function (pred, answers) {
    var T = this.m.types, out = {}, self = this;
    if (!T) return null;
    function rank(vec, C) { return C.map(function (c, k) { var s = 0; for (var i = 0; i < c.length; i++) s += (vec[i] - c[i]) * (vec[i] - c[i]); return [k, s]; }).sort(function (a, b) { return a[1] - b[1]; }).map(function (x) { return x[0]; }); }
    ['M', 'N', 'P'].forEach(function (d) {
      var prof = [], mean = 0, i;
      for (i = 1; i <= 9; i++) { var k = d + i, a = answers[k]; prof.push(a != null ? a : pred.evOf[k]); }
      prof.forEach(function (v) { mean += v / 9; });
      out[d] = { rank: rank(prof.map(function (v) { return v - mean; }), T[d].C), share: T[d].share };
    });
    out.Z = { rank: rank(pred.z, T.Z.C), share: T.Z.share };
    return out;
  };
  var api = { NN: NN };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.SD3NN = api;
})(typeof window !== 'undefined' ? window : globalThis);
