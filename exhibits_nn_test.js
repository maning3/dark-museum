// 用真實 SD3 作答（含隨機跳題）跑完整流程，檢查展品清單的不變式。
const fs = require('fs');
const E = require('./engine.js'), X = require('./exhibits.js'), { NN } = require('./nn.js');
const _mm = JSON.parse(fs.readFileSync('./nn_model.json', 'utf8')); _mm.types = JSON.parse(fs.readFileSync('./nn_types.json', 'utf8')); const nnet = new NN(_mm);
const zs = new Set(), gh = { withGhost: 0, total: 0 }, combos = new Set(), famCount = {};
const cal = JSON.parse(fs.readFileSync('./sd3_calibration.json', 'utf8'));
const text = JSON.parse(fs.readFileSync('./bank.json', 'utf8'));
const bank = new E.Bank(cal);
const csv = fs.readFileSync(process.argv[2], 'utf8').trim().split('\n');
const cols = csv[0].split(',');
let seed = 12345; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const N = 400, stats = { cases: 0, perRoom: {}, badRef: 0, noEv: 0, nTotal: [], pairs: 0, consistent: 0, skipsUsed: 0, errors: 0 };
for (let n = 0; n < N; n++) {
  const row = csv[1 + Math.floor(rnd() * (csv.length - 1))].split(',').map(Number);
  const keyedByItem = Object.fromEntries(cols.map((c, i) => [c, row[i]]));
  const skipP = n % 4 === 0 ? 0.35 : 0.08;               // 1/4 的人大量跳題
  const s = new E.Session(bank, { seStop: 0.45, minPerDim: 3 }), log = [];
  while (!s.done()) {
    const it = s.nextItem(); if (!it) break;
    if (rnd() < skipP) { s.update(it, null); log.push({ item: it, raw: null, keyed: null }); continue; }
    const k = keyedByItem[it], raw = bank.items[it].reversed ? 6 - k : k;
    s.update(it, k); log.push({ item: it, raw, keyed: k });
  }
  let ex;
  try { const ans = {}; log.forEach(l => { if (l.keyed != null) ans[l.item] = l.keyed; }); const nn = nnet.predict(ans); nn.types = nnet.types(nn, ans); zs.add(nn.z.map(v => v.toFixed(3)).join()); gh.total++; if (Object.keys(ans).length < 27) gh.withGhost++; ex = X.generate(bank, s, log, { scale_labels_zh: text.scale_labels_zh, items: text.items }, nn); if (ex.filter(e => e.data && e.data.kind === 'nn_form').length !== 4 || ex.some(e => !e.desc || !e.desc.length || e.desc.some(x => /undefined|NaN/.test(x)))) throw new Error('missing nn exhibits'); }
  catch (e) { stats.errors++; console.log('ERR', e.message); continue; }
  stats.cases++;
  const answered = new Set(log.filter(l => l.keyed != null).map(l => l.item));
  const rooms = {}; ex.forEach(e => (rooms[e.room] = (rooms[e.room] || 0) + 1));
  Object.entries(rooms).forEach(([r, c]) => { stats.perRoom[r] = stats.perRoom[r] || {}; stats.perRoom[r][c] = (stats.perRoom[r][c] || 0) + 1; });
  stats.nTotal.push(ex.length); combos.add(ex.filter(e => e.data && e.data.kind === 'nn_form').map(e => e.data.fam).join());
  if (new Set(ex.filter(e => e.data && e.data.kind === 'nn_form').map(e => e.data.fam)).size !== 4) stats.errors++;
  ex.forEach(e => {
    if (!e.ev.length || !e.title || !e.quote || !e.ask) stats.noEv++;
    // 引用到的題號必須是真的作答過的題
    const refs = (e.ev.filter(v => v[0] !== 'ai').map(v => v[1]).join(' ') + e.quote).match(/\b[MNP][1-9]\b/g) || [];
    if (e.data && e.data.kind === 'nn_form') { const k = e.room + e.data.fam; famCount[k] = (famCount[k] || 0) + 1; }
    (e.ev.filter(v => v[0] === 'ai').map(v => v[1]).join(' ').match(/題號 [MNP][1-9]/g) || []).forEach(r => { if (answered.has(r.slice(3))) stats.badRef++; });   // AI 推測只能講沒答的題
    refs.forEach(r => { if (!answered.has(r)) stats.badRef++; });
    // 引用的原句必須是題庫中的句子
    const quoted = (e.quote.match(/「([^」]+)」/g) || []).map(q => q.slice(1, -1));
    if (e.title === '最鮮明的答案' || e.title === '出乎意料的答案') {
      const ok = Object.values(text.items).some(i => i.zh === quoted[0]);
      if (!ok) stats.badRef++;
    }
    if (e.title === '兩種聲音') stats.pairs++;
    if (e.title === '一致的聲音') stats.consistent++;
  });
}
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
console.log(JSON.stringify({ cases: stats.cases, errors: stats.errors, badRef: stats.badRef, exhibitsMissingFields: stats.noEv,
  exhibitsPerPerson: { mean: +mean(stats.nTotal).toFixed(2), min: Math.min(...stats.nTotal), max: Math.max(...stats.nTotal) },
  roomCountDistribution: stats.perRoom, contradictionExhibit: stats.pairs, consistentExhibit: stats.consistent }, null, 1));
console.log('distinct form combos (A,B,C,D families):', combos.size, '| family use per room:', JSON.stringify(famCount));
console.log('distinct z among', gh.total, 'people:', zs.size, '| people with ghost (unanswered) items:', gh.withGhost);
