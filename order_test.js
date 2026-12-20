const { chromium } = require('/opt/npm-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const seqs = [];
  for (let run = 0; run < 4; run++) {
    const p = await b.newPage({ viewport: { width: 1000, height: 760 } });
    const errs = []; p.on('pageerror', e => errs.push(String(e)));
    await p.route(/fonts\.(googleapis|gstatic)\.com|three\.min\.js/, r => r.abort());
    await p.goto('file:///home/claude/sd3_museum/app.html');
    await p.check('#agree'); await p.click('#start');
    let n = 0;
    while (await p.$eval('#s-quiz', e => !e.classList.contains('hidden'))) { n++; await p.keyboard.press('3'); if (n > 40) break; }   // 每次都全部答「中立」
    seqs.push({ n, errs, order: await p.evaluate(() => window.__sess().asked.join(' ')) });
    await p.close();
  }
  await b.close();
  seqs.forEach((s, i) => console.log(i + 1, s.n + '題', s.errs.length ? s.errs : '', s.order));
  console.log('四次順序都不同:', new Set(seqs.map(s => s.order)).size === 4);
})();
