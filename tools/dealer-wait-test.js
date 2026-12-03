// The dealer's bubble waits while a pop-up is open (Mike, 2026-11-29): say a line, open a screen for longer than the
// line's time, close it, and the line must still be there, then go after its full time back at the table.
// Usage: node tools/dealer-wait-test.js [picture.png]
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname;
const HOOK = "window.__bj = { get S(){ return S; }, dealerSay, render, hideSheets };\n";
fs.writeFileSync(dir + '/wait-page.html', '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>[hidden]{display:none!important}body{margin:0}</style></head><body>' +
  fs.readFileSync(dir + '/game.html', 'utf8').replace('/* ---------- boot ---------- */', HOOK + '/* ---------- boot ---------- */') + '</body></html>');
(async () => {
  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 390, height: 797 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })).newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  await p.goto('file://' + dir + '/wait-page.html'); await p.waitForTimeout(1200);
  if (await p.isVisible('#bankStart')) await p.click('#bankStart');
  await p.evaluate(() => { __bj.hideSheets(); __bj.S.settings.rules.motion = false; __bj.render(); });
  const shown = () => p.evaluate(() => !document.getElementById('dealerSay').hidden);
  await p.evaluate(() => __bj.dealerSay('Nice watch. Knockoff?'));   // about 3.6 seconds
  await p.click('#openMenu'); await p.click('#openRules'); await p.waitForTimeout(6000);
  const duringPopup = await shown();
  await p.click('#rulesSheet [data-close]'); await p.waitForTimeout(1500);
  const afterClose = await shown();
  if (process.argv[2]) await p.screenshot({ path: process.argv[2] });
  await p.waitForTimeout(3500);
  const later = await shown();
  const out = { duringPopup, afterClose, goneLater: !later, errors: errs };
  console.log(JSON.stringify(out));
  await b.close(); fs.unlinkSync(dir + '/wait-page.html');
  process.exit(duringPopup && afterClose && !later && !errs.length ? 0 : 1);
})();
