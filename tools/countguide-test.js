// The Count panel's bet suggestion, a multiple of your usual bet that climbs with the count, on the scale you choose
// (Mike, 2026-12-02: "a scale of how much the player should risk", then "Add the Careful, Steady, Bold setting too").
// 6-deck table, usual bet $50: nothing at 0; at +3 Steady says $200 (4x), Careful $100 (2x), Bold $250 (6x would be
// $300, the table's maximum); short of chips it says so; back down says "back to your usual $50". The choice is shown
// in words (a tick) as well as filled, and is kept.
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
  await p.evaluate(() => { __bj.S.recent = [50, 50, 50]; __bj.render(); });
  const normal = await read();
  const tap = k => p.click('#criskRow [data-risk="' + k + '"]');
  const risk = () => p.evaluate(() => [...document.querySelectorAll('#criskRow [data-risk]')].map(b => b.textContent + '=' + b.getAttribute('aria-pressed')).join(' ') + ' | saved ' + __bj.S.settings.risk);
  const startRisk = await risk();
  await p.evaluate(() => { __bj.S.pos = 104; __bj.render(); }); const high = await read();
  await p.waitForTimeout(400);
  if (process.argv[2]) await p.screenshot({ path: process.argv[2] });
  await tap('careful'); const careful = await read(); const carefulRisk = await risk();
  await tap('bold'); const bold = await read();
  await tap('steady'); await p.evaluate(() => { __bj.S.bankroll = 150; __bj.render(); }); const short = await read();
  await p.evaluate(() => { __bj.S.bankroll = 10000; __bj.render(); });
  await p.evaluate(() => { __bj.S.bet = 200; __bj.S.bankroll = 9800; __bj.render(); document.querySelector('#actions .btn.primary').click(); });
  await p.waitForTimeout(2500);
  const usualKept = await p.evaluate(() => __bj.S.recent.join(','));
  await p.evaluate(() => { const S = __bj.S; S.round = null; S.bet = 0; S.bankroll = 10000; __bj.hideSheets(); __bj.render(); });
  await p.evaluate(() => { __bj.S.shoe = Array(312).fill(7); __bj.S.pos = 104; __bj.render(); }); const back = await read();
  const box = await p.evaluate(() => document.getElementById('countBox').innerText.replace(/\s+/g, ' ').trim());
  const out = { box, usualKept, normal, startRisk, high, careful, carefulRisk, bold, short, back, errors: errs };
  console.log(JSON.stringify(out, null, 1));
  await b.close(); fs.unlinkSync(dir + '/cg2-page.html');
  const ok = !normal.shown && /✓ Steady=true/.test(startRisk) && /Careful=false/.test(startRisk) && !/up to/.test(startRisk) &&
    high.tc === '+3' && high.text === '▲ Bet $200 (4× usual)' && /flash/.test(high.cls) &&
    careful.text === '▲ Bet $100 (2× usual)' && /✓ Careful=true/.test(carefulRisk) && /saved careful/.test(carefulRisk) &&
    bold.text === '▲ Bet $250, table max' && short.text === '▲ Bet $150, all you have' &&
    back.shown && back.text === '▼ Back to $50' && !/Running|True|left/.test(box) && usualKept === '50,50,50' && !errs.length;
  console.log(ok ? 'PASS' : 'FAIL');
  process.exit(ok ? 0 : 1);
})();
