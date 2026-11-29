// The dealer remarks when the juice man comes (Mike, 2026-11-29). Owes the juice man with his cut due, plays a hand
// for real, and checks: his message appears, the dealer's remark waits behind it, shows once it's closed, and is one
// of the juice man lines. Usage: node tools/juice-dealer-test.js [picture.png]
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname;
const HOOK = "window.__bj = { get S(){ return S; }, hideSheets, render, handsThisGame, lines: () => DEALER_LINES.juice };\n";
fs.writeFileSync(dir + '/jd-page.html', '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>[hidden]{display:none!important}body{margin:0}</style></head><body>' +
  fs.readFileSync(dir + '/game.html', 'utf8').replace('/* ---------- boot ---------- */', HOOK + '/* ---------- boot ---------- */') + '</body></html>');
(async () => {
  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 390, height: 797 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })).newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  await p.goto('file://' + dir + '/jd-page.html'); await p.waitForTimeout(1200);
  if (await p.isVisible('#bankStart')) await p.click('#bankStart');
  await p.evaluate(() => { const S = __bj.S; __bj.hideSheets(); Object.assign(S.settings.rules, { fence:false, warn:false, motion:false, stay:false });
    S.shark = 500; S.sharkNext = __bj.handsThisGame() + 1; S.bet = 5; __bj.render(); });
  await p.click('#actions button:has-text("Deal")');
  for (let i = 0; i < 60; i++){
    if (await p.isVisible('#fenceSheet')) break;
    const l = await p.$$eval('#actions button:not([disabled])', bs => bs.map(x => x.textContent));
    if (l.includes('Stand')) await p.click('#actions button:text-is("Stand")').catch(() => {});
    else if (l.some(x => x.startsWith('No '))) await p.click('#actions button:has-text("No ")').catch(() => {});
    await p.waitForTimeout(150);
  }
  const heading = await p.textContent('#fenceH').catch(() => '');
  await p.waitForTimeout(5000);   // longer than any remark's time: it must wait behind his message
  const said = await p.textContent('#dealerSayT');
  await p.evaluate(() => __bj.hideSheets()); await p.waitForTimeout(600);
  const shownAfter = await p.evaluate(() => !document.getElementById('dealerSay').hidden);
  if (process.argv[2]) await p.screenshot({ path: process.argv[2] });
  const isJuice = await p.evaluate(t => __bj.lines().flat().includes(t), said);
  const out = { heading, said, isJuice, shownAfter, errors: errs };
  console.log(JSON.stringify(out));
  await b.close(); fs.unlinkSync(dir + '/jd-page.html');
  process.exit(heading === 'The juice man' && isJuice && shownAfter && !errs.length ? 0 : 1);
})();
