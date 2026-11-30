// The Count panel's bet suggestion (Mike, 2026-11-30: "alert the player to thresholds where they should lower or raise
// bets based on the count"). Sets the shoe so the true count is +3 (4 × the minimum, $20 at the 6-deck table) and checks
// the panel says raise at a $5 bet, lower at $50, and plain at $20; then +0 says the minimum. Usage:
// node tools/countguide-test.js [picture.png]
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname;
const HOOK = "window.__bj = { get S(){ return S; }, hideSheets, render };\n";
fs.writeFileSync(dir + '/cg2-page.html', '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>[hidden]{display:none!important}body{margin:0}</style></head><body>' +
  fs.readFileSync(dir + '/game.html', 'utf8').replace('/* ---------- boot ---------- */', HOOK + '/* ---------- boot ---------- */') + '</body></html>');
(async () => {
  const b = await chromium.launch(); const p = await (await b.newContext({ viewport: { width: 390, height: 797 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })).newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  await p.goto('file://' + dir + '/cg2-page.html'); await p.waitForTimeout(1000);
  if (await p.isVisible('#bankStart')) await p.click('#bankStart');
  // 12 low cards gone (+12) and 92 neutral ones: 4 decks left, true count +3 (c % 13: 1 is a 2, 7 is an 8)
  const shoe = Array(12).fill(1).concat(Array(92).fill(7)).concat(Array(208).fill(7));
  await p.evaluate(shoe => { const S = __bj.S; __bj.hideSheets(); S.settings.rules.dealerTalk = false; S.shoe = shoe; S.pos = 104; S.shoeDecks = S.settings.decks; S.bet = 5; __bj.render(); }, shoe);
  await p.click('#countBtn');
  const read = () => p.evaluate(() => ({ tc: document.getElementById('tcV').textContent, text: document.getElementById('cguideV').textContent, cls: document.getElementById('cguideV').className }));
  const at5 = await read();
  if (process.argv[2]) await p.screenshot({ path: process.argv[2] });
  await p.evaluate(() => { __bj.S.bet = 50; __bj.render(); }); const at50 = await read();
  await p.evaluate(() => { __bj.S.bet = 20; __bj.render(); }); const at20 = await read();
  await p.evaluate(() => { __bj.S.pos = 0; __bj.S.bet = 5; __bj.render(); }); const fresh = await read();
  const out = { at5, at50, at20, fresh, errors: errs };
  console.log(JSON.stringify(out));
  await b.close(); fs.unlinkSync(dir + '/cg2-page.html');
  const ok = at5.tc === '+3' && /^▲ Raise your bet to \$20$/.test(at5.text) && /\bup\b/.test(at5.cls) && /^▼ Lower your bet to \$20$/.test(at50.text) && /bet \$20 \(4× the minimum\)\.$/.test(at20.text) && !/up|down/.test(at20.cls) && /bet \$5 \(the minimum\)/.test(fresh.text) && !errs.length;
  process.exit(ok ? 0 : 1);
})();
