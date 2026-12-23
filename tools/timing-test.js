// A remark about your move comes as you make it, not after the hand (Mike, 2026-11-30: a line about drawing cards
// showed up after the cards were drawn). Deals a fixed hand (you 14, dealer 10 up), taps Stand, and checks the
// dealer's "standing" remark is on screen while the dealer is still drawing. Also checks a pair of aces gets its
// remark as the cards land. Usage: node tools/timing-test.js
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname;
const HOOK = "window.__bj = { " + require('./page').SUITS + ", get S(){ return S; }, get R(){ return R; }, hideSheets, render, hush(){ dealerHush(); dealerQ = []; clearTimeout(dealerPend); } };\n";
fs.writeFileSync(dir + '/tm-page.html', '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1"><style>[hidden]{display:none!important}body{margin:0}</style></head><body>' +
  fs.readFileSync(dir + '/game.html', 'utf8').replace('/* ---------- boot ---------- */', HOOK + '/* ---------- boot ---------- */') + '</body></html>');
(async () => {
  const b = await chromium.launch(); const p = await (await b.newContext({ viewport: { width: 390, height: 797 } })).newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('file://' + dir + '/tm-page.html'); await p.waitForTimeout(1000);
  if (await p.isVisible('#bankStart')) await p.click('#bankStart');
  // a shoe with the cards in a set order (c % 13 is the rank: 0 ace, 9 ten); dealing goes you, dealer, you, dealer
  const rig = order => p.evaluate(order => { const S = __bj.S; __bj.hideSheets();
    Object.assign(S.settings.rules, { talk: 4, dealerTalk: true, warn: false, fence: false, stay: false, motion: true, insurance: false, evenMoney: false });
    const fill = Array(300).fill(1); S.shoe = order.concat(fill); S.pos = 0; S.shoeDecks = S.settings.decks;
    S.talk = Object.assign(S.talk || {}, { restarted: true, streak: 0, quiet: 0 }); S.bet = 25; S.lastBet = 25; __bj.render(); }, order);
  // 1. stand on 14 against a 10: the remark must show while the dealer is still playing
  await rig([9, 9, 3, 5, 9]);   // you 10+4 = 14; dealer 10 up, 6 down, then draws a 10
  await p.click('#actions button:has-text("Deal")'); await p.waitForTimeout(2600);
  await p.click('#actions button:text-is("Stand")');
  let during = null;
  for (let i = 0; i < 40; i++){ await p.waitForTimeout(100);
    const st = await p.evaluate(() => ({ t: document.getElementById('dealerSayT').textContent, shown: !document.getElementById('dealerSay').hidden, phase: __bj.R && __bj.R.phase }));
    if (st.shown && st.t && st.phase !== 'done'){ during = st; break; } }
  const timidOk = !!during && await p.evaluate(t => __bj.suits(t, 'timid'), during.t);
  await p.waitForFunction(() => __bj.R && __bj.R.talked, null, { timeout: 15000 }).catch(() => {}); await p.waitForTimeout(2500);
  // 2. a pair of aces: the remark comes as they land
  await rig([0, 9, 13, 7]);   // you A + A; dealer 10 up, 8 down
  await p.evaluate(() => { __bj.hush(); document.getElementById('dealerSayT').textContent = ''; });   // hand 1's own remark (the dealer busting from a ten) may still be waiting its turn
  await p.click('#actions button:has-text("Deal")');
  let aces = null;
  for (let i = 0; i < 40; i++){ await p.waitForTimeout(100);
    const st = await p.evaluate(() => ({ t: document.getElementById('dealerSayT').textContent, phase: __bj.R && __bj.R.phase }));
    if (st.t){ aces = st; break; } }
  const acesOk = !!aces && aces.phase !== 'done' && await p.evaluate(t => __bj.suits(t, 'aces'), aces.t);
  const out = { standRemark: during, timidOk, acesRemark: aces, acesOk, errors: errs };
  console.log(JSON.stringify(out));
  await b.close(); fs.unlinkSync(dir + '/tm-page.html');
  process.exit(timidOk && acesOk && !errs.length ? 0 : 1);
})();
