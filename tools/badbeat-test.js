// The dealer's bad-beat and comeback remarks (Mike, 2026-11-29 and 11-30): you stand on 18 or better, the dealer starts on 16 or less and
// draws past you. Sets up finished hands and checks the remark comes for a bad beat and not for ordinary losses.
// Out of 80 tries each at Sometimes; since 2026-12-23 he speaks about 7 times in 10 for a lost 20 and 3 in 10 for an 18, a comeback 3 or 4 in 10.
// Usage: node tools/badbeat-test.js
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname;
const HOOK = "window.__bj = { " + require('./page').SUITS + ", get S(){ return S; }, setR(x){ R = x; }, dealerAfterHand, hideSheets, render, hush(){ dealerHush(); dealerQ = []; clearTimeout(dealerPend); } };\n";
fs.writeFileSync(dir + '/bb-page.html', '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1"><style>[hidden]{display:none!important}body{margin:0}</style></head><body>' +
  fs.readFileSync(dir + '/game.html', 'utf8').replace('/* ---------- boot ---------- */', HOOK + '/* ---------- boot ---------- */') + '</body></html>');
(async () => {
  const b = await chromium.launch(); const p = await (await b.newContext({ viewport: { width: 390, height: 797 } })).newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('file://' + dir + '/bb-page.html'); await p.waitForTimeout(1000);
  if (await p.isVisible('#bankStart')) await p.click('#bankStart');
  // cards: c % 13 is the rank (0 ace, 9 ten, 12 king)
  const run = (player, dealer, key = 'badBeat', result = 'lose', net = -5) => p.evaluate(([pl, dl, key, result, net]) => {
    __bj.hideSheets(); __bj.hush(); document.getElementById('dealerSayT').textContent = '';
    __bj.S.talk = Object.assign(__bj.S.talk || {}, { streak: 0 });
    __bj.setR({ hands: [{ cards: pl.map(c => ({ c })), bet: 5, ret: 0, r: result }], dealer: dl.map(c => ({ c })), phase: 'done', net });
    __bj.dealerAfterHand();
    const t = document.getElementById('dealerSayT').textContent;
    return { said: t, isBadBeat: __bj.suits(t, key) };
  }, [player, dealer, key, result, net]);
  const tries = async (player, dealer, key, result, net) => { let hits = 0; for (let i = 0; i < 80; i++) if ((await run(player, dealer, key, result, net)).isBadBeat) hits++; return hits; };
  const beat20 = await tries([9, 12], [5, 9, 4]);      // you 20; dealer 6+10 = 16, draws a 5 to 21
  const beat18 = await tries([7, 9], [3, 4, 5, 3]);    // you 18; dealer 4+5, draws 6 then 4 = 19
  const no17 = await tries([7, 9], [9, 7]);            // you 18; dealer stood on 10+8: no draw, no bad beat
  const noWeak = await tries([9, 4], [5, 9, 4]);       // you 15; dealer draws to 21: not a strong hand
  // comebacks (2026-11-30): the dealer draws 2+ cards from 16 or less to beat a weak hand; you do the same to win
  const dealerBack = await tries([9, 4], [3, 4, 2, 6], 'dealerComeback');          // you 15; dealer 4+5, then 3 and 7 = 19
  const dealerOneCard = await tries([9, 4], [3, 9, 4], 'dealerComeback');          // dealer 4+10 draws one 5 = 19: not "lots of cards"
  const youBack = await tries([9, 1, 2, 3], [9, 7], 'playerComeback', 'win', 5);   // you 10+2, then 3 and 4 = 19; dealer 18
  const youThree = await tries([9, 1, 6], [9, 7], 'playerComeback', 'win', 5);     // you 12 draws one 7 = 19: not a comeback
  const out = { beat20, beat18, no17, noWeak, dealerBack, dealerOneCard, youBack, youThree, errors: errs };
  console.log(JSON.stringify(out));
  await b.close(); fs.unlinkSync(dir + '/bb-page.html');
  process.exit(beat20 >= 35 && beat18 >= 8 && beat20 > beat18 && no17 === 0 && noWeak === 0 && dealerBack >= 8 && dealerOneCard === 0 && youBack >= 12 && youThree === 0 && !errs.length ? 0 : 1);
})();
