// SD3 自適應測驗引擎（GRM + EAP），與 engine.py 邏輯一致。
// 作答值一律是「計分方向後」的值；用 keyResponse() 把原始作答轉過去。
(function (root) {
  const GRID = Array.from({ length: 161 }, (_, i) => -4 + i * 0.05);
  let PRIOR = GRID.map(g => Math.exp(-g * g / 2));
  const ps0 = PRIOR.reduce((a, b) => a + b, 0);
  PRIOR = PRIOR.map(v => v / ps0);
  const DIMS = ['M', 'N', 'P'];
  const sig = x => 1 / (1 + Math.exp(-x));

  function Bank(cal) {
    this.items = cal.items;
    this.dimItems = {};
    DIMS.forEach(d => (this.dimItems[d] = Object.keys(cal.items).filter(k => cal.items[k].dim === d)));
    this.loglik = {}; this.info = {};
    Object.keys(cal.items).forEach(k => {
      const { a, b } = cal.items[k];
      const ll = [], inf = [];
      GRID.forEach(g => {
        const ps = [1, ...b.map(bk => sig(a * (g - bk))), 0];
        const P = [], dps = ps.map(p => a * p * (1 - p));
        let I = 0;
        for (let c = 0; c < ps.length - 1; c++) {
          const p = Math.max(ps[c] - ps[c + 1], 1e-12);
          const dp = dps[c] - dps[c + 1];
          I += dp * dp / p;
          P.push(Math.log(Math.max(p, 1e-9)));
        }
        ll.push(P); inf.push(I);
      });
      this.loglik[k] = ll; this.info[k] = inf;
    });
    this.quant = {};
    DIMS.forEach(d => (this.quant[d] = cal.dims[d].theta_quantiles_0_to_100));
  }
  Bank.prototype.percentile = function (d, th) {
    const q = this.quant[d];
    if (th <= q[0]) return 0;
    if (th >= q[100]) return 100;
    let i = 0;
    while (i < 100 && !(q[i] <= th && th < q[i + 1])) i++;
    const w = q[i + 1] - q[i];
    return w > 0 ? i + (th - q[i]) / w : i;
  };

  function Session(bank, opt) {
    opt = opt || {};
    this.bank = bank;
    this.seStop = opt.seStop || 0.45;
    this.minPerDim = opt.minPerDim || 3;
    this.maxTotal = opt.maxTotal || 27;
    // topK>1：在資訊量最高的前 k 題裡隨機挑；shuffle：維度輪流順序隨機。預設都關閉，結果可重現。
    this.topK = opt.topK || 1;
    this.shuffle = !!opt.shuffle;
    this.rng = opt.rng || Math.random;
    this.ll = {}; this.answered = {}; this.asked = [];
    DIMS.forEach(d => { this.ll[d] = new Array(GRID.length).fill(0); this.answered[d] = 0; });
  }
  Session.prototype.update = function (item, keyed) {
    const d = this.bank.items[item].dim;
    this.asked.push(item);
    if (keyed != null) {
      const L = this.bank.loglik[item];
      for (let g = 0; g < GRID.length; g++) this.ll[d][g] += L[g][keyed - 1];
      this.answered[d]++;
    }
  };
  Session.prototype.posterior = function (d) {
    const ll = this.ll[d];
    const mx = Math.max(...ll);
    const p = ll.map((v, g) => Math.exp(v - mx) * PRIOR[g]);
    const s = p.reduce((a, b) => a + b, 0);
    return p.map(v => v / s);
  };
  Session.prototype.estimate = function (d) {
    const p = this.posterior(d);
    let th = 0; p.forEach((v, g) => (th += v * GRID[g]));
    let va = 0; p.forEach((v, g) => (va += v * (GRID[g] - th) * (GRID[g] - th)));
    return { theta: th, se: Math.sqrt(va) };
  };
  Session.prototype.remaining = function (d) {
    return this.bank.dimItems[d].filter(k => this.asked.indexOf(k) < 0);
  };
  Session.prototype.dimDone = function (d) {
    if (!this.remaining(d).length) return true;
    if (this.answered[d] < this.minPerDim) return false;
    return this.estimate(d).se < this.seStop;
  };
  Session.prototype.done = function () {
    if (this.asked.length >= this.maxTotal) return true;
    return DIMS.every(d => this.dimDone(d));
  };
  Session.prototype.nextItem = function () {
    const need = DIMS.filter(d => this.answered[d] < this.minPerDim && this.remaining(d).length);
    let d;
    if (need.length) {
      const m = Math.min(...need.map(x => this.answered[x]));
      const cands = need.filter(x => this.answered[x] === m);
      d = this.shuffle ? cands[Math.floor(this.rng() * cands.length)] : cands[0];
    } else {
      const open = DIMS.filter(x => !this.dimDone(x));
      if (!open.length) return null;
      d = open.reduce((a, b) => (this.estimate(b).se > this.estimate(a).se ? b : a));
    }
    const p = this.posterior(d);
    const scored = this.remaining(d).map(k => {
      let v = 0; const I = this.bank.info[k];
      for (let g = 0; g < GRID.length; g++) v += p[g] * I[g];
      return { k, v };
    });
    scored.sort((a, b) => b.v - a.v);   // 穩定排序：同分時維持題庫順序，與 Python 版一致
    const top = scored.slice(0, Math.max(1, this.topK));
    return top.length > 1 ? top[Math.floor(this.rng() * top.length)].k : top[0].k;
  };
  Session.prototype.result = function () {
    const out = {};
    DIMS.forEach(d => {
      const e = this.estimate(d);
      out[d] = {
        theta: e.theta, se: e.se, n: this.answered[d],
        pct: this.bank.percentile(d, e.theta),
        pctLo: this.bank.percentile(d, e.theta - e.se),
        pctHi: this.bank.percentile(d, e.theta + e.se)
      };
    });
    return out;
  };
  const keyResponse = (bank, item, raw) => (bank.items[item].reversed ? 6 - raw : raw);

  const api = { GRID, DIMS, Bank, Session, keyResponse };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SD3Engine = api;
})(typeof window !== 'undefined' ? window : globalThis);
