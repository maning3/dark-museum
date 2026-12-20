// 檢查 JS 引擎與 Python 引擎在同一組作答（含跳題）下，選題順序與分數是否一致。
const fs = require('fs');
const E = require('./engine.js');
const cal = JSON.parse(fs.readFileSync('./sd3_calibration.json', 'utf8'));
const ref = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const bank = new E.Bank(cal);
let seqMismatch = 0, maxDθ = 0, maxDse = 0, maxDpct = 0;
ref.forEach((c, n) => {
  const s = new E.Session(bank, { seStop: 0.45, minPerDim: 3 });
  const picked = [];
  for (const [item, resp] of c.seq) {
    if (s.done()) break;
    const it = s.nextItem();
    picked.push(it);
    if (it !== item) { seqMismatch++; return; }
    s.update(it, resp);
  }
  if (!s.done() || picked.length !== c.seq.length) { seqMismatch++; return; }
  const r = s.result();
  E.DIMS.forEach(d => {
    maxDθ = Math.max(maxDθ, Math.abs(r[d].theta - c.result[d].theta));
    maxDse = Math.max(maxDse, Math.abs(r[d].se - c.result[d].se));
    maxDpct = Math.max(maxDpct, Math.abs(r[d].pct - c.result[d].pct));
  });
});
console.log(JSON.stringify({ cases: ref.length, seqMismatch, maxDtheta: maxDθ, maxDse, maxDpct }));
