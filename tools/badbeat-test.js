// The dealer's bad-beat remark (Mike, 2026-11-29): you stand on 18 or better, the dealer starts on 16 or less and
// draws past you. Sets up finished hands and checks the remark comes for a bad beat and not for ordinary losses.
// Usage: node tools/badbeat-test.js
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname;
const HOOK = "window.__bj = { get S(){ return S; }, setR(x){ R = x; }, dealerAfterHand, hideSheets, render, beats: () => DEALER_LINES.badBeat };\n";
fs.writeFileSync(dir + '/bb-page.html', '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1"><style>[hidden]{display:none!important}body{margin:0}</style></head><body>' +
  fs.readFileSync(dir + '/game.html', 'utf8').replace('/* ---------- boot ---------- */', HOOK + '/* ---------- boot ---------- */') + '</body></html>');
(async () => {
  const b = await chromium.launch(); const p = await (await b.newContext({ viewport: { width: 390, height: 797 } })).newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('file://' + dir + '/bb-page.html'); await p.waitForTimeout(1000);
  if (await p.isVisible('#bankStart')) await p.click('#bankStart');
  // cards: c % 13 is the rank (0 ace, 9 ten, 12 king)
  const run = (player, dealer) => p.evaluate(([pl, dl]) => {
    __bj.hideSheets(); document.getElementById('dealerSayT').textContent = '';
    __bj.setR({ hands: [{ cards: pl.map(c => ({ c })), bet: 5, ret: 0, r: 'lose' }], dealer: dl.map(c => ({ c })), phase: 'done', net: -5 });
    __bj.dealerAfterHand();
    const t = document.getElementById('dealerSayT').textContent, all = __bj.beats().flat();
    return { said: t, isBadBeat: all.includes(t) };
  }, [player, dealer]);
  const tries = async (player, dealer) => { let hits = 0; for (let i = 0; i < 20; i++) if ((await run(player, dealer)).isBadBeat) hits++; return hits; };
  const beat20 = await tries([9, 12], [5, 9, 4]);      // you 20; dealer 6+10 = 16, draws a 5 to 21
  const beat18 = await tries([7, 9], [3, 4, 5, 3]);    // you 18; dealer 4+5, draws 6 then 4 = 19
  const no17 = await tries([7, 9], [9, 7]);            // you 18; dealer stood on 10+8: no draw, no bad beat
  const noWeak = await tries([9, 4], [5, 9, 4]);       // you 15; dealer draws to 21: not a strong hand
  const out = { beat20, beat18, no17, noWeak, errors: errs };
  console.log(JSON.stringify(out));
  await b.close(); fs.unlinkSync(dir + '/bb-page.html');
  process.exit(beat20 >= 15 && beat18 >= 15 && no17 === 0 && noWeak === 0 && !errs.length ? 0 : 1);
})();
