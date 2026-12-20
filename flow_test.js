const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const fs = require('fs');
const THREE = fs.readFileSync('/tmp/three/package/build/three.min.js', 'utf8');
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });
  const out = [];
  for (const [name, vp, ids] of [['desktop', { width: 1200, height: 760 }, ['A-002', 'D-002']], ['phone', { width: 390, height: 780 }, ['B-003', 'D-003']]]) {
    const p = await b.newPage({ viewport: vp });
    const errs = [];
    p.on('pageerror', e => errs.push(String(e)));
    p.on('console', m => { if (m.type() === 'error' && !/fonts\.g|ERR_|Failed to load resource|GPU stall|swiftshader/i.test(m.text())) errs.push(m.text()); });
    await p.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
    await p.route(/cdnjs\.cloudflare\.com\/ajax\/libs\/three\.js\/r128\/three\.min\.js/, r => r.fulfill({ contentType: 'application/javascript', body: THREE }));
    await p.goto('file:///home/claude/sd3_museum/app.html');
    await p.check('#agree'); await p.click('#start');
    let n = 0;
    while (await p.$eval('#s-quiz', e => !e.classList.contains('hidden'))) {
      n++; if (n === 4) await p.click('#skipbtn'); else await p.keyboard.press(String(1 + ((n * 7) % 5))); if (n > 40) break;
    }
    const info = await p.textContent('#exinfo');
    if (name === 'desktop') await p.screenshot({ path: '/tmp/shots/result_with_enter.png', fullPage: true });
    const ex = await p.evaluate(() => window.__exhibits().map(e => e.id + ':' + e.title));
    await p.click('#enter');
    await p.waitForFunction(() => window.__museum() && window.__museum().webgl, null, { timeout: 15000 });
    await p.waitForTimeout(2500);
    const m = await p.evaluate(() => { const x = window.__museum(); x._step(0.05, 1); return { webgl: x.webgl }; });
    await p.screenshot({ path: `/tmp/shots/${name}_lobby.png` });
    for (const id of ids) {
      await p.evaluate(i => { const x = window.__museum(); x.go(i); x._step(0.05, 160); }, id);
      await p.waitForTimeout(600);
      await p.evaluate(() => window.__museum()._step(0.05, 1));
      await p.screenshot({ path: `/tmp/shots/${name}_${id}.png` });
    }
    const panelText = await p.$eval('#m-panel', e => e.innerText.slice(0, 400));
    const overflow = await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    await p.click('#m-back');
    const hiddenAfterBack = await p.$eval('#museum', e => e.hidden);
    await p.click('#enter');
    const reentered = await p.$eval('#museum', e => !e.hidden);
    await p.click('#m-back'); await p.click('#again');
    const cleaned = await p.evaluate(() => ({ museum: window.__museum(), html: document.getElementById('museum').innerHTML.length, hidden: document.getElementById('museum').hidden }));
    out.push({ name, questions: n, info, exhibits: ex, webgl: m.webgl, overflow, hiddenAfterBack, reentered, cleaned, errs, panelText });
    await p.close();
  }
  await b.close();
  console.log(JSON.stringify(out, null, 1));
})();
