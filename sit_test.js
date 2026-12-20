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
    const S = (k = 1) => p.evaluate(k => window.__museum()._step(0.05, k), k);
    const pos = () => p.evaluate(() => window.__museum()._pos());
    const r = {};
    // 1 走到 A 的長椅前
    await p.evaluate(() => window.__museum().goRoom('A')); await S(120);
    await p.keyboard.down('ArrowUp'); await S(60); await p.keyboard.up('ArrowUp'); await S(2);
    r.nearBench = await pos();
    await p.screenshot({ path: `/tmp/shots/${name}_1_near.png` });
    // 2 按 F 坐下
    await p.keyboard.press('f'); await S(30); r.sat = await pos();
    await p.screenshot({ path: `/tmp/shots/${name}_2_seated.png` });
    // 3 按方向鍵站起來
    await p.keyboard.down('ArrowDown'); await S(3); await p.keyboard.up('ArrowDown'); await S(30);
    r.stood = await pos();
    await p.keyboard.down('ArrowDown'); await S(20); await p.keyboard.up('ArrowDown'); r.walkedAway = await pos();
    // 4 從大廳點長椅 B：自己走過去坐下
    await p.evaluate(() => window.__museum().goRoom('B')); await S(120);
    await p.evaluate(() => window.__museum()._step(0.05, 1));
    const pt = await p.evaluate(() => window.__museum()._projectBench('B')); r.benchB = pt;
    // 先確認在別間時點不到
    await p.evaluate(() => window.__museum().goRoom('lobby')); await S(120); await S(1);
    const ptL = await p.evaluate(() => window.__museum()._projectBench('B'));
    if (ptL.inFront && ptL.x > 0 && ptL.x < vp.width && ptL.y > 0 && ptL.y < vp.height) { await p.mouse.click(ptL.x, ptL.y); await S(60); r.clickFromLobby = await pos(); }
    await p.evaluate(() => window.__museum().goRoom('B')); await S(120); await S(1);
    const pt2 = await p.evaluate(() => window.__museum()._projectBench('B'));
    pt.x = pt2.x; pt.y = pt2.y; pt.inFront = pt2.inFront;
    if (pt.inFront && pt.x > 0 && pt.x < vp.width && pt.y > 0 && pt.y < vp.height) {
      await p.mouse.click(pt.x, pt.y); await S(200); r.clickSit = await pos();
    } else r.clickSit = 'bench B not on screen';
    await p.screenshot({ path: `/tmp/shots/${name}_3_clicksit.png` });
    // 5 按鈕站起來
    r.btnState = await p.evaluate(() => ({ hidden: document.getElementById('m-sit').hidden, text: document.getElementById('m-sit').textContent }));
    if (r.btnState.hidden === false) { await p.click('#m-sit'); await S(30); r.afterButton = await pos(); }
    res[name] = { r, errs };
    await p.close();
  }
  await b.close();
  console.log(JSON.stringify(res, (k, v) => typeof v === 'number' ? +v.toFixed(2) : v, 1));
})();
