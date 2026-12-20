const { chromium } = require('/opt/npm-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const log = [];
  for (const [name, vp] of [['desktop', { width: 1100, height: 800 }], ['phone', { width: 390, height: 780 }]]) {
    const p = await b.newPage({ viewport: vp });
    const errs = [];
    p.on('pageerror', e => errs.push(String(e)));
    p.on('console', m => { if (m.type() === 'error' && !/fonts\.g|ERR_|Failed to load resource/.test(m.text())) errs.push(m.text()); });
    await p.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
    await p.goto('file:///home/claude/sd3_museum/quiz.html');
    const startDisabled = await p.$eval('#start', e => e.disabled);
    if (name === 'desktop') await p.screenshot({ path: '/tmp/shots/intro_desktop.png' });
    await p.check('#agree');
    await p.click('#start');
    // 以固定答題模式作答：交替 4 / 2 / 3，第 5 題跳過
    let n = 0;
    while (await p.$eval('#s-quiz', e => !e.classList.contains('hidden'))) {
      n++;
      if (n === 1 && name === 'desktop') await p.screenshot({ path: '/tmp/shots/q1_desktop.png' });
      if (n === 1 && name === 'phone') await p.screenshot({ path: '/tmp/shots/q1_phone.png' });
      if (n === 5) await p.click('#skipbtn');
      else if (n % 2) await p.keyboard.press(String(2 + (n % 3)));
      else await p.click('.opt:nth-child(' + (1 + (n % 5)) + ')');
      if (n > 40) break;
    }
    const res = await p.evaluate(() => window.__result);
    await p.screenshot({ path: `/tmp/shots/result_${name}.png`, fullPage: true });
    const overflow = await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    const bands = await p.$$eval('.dim .rm', els => els.map(e => e.textContent));
    log.push({ name, startDisabledBeforeAgree: startDisabled, questions: n, overflow, errs, bands, res });
    await p.close();
  }
  await b.close();
  console.log(JSON.stringify(log, null, 1));
})();
