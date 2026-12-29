// A big bet out of your usual range gets a remark on how it went (Mike, 2026-11-30). Plays six $25 hands, then a $250
// hand rigged to win and another rigged to lose, and checks the dealer's remark after each comes from the right list;
// a $25 hand after that gets neither. Usage: node tools/bigswing-test.js
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname;
const HOOK = "window.__bj = { " + require('./page').SUITS + ", get S(){ return S; }, get R(){ return R; }, hideSheets, render, hush(){ dealerHush(); dealerQ = []; clearTimeout(dealerPend); } };\n";
fs.writeFileSync(dir + '/bs-page.html', '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1"><style>[hidden]{display:none!important}body{margin:0}</style></head><body>' +
  fs.readFileSync(dir + '/game.html', 'utf8').replace('/* ---------- boot ---------- */', HOOK + '/* ---------- boot ---------- */') + '</body></html>');
(async () => {
  const b = await chromium.launch(); const p = await (await b.newContext({ viewport: { width: 390, height: 797 } })).newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('file://' + dir + '/bs-page.html'); await p.waitForTimeout(1000);
  if (await p.isVisible('#bankStart')) await p.click('#bankStart');
  await p.evaluate(() => { const S = __bj.S; __bj.hideSheets(); Object.assign(S.settings.rules, { talk: 4, dealerTalk: true, warn: false, fence: false, stay: false, motion: false, insurance: false, evenMoney: false }); });
  // one hand with a set deal (c % 13 is the rank: 0 ace, 9 ten); you stand; returns the remark after the hand
  const hand = async (bet, order) => {
    await p.evaluate(([bet, order]) => { const S = __bj.S; __bj.hideSheets(); S.shoe = order.concat(Array(300).fill(1)); S.pos = 0; S.shoeDecks = S.settings.decks;
      S.talk = Object.assign(S.talk || {}, { restarted: true, streak: 0 }); S.bet = bet; S.bankroll = Math.max(S.bankroll, 1000); __bj.render();
      __bj.hush(); document.getElementById('dealerSayT').textContent = ''; }, [bet, order]);
    await p.click('#actions .betrow button:first-child');
    for (let i = 0; i < 60; i++){ await p.waitForTimeout(100);
      const l = await p.$$eval('#actions button:not([disabled]):not(.nobet)', bs => bs.map(x => x.textContent));
      if (l.includes('Stand')){ await p.click('#actions button:text-is("Stand")'); continue; }
      if (!(await p.evaluate(() => !!__bj.S.round)) && (await p.evaluate(() => __bj.R && __bj.R.phase === 'done'))) break; }
    // the result shows first, then the sparkle and chips, then the remark (2026-12-20: one thing at a time)
    await p.waitForFunction(() => __bj.R && __bj.R.banOff === true && !document.getElementById('dealerSay').hidden, null, { timeout: 10000 }).catch(() => {});
    return p.textContent('#dealerSayT');
  };
  const WIN = [9, 9, 9, 7], LOSE = [9, 9, 7, 9];   // you 20 v dealer 18; you 18 v dealer 20
  // the big-bet remark comes 9 times in 10 by design (else an ordinary one), so this check failed about 1 run in 10
  // (GitHub, 2026-12-12); pin the game's dice low so it always comes, and the check is whether the right list is used
  await p.evaluate(() => { Math.random = () => 0.01; });
  for (let i = 0; i < 6; i++) await hand(25, i % 2 ? WIN : LOSE);
  const bigWin = await hand(250, WIN);
  const bigLose = await hand(250, LOSE);
  const smallAfter = await hand(25, WIN);
  const inList = (t, k) => p.evaluate(([t, k]) => __bj.suits(t, k), [t, k]);
  const out = { bigWin, bigWinOk: await inList(bigWin, 'bigSwingWin'), bigLose, bigLoseOk: await inList(bigLose, 'bigSwingLose'),
    smallAfter, smallQuiet: !(await inList(smallAfter, 'bigSwingWin')) && !(await inList(smallAfter, 'bigSwingLose')), errors: errs };
  console.log(JSON.stringify(out));
  await b.close(); fs.unlinkSync(dir + '/bs-page.html');
  process.exit(out.bigWinOk && out.bigLoseOk && out.smallQuiet && !errs.length ? 0 : 1);
})();
