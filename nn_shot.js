const { chromium } = require('/opt/npm-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader'] });
  const profiles = { hi: '5', lo: '1', mix: '24153', mix2: '52314', alt: '15', mid: '3423' };
  for (const [name, keys] of Object.entries(profiles)) {
    const p = await b.newPage({ viewport: { width: 900, height: 640 } });
    const errs = []; p.on('pageerror', e => errs.push(String(e))); p.on('console', m => { if (m.type()==='error' && !/GPU stall|swiftshader|ERR_FAILED/i.test(m.text())) errs.push(m.text()); });
    await p.route(/fonts\.(googleapis|gstatic)\.com|cdnjs/, r => r.request().url().includes('three') ? r.fulfill({ path: '/tmp/three/package/build/three.min.js', contentType: 'text/javascript' }) : r.abort());
    await p.goto('file:///home/claude/sd3_museum/app.html');
    await p.check('#agree'); await p.click('#start');
    let n = 0; while (await p.$eval('#s-quiz', e => !e.classList.contains('hidden')) && n++ < 40) await p.keyboard.press(keys[(n - 1) % keys.length]);
    const info = await p.evaluate(() => ({ z: window.__nn.z.map(v => +v.toFixed(2)), kinds: window.__exhibits().filter(e => e.data).map(e => e.id + ':' + e.data.kind + ':' + e.data.fam), ai: window.__exhibits()[0].ev.filter(e => e[0] === 'ai').map(e => e[1].slice(0, 60)) }));
    console.log(name, JSON.stringify(info));
    await p.click('#enter');
    await p.waitForFunction(() => window.__museum() && window.__museum().webgl, null, { timeout: 15000 });
    await p.evaluate(() => window.__museum().pause());
    const S = (k = 1) => p.evaluate(k => window.__museum()._step(0.05, k), k);
    await p.click('#m-welcome button').catch(()=>{});
    for (const r of ['A', 'B', 'C', 'D']) {
      await p.evaluate(r => window.__museum().goRoom(r), r); await S(150);
      await p.click('#m-welcome button').catch(()=>{});
      await p.evaluate(id => window.__museum().go(id), r + '-001'); await S(150);
      await p.evaluate(() => { document.getElementById('m-panel').hidden = true; });
      await S(10);
      await p.screenshot({ path: `/tmp/shots/nn_${name}_${r}.png` });
    }
    console.log(name, 'errors', errs);
    await p.close();
  }
  await b.close();
})();
