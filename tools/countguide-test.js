// The Count panel's bet suggestion (Mike, 2026-11-30): it counts up from your usual bet (the middle of your last 10)
// and only appears, flashing, when the true count is +2 or more; when the count falls back it flashes your usual bet
// once. With a usual bet of $20: nothing at a count of 0, "Count +3: bet $80" at +3 (4 x $20), then "back down: bet $20".
// Usage: node tools/countguide-test.js [picture.png]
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
  const shoe = Array(12).fill(1).concat(Array(300).fill(7));
  await p.evaluate(shoe => { const S = __bj.S; __bj.hideSheets(); S.settings.rules.dealerTalk = false; S.recent = [20, 20, 25, 20, 20, 80, 20, 20, 15, 20];
    S.shoe = shoe; S.pos = 0; S.shoeDecks = S.settings.decks; S.bet = 20; __bj.render(); }, shoe);
  await p.click('#countBtn');
  const read = () => p.evaluate(() => { const el = document.getElementById('cguideV');
    return { tc: document.getElementById('tcV').textContent, shown: !el.hidden, text: el.textContent, cls: el.className }; });
  const normal = await read();
  await p.evaluate(() => { __bj.S.pos = 104; __bj.render(); }); const high = await read();
  await p.waitForTimeout(400);
  if (process.argv[2]) await p.screenshot({ path: process.argv[2] });
  await p.evaluate(() => { __bj.S.shoe = Array(312).fill(7); __bj.S.pos = 104; __bj.render(); }); const back = await read();
  const out = { normal, high, back, errors: errs };
  console.log(JSON.stringify(out));
  await b.close(); fs.unlinkSync(dir + '/cg2-page.html');
  const ok = !normal.shown && high.tc === '+3' && high.shown && high.text === '▲ Count +3: bet $80' && /flash/.test(high.cls) &&
    back.shown && back.text === '▼ Count back down: bet $20' && !errs.length;
  process.exit(ok ? 0 : 1);
})();
