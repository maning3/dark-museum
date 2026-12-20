const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const fs = require('fs');
const THREE = fs.readFileSync('/tmp/three/package/build/three.min.js', 'utf8');
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const res = {};
  for (const [name, vp] of [['desktop', { width: 1200, height: 760 }], ['phone', { width: 390, height: 780 }]]) {
    const p = await b.newPage({ viewport: vp });
    const errs = []; p.on('pageerror', e => errs.push(String(e)));
    p.on('console', m => { if (m.type() === 'error' && !/fonts\.g|ERR_|Failed to load resource|GPU stall|swiftshader/i.test(m.text())) errs.push(m.text()); });
    await p.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
    await p.route(/three\.min\.js/, r => r.fulfill({ contentType: 'application/javascript', body: THREE }));
    await p.goto('file:///home/claude/sd3_museum/app.html');
    await p.check('#agree'); await p.click('#start');
    let n = 0;
    while (await p.$eval('#s-quiz', e => !e.classList.contains('hidden'))) { n++; await p.keyboard.press(String(1 + ((n * 7) % 5))); if (n > 40) break; }
    await p.click('#enter');
    await p.waitForFunction(() => window.__museum() && window.__museum().webgl, null, { timeout: 15000 });
    await p.waitForTimeout(2500);
    await p.evaluate(() => window.__museum().pause());
    const M = fn => p.evaluate(fn);
    const r = {};
    await M(() => window.__museum()._step(0.05, 2));
    await p.screenshot({ path: `/tmp/shots/${name}_1_lobby.png` });
    r.start = await M(() => window.__museum()._pos());
    // 走進展廳 A，貼近牆（鏡頭拉近，小人應隱藏或鏡頭不穿牆）
    await p.keyboard.down('ArrowUp'); await M(() => window.__museum()._step(0.05, 60)); await M(() => window.__museum()._step(0.05, 1));
    await p.screenshot({ path: `/tmp/shots/${name}_2_walk.png` });
    await M(() => window.__museum()._step(0.05, 120)); await p.keyboard.up('ArrowUp');
    r.nearBench = await M(() => window.__museum()._pos());
    await p.screenshot({ path: `/tmp/shots/${name}_3_bench.png` });
    // V 切第一人稱
    await p.keyboard.press('v'); await M(() => window.__museum()._step(0.05, 1)); r.firstPerson = await M(() => window.__museum()._pos());
    await p.keyboard.press('v'); await M(() => window.__museum()._step(0.05, 1)); r.thirdAgain = await M(() => window.__museum()._pos());
    // 走近展品
    await M(() => { const x = window.__museum(); x.go('A-002'); x._step(0.05, 200); });
    await p.waitForTimeout(400); await M(() => window.__museum()._step(0.05, 1));
    await p.screenshot({ path: `/tmp/shots/${name}_4_exhibit.png` });
    r.atExhibit = await M(() => window.__museum()._pos());
    // 點畫作：先關閉說明，回到房間 B，然後點 B-001
    await p.click('#m-panel .close');
    await M(() => { const x = window.__museum(); x.goRoom('B'); x._step(0.05, 200); });
    await M(() => window.__museum()._step(0.05, 1));
    const pt = await p.evaluate(() => window.__museum()._project('B-001'));
    r.projectB001 = pt;
    if (pt.inFront && pt.x > 0 && pt.x < vp.width && pt.y > 0 && pt.y < vp.height) {
      await p.mouse.click(pt.x, pt.y);
      r.clickedPanel = await p.$eval('#m-panel', e => e.hidden ? null : e.innerText.slice(0, 18));
    } else r.clickedPanel = 'B-001 not on screen';
    res[name] = { r, errs };
    await p.close();
  }
  await b.close();
  console.log(JSON.stringify(res, (k, v) => typeof v === 'number' ? +v.toFixed(2) : v, 1));
})();
