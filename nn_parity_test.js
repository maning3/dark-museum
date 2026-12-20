const fs = require('fs'); const { NN } = require('./nn.js');
const model = JSON.parse(fs.readFileSync('nn_model.json')), fx = JSON.parse(fs.readFileSync('nn_parity.json'));
const nn = new NN(model); let mz = 0, mp = 0;
fx.x.forEach((row, i) => {
  const ans = {}; row.forEach((v, j) => { if (fx.obs[i][j]) ans[model.items[j]] = v; });
  const r = nn.predict(ans);
  r.z.forEach((v, k) => mz = Math.max(mz, Math.abs(v - fx.z[i][k])));
  r.p.forEach((pr, j) => pr.forEach((v, c) => mp = Math.max(mp, Math.abs(v - fx.p[i][j][c]))));
});
console.log(JSON.stringify({ cases: fx.x.length, maxDz: mz, maxDp: mp }));
