// The dealer remarks on the juice man (Mike, 2026-11-29). First borrows from him through the Credit button and checks the
// dealer says a juice man line once you're back at the table. Then, with his cut due, plays a hand for real and checks
// his message appears, the remark waits behind it and shows once it's closed. Usage: node tools/juice-dealer-test.js [picture.png]
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname;
const HOOK = "window.__bj = { get S(){ return S; }, hideSheets, render, handsThisGame, lines: () => DEALER_LINES.juice, resetJuice(){ dealerJuiceAt = 0; } };\n";
fs.writeFileSync(dir + '/jd-page.html', '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>[hidden]{display:none!important}body{margin:0}</style></head><body>' +
  fs.readFileSync(dir + '/game.html', 'utf8').replace('/* ---------- boot ---------- */', HOOK + '/* ---------- boot ---------- */') + '</body></html>');
(async () => {
  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 390, height: 797 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })).newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  await p.goto('file://' + dir + '/jd-page.html'); await p.waitForTimeout(1200);
  if (await p.isVisible('#bankStart')) await p.click('#bankStart');
  await p.evaluate(() => { const S = __bj.S; __bj.hideSheets(); Object.assign(S.settings.rules, { fence:false, warn:false, motion:false, stay:false }); __bj.render(); });
  // 1. borrowing from him through the Credit button (the Expenses screen and its button are gone)
  await p.click('#openCredit'); await p.waitForTimeout(300);
  await p.waitForTimeout(200);   // the Credit screen shows every part open (Mike, 2026-12-08)
  await p.fill('#sharkInput', '200'); await p.dispatchEvent('#sharkInput', 'input'); await p.waitForTimeout(100);
  await p.click('#sharkBorrow'); await p.waitForTimeout(1200);
  const onBorrow = await p.textContent('#dealerSayT');
  const borrowOk = await p.evaluate(t => __bj.lines().flat().includes(t) && !document.getElementById('dealerSay').hidden, onBorrow);
  // 2. his cut, after a hand
  await p.evaluate(() => { const S = __bj.S; __bj.hideSheets(); __bj.resetJuice(); document.getElementById('dealerSayT').textContent = '';
    S.shark = 500; S.sharkNext = __bj.handsThisGame() + 1; S.bet = 25; __bj.render(); });
  await p.click('#actions .betrow button:first-child');
  for (let i = 0; i < 60; i++){
    if (await p.isVisible('#fenceSheet')) break;
    const l = await p.$$eval('#actions button:not([disabled]):not(.nobet)', bs => bs.map(x => x.textContent));
    if (l.includes('Stand')) await p.click('#actions button:text-is("Stand")').catch(() => {});
    else if (l.some(x => x.startsWith('No '))) await p.click('#actions button:has-text("No ")').catch(() => {});
    await p.waitForTimeout(150);
  }
  const heading = await p.textContent('#fenceH').catch(() => '');
  await p.waitForTimeout(5000);   // longer than any remark's time: it must wait behind his message
  await p.evaluate(() => __bj.hideSheets()); await p.waitForTimeout(600);
  const shownAfter = await p.evaluate(() => !document.getElementById('dealerSay').hidden);
  // remarks take turns (2026-12-11): any remark from the hand comes first, then his, once each has been read
  await p.waitForFunction(() => __bj.lines().flat().includes(document.getElementById('dealerSayT').textContent), null, { timeout: 12000 }).catch(() => {});
  const said = await p.textContent('#dealerSayT');
  if (process.argv[2]) await p.screenshot({ path: process.argv[2] });
  const isJuice = await p.evaluate(t => __bj.lines().flat().includes(t), said);
  const out = { onBorrow, borrowOk, heading, said, isJuice, shownAfter, errors: errs };
  console.log(JSON.stringify(out));
  await b.close(); fs.unlinkSync(dir + '/jd-page.html');
  process.exit(borrowOk && heading === 'The juice man' && isJuice && shownAfter && !errs.length ? 0 : 1);
})();
