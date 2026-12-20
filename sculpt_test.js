const { chromium } = require('/opt/npm-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader'] });
  const keys = process.argv[2] || '5';
  const p = await b.newPage({ viewport: { width: 1000, height: 700 } });
  const errs = []; p.on('pageerror', e => errs.push(String(e))); p.on('console', m => { if (m.type()==='error') errs.push(m.text()); });
  await p.route(/fonts\.(googleapis|gstatic)\.com|cdnjs/, r => r.request().url().includes('three') ? r.fulfill({ path: '/tmp/three/package/build/three.min.js', contentType: 'text/javascript' }) : r.abort());
  await p.goto('file:///home/claude/sd3_museum/app.html');
  await p.check('#agree'); await p.click('#start');
  let n = 0; while (await p.$eval('#s-quiz', e => !e.classList.contains('hidden')) && n++ < 40) await p.keyboard.press(keys[(n - 1) % keys.length]);
  await p.click('#enter');
  await p.waitForFunction(() => window.__museum() && window.__museum().webgl, null, { timeout: 15000 });
  await p.evaluate(() => window.__museum().pause());
  const S = (k = 1) => p.evaluate(k => window.__museum()._step(0.05, k), k);
  console.log(await p.evaluate(() => JSON.stringify(window.__exhibits().filter(e => e.data).map(e => [e.id, e.data.kind, e.data.n, e.data.pct, e.data.lo, e.data.hi]))));
  await p.click('#m-welcome button').catch(()=>{});
  for (const r of ['A', 'B', 'C', 'D']) {
    await p.evaluate(r => window.__museum().goRoom(r), r); await S(150);
    await p.click('#m-welcome button').catch(()=>{});
    await p.evaluate(id => window.__museum().go(id), r + '-001'); await S(150);
    await p.evaluate(() => { const pn = document.getElementById('m-panel'); pn.hidden = true; });
    await S(10);
    await p.screenshot({ path: `/tmp/sc_${keys}_${r}.png` });
  }
  console.log('errors:', errs);
  await b.close();
})();
