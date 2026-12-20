const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const fs = require('fs');
const THREE = fs.readFileSync('/tmp/three/package/build/three.min.js', 'utf8');
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const p = await b.newPage({ viewport: { width: 1000, height: 800 } });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await p.route(/three\.min\.js/, r => r.fulfill({ contentType: 'application/javascript', body: THREE }));
  await p.goto('file:///home/claude/sd3_museum/app.html');
  await p.check('#agree'); await p.click('#start');
  const st = async () => ({ story: (await p.textContent('#story')).slice(0, 12), cnt: await p.textContent('#count'), dis: await p.$eval('#backbtn', e => e.disabled), details: await p.$$('.orig').then(a => a.length) });
  const out = {};
  out.q1 = await st();
  await p.keyboard.press('2'); const s2 = await st();
  await p.keyboard.press('4'); const s3 = await st();
  await p.keyboard.press('Backspace'); const b1 = await st();   // should be q2 again
  const sel = await p.$$eval('#opts .opt', es => es.map(e => e.style.borderColor));
  await p.click('#backbtn'); const b2 = await st();             // q1 again
  const sel1 = await p.$$eval('#opts .opt', es => es.map(e => e.style.borderColor));
  await p.keyboard.press('Backspace'); const b3 = await st();             // no-op at q1
  Object.assign(out, { s2, s3, b1, sel, b2, sel1, b3 });
  // sanity: same item shown after back as originally
  out.sameQ2 = (s2.story === b1.story); out.sameQ1 = (out.q1.story === b2.story);
  // answer to the end, then compare to straight-through with same answers
  let n = 0;
  await p.keyboard.press('3');
  while (await p.$eval('#s-quiz', e => !e.classList.contains('hidden'))) { n++; await p.keyboard.press('3'); if (n > 40) break; }
  out.finished = await p.$eval('#s-result', e => !e.classList.contains('hidden'));
  out.errs = errs;
  console.log(JSON.stringify(out, null, 1));
  await p.goto('file:///home/claude/sd3_museum/app.html');
  await p.check('#agree'); await p.click('#start'); await p.screenshot({ path: '/tmp/shots/back_quiz.png' });
  await b.close();
})();
