// The Count panel's bet suggestion, sized from your chips (Mike, 2026-12-02: "as optimal as possible given the player's
// chips"): half the Kelly bet once the count gives you the edge, else nothing; when the count falls back it flashes the
// table minimum once. At the 6-deck table with the default rules, $10,000 in chips: nothing at 0, "bet $40" at +3, then
// "back down: bet $5, the minimum". The bet follows the chips: $1,000 at +3 is the minimum, still marked as your edge,
// $50,000 is $200, $100,000 is capped at the table's $250.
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
  await p.evaluate(shoe => { const S = __bj.S; __bj.hideSheets(); S.settings.rules.dealerTalk = false; S.table = 0; S.settings.decks = 6; S.bankroll = 10000;
    S.shoe = shoe; S.pos = 0; S.shoeDecks = 6; S.bet = 0; __bj.render(); }, shoe);
  await p.click('#countBtn');
  const read = () => p.evaluate(() => { const el = document.getElementById('cguideV');
    return { tc: document.getElementById('tcV').textContent, shown: !el.hidden, text: el.textContent, cls: el.className }; });
  const normal = await read();
  await p.evaluate(() => { __bj.S.pos = 104; __bj.render(); }); const high = await read();
  await p.waitForTimeout(400);
  if (process.argv[2]) await p.screenshot({ path: process.argv[2] });
  const byChips = {};
  for (const c of [1000, 50000, 100000]){ await p.evaluate(c => { __bj.S.bankroll = c; __bj.render(); }, c); byChips[c] = await read(); }
  await p.evaluate(() => { __bj.S.bankroll = 10000; __bj.render(); });
  await p.evaluate(() => { __bj.S.shoe = Array(312).fill(7); __bj.S.pos = 104; __bj.render(); }); const back = await read();
  const out = { normal, high, byChips, back, errors: errs };
  console.log(JSON.stringify(out));
  await b.close(); fs.unlinkSync(dir + '/cg2-page.html');
  const ok = !normal.shown && high.tc === '+3' && high.shown && high.text === '▲ Count +3, your edge: bet $40' && /flash/.test(high.cls) &&
    byChips[1000].text === '▲ Count +3, your edge: bet $5' && byChips[50000].text === '▲ Count +3, your edge: bet $200' && byChips[100000].text === '▲ Count +3, your edge: bet $250' &&
    back.shown && back.text === '▼ Count back down: bet $5, the minimum' && !errs.length;
  process.exit(ok ? 0 : 1);
})();
