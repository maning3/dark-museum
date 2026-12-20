const { chromium } = require('/opt/npm-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader'] });
  for (const [name, key] of [['hi', '5'], ['lo', '1']]) {
    const p = await b.newPage({ viewport: { width: 1000, height: 700 } });
    const errs = []; p.on('pageerror', e => errs.push(String(e)));
    await p.route(/fonts\.(googleapis|gstatic)\.com|cdnjs/, r => r.request().url().includes('three') ? r.fulfill({ path: '/tmp/three/package/build/three.min.js', contentType: 'text/javascript' }) : r.abort());
    await p.goto('file:///home/claude/sd3_museum/app.html');
    await p.check('#agree'); await p.click('#start');
    let n = 0;
    while (await p.$eval('#s-quiz', e => !e.classList.contains('hidden')) && n++ < 40) await p.keyboard.press(key);
    await p.click('#enter'); await p.waitForTimeout(1500);
    await p.evaluate(() => window.__museum()._step(0.05, 20));
    await p.screenshot({ path: `/tmp/look_${name}.png` });
    console.log(name, JSON.stringify(await p.evaluate(() => { const r = window.__result; return ['M','N','P'].map(d => [Math.round(r[d].pct), r[d].n]); })), errs);
    await p.close();
  }
  await b.close();
})();
