const { chromium } = require('/opt/npm-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  for (const [name, vp] of [['desk', { width: 1000, height: 800 }], ['phone', { width: 390, height: 800 }]]) {
    const p = await b.newPage({ viewport: vp });
    const errs = []; p.on('pageerror', e => errs.push(String(e)));
    await p.route(/fonts\.(googleapis|gstatic)\.com|cdnjs/, r => r.abort());
    await p.goto('file:///home/claude/sd3_museum/app.html');
    await p.check('#agree'); await p.click('#start');
    await p.waitForSelector('.opt');
    await p.screenshot({ path: `/tmp/quiz_${name}.png`, fullPage: true });
    console.log(name, 'overflowX:', await p.evaluate(() => document.documentElement.scrollWidth > innerWidth), errs);
    if (name === 'desk') {
      const seen = new Set(); let n = 0;
      while (await p.$eval('#s-quiz', e => !e.classList.contains('hidden')) && n++ < 40) {
        const t = await p.$eval('#story', e => e.textContent); if (!t) throw new Error('空故事');
        seen.add(await p.evaluate(() => window.__sess().asked.slice(-1)[0] || ''));
        await p.keyboard.press(String(1 + n % 5));
      }
      console.log('答了', n, '題 → 結果頁可見:', await p.$eval('#s-result', e => !e.classList.contains('hidden')));
    }
    await p.close();
  }
  await b.close();
})();
