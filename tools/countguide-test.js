// The Count panel: one number and a short tip, the bet a multiple of your usual bet that climbs with the count (Mike,
// 2026-12-02/03). 6-deck table, usual bet $50: nothing at 0; at +3 "Bet $200 (4x usual)"; usual $100 at +3 is $400,
// capped at the table's $250; short of chips it says so; back down "Back to $50". No risk choice in the panel. The count is a bar: 0 in the middle, +3 of the 6-deck table's 8 at 68.75%.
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
    return { knob: document.getElementById('cbarKnob').style.left, bar: document.getElementById('cbar').getAttribute('aria-label'), tc: document.getElementById('tcV').textContent, shown: !el.hidden, text: el.textContent, cls: el.className }; });
  await p.evaluate(() => { __bj.S.recent = [50, 50, 50]; __bj.render(); });
  const normal = await read();
  await p.evaluate(() => { __bj.S.pos = 104; __bj.render(); }); const high = await read();
  await p.waitForTimeout(400);
  if (process.argv[2]) await p.screenshot({ path: process.argv[2] });
  await p.evaluate(() => { __bj.S.recent = [100, 100, 100]; __bj.render(); }); const big = await read();
  await p.evaluate(() => { __bj.S.recent = [50, 50, 50]; __bj.render(); });
  await p.evaluate(() => { __bj.S.bankroll = 150; __bj.render(); }); const short = await read();
  await p.evaluate(() => { __bj.S.bankroll = 10000; __bj.render(); });
  await p.evaluate(() => { __bj.S.bet = 200; __bj.S.bankroll = 9800; __bj.render(); document.querySelector('#actions .btn.primary').click(); });
  await p.waitForTimeout(2500);
  const usualKept = await p.evaluate(() => __bj.S.recent.join(','));
  await p.evaluate(() => { const S = __bj.S; S.round = null; S.bet = 0; S.bankroll = 10000; __bj.hideSheets(); __bj.render(); });
  await p.evaluate(() => { __bj.S.shoe = Array(312).fill(7); __bj.S.pos = 104; __bj.render(); }); const back = await read();
  const box = await p.evaluate(() => document.getElementById('countBox').innerText.replace(/\s+/g, ' ').trim());
  const out = { box, usualKept, normal, high, big, short, back, errors: errs };
  console.log(JSON.stringify(out, null, 1));
  await b.close(); fs.unlinkSync(dir + '/cg2-page.html');
  const ok = !normal.shown &&
    high.tc === '+3' && high.knob === '68.75%' && high.bar === 'Count +3' && normal.knob === '50%' && high.text === '▲ Bet $200 (4× usual)' && /flash/.test(high.cls) &&
    big.text === '▲ Bet $250, table max' && short.text === '▲ Bet $150, all you have' &&
    back.shown && back.text === '▼ Back to $50' && !/Running|True|left|Careful|Steady|Bold|Risk|Count/.test(box) && usualKept === '50,50,50' && !errs.length;
  console.log(ok ? 'PASS' : 'FAIL');
  process.exit(ok ? 0 : 1);
})();
