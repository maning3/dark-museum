const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const fs = require('fs');
const THREE = fs.readFileSync('/tmp/three/package/build/three.min.js', 'utf8');
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1200, height: 760 } });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await p.route(/three\.min\.js/, r => r.fulfill({ contentType: 'application/javascript', body: THREE }));
  await p.goto('file:///home/claude/sd3_museum/app.html');
  await p.check('#agree'); await p.click('#start');
  let n = 0;
  while (await p.$eval('#s-quiz', e => !e.classList.contains('hidden'))) { n++; await p.keyboard.press(String(1 + ((n * 7) % 5))); if (n > 40) break; }
  await p.click('#enter');
  await p.waitForFunction(() => window.__museum() && window.__museum().webgl, null, { timeout: 15000 });
  await p.waitForTimeout(2500);
  await p.evaluate(() => window.__museum().pause());        // 停掉自動迴圈，只用手動步進，結果才可重現
  const pos = () => p.evaluate(() => window.__museum()._pos());
  const hold = async (key, steps) => { await p.keyboard.down(key); await p.evaluate(s => window.__museum()._step(0.05, s), steps); await p.keyboard.up(key); };
  const r = {};
  r.start = await pos();
  await hold('ArrowUp', 40);   r.afterUp40 = await pos();      // 8 秒*… 前進 6.8，應穿過 A 門進入展室
  await hold('ArrowUp', 100);  r.afterUp140 = await pos();     // 應被展室中央的長椅擋住
  await hold('ArrowRight', 30); r.strafeRight = await pos();   // 平移後繞過長椅
  await hold('ArrowUp', 100);  r.pastBench = await pos();      // 繞過去後走到遠牆（z 不小於 -17.5）
  await hold('ArrowDown', 200); r.backToLobbySide = await pos();
  // 轉向
  const y0 = (await pos()).yaw; await hold('q', 10); r.turned = (await pos()).yaw - y0;
  // 數字鍵 1 回大廳（飛行，需多步）
  await p.keyboard.press('1'); await p.evaluate(() => window.__museum()._step(0.05, 80)); r.key1 = await pos();
  // 大廳撞牆：往前 20 步（避開門線），再向右平移很久
  await hold('ArrowUp', 5);  await p.keyboard.press('3');
  await p.evaluate(() => window.__museum()._step(0.05, 200)); r.key3 = await pos();
  const res = { r, errs };
  console.log(JSON.stringify(res, (k, v) => typeof v === 'number' ? +v.toFixed(2) : v, 1));
  await b.close();
})();
