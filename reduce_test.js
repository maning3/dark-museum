const { chromium } = require('/opt/npm-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1000, height: 700 }, reducedMotion: 'reduce' });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.route(/fonts\.(googleapis|gstatic)\.com|cdnjs/, r => r.request().url().includes('three') ? r.fulfill({ path: '/tmp/three/package/build/three.min.js', contentType: 'text/javascript' }) : r.abort());
  await p.goto('file:///home/claude/sd3_museum/app.html');
  await p.check('#agree'); await p.click('#start');
  let n = 0; while (await p.$eval('#s-quiz', e => !e.classList.contains('hidden')) && n++ < 40) await p.keyboard.press('3');
  await p.click('#enter'); await p.waitForTimeout(1000);
  const pos = () => p.evaluate(() => { const q = window.__museum()._pos(); return [+q.x.toFixed(2), +q.z.toFixed(2)]; });
  console.log('reduce =', await p.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches));
  const trail = [await pos()];
  await p.evaluate(() => window.__museum().goRoom('B'));
  for (let i = 0; i < 6; i++) { await p.evaluate(() => window.__museum()._step(0.2, 1)); trail.push(await pos()); }
  console.log(JSON.stringify(trail), errs);
  await b.close();
})();
