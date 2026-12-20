const { chromium } = require('/opt/npm-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1000, height: 640 } });
  const errs = []; p.on('pageerror', e => errs.push(String(e))); p.on('console', m => { if (m.type()==='error' && !/GPU stall|swiftshader/i.test(m.text())) errs.push(m.text()); });
  await p.route(/fonts\.(googleapis|gstatic)\.com|cdnjs/, r => r.request().url().includes('three') ? r.fulfill({ path: '/tmp/three/package/build/three.min.js', contentType: 'text/javascript' }) : r.abort());
  await p.goto('file:///home/claude/sd3_museum/app.html');
  await p.check('#agree'); await p.click('#start');
  let n = 0; while (await p.$eval('#s-quiz', e => !e.classList.contains('hidden')) && n++ < 40) await p.keyboard.press('3');
  await p.click('#enter');
  await p.waitForFunction(() => window.__museum() && window.__museum().webgl, null, { timeout: 15000 });
  await p.evaluate(() => window.__museum().pause());
  const S = k => p.evaluate(k => window.__museum()._step(0.05, k), k);
  await S(20); await p.click('#m-welcome button').catch(()=>{});
  await S(5); await p.screenshot({ path: '/tmp/shots/decor_lobby.png' });
  for (const r of ['A','B','C','D']) {
    await p.evaluate(r => window.__museum().goRoom(r), r); await S(160);
    await p.click('#m-welcome button').catch(()=>{}); await S(5);
    await p.screenshot({ path: `/tmp/shots/decor_${r}.png` });
  }
  console.log('errs', errs);
  await b.close();
})();
