// The dealer shuffles right after the hand that reaches the cut card, not at the next deal (Mike, 2026-12-04: "Have the
// dealer shuffle after the last hand has been played, so the player knows that a new deck is coming in and can change
// his bet"). Checks: a hand in mid-shoe shuffles nothing; the hand that reaches the cut card shows its result first, then
// the riffle, "Shuffling a fresh shoe…" and the dealer's call, with the chips locked while it happens; afterwards the
// shoe is new, the count is back to 0, the line says "Fresh shoe. Place your next bet." and the next deal does not shuffle
// again; a pop-up after that hand holds the shuffle until it is closed; Shuffle after every hand still shuffles at the deal. Usage: node tools/shuffle-after-hand-test.js [shotsdir]
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname;
const HOOK = "window.__bj = { MSG_CLEAR, get S(){ return S; }, get R(){ return R; }, get busy(){ return busy; }, render, saveLocal, hideSheets, counts, openStuff, get sheetQueue(){ return sheetQueue; }, needShuffle, get firstVisit(){ return firstVisit; } }; window.TABLES = TABLES;\n";
fs.writeFileSync(dir + '/sah-page.html', '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>[hidden]{display:none!important}body{margin:0}</style></head><body>' +
  fs.readFileSync(dir + '/game.html', 'utf8').replace('/* ---------- boot ---------- */', HOOK + '/* ---------- boot ---------- */') + '</body></html>');
const shots = process.argv[2];
const out = {}, fails = []; const check = (n, ok, got) => { out[n] = ok ? 'PASS' : got; if (!ok) fails.push(n); };
(async () => {
  const b = await chromium.launch(); const errs = [];
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: shots ? 2 : 1, isMobile: true, hasTouch: true });
  await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
  await p.goto('file://' + dir + '/sah-page.html'); await p.waitForTimeout(1200);
  if (await p.isVisible('#bankStart')) await p.click('#bankStart');
  await p.evaluate(() => {
    Object.assign(__bj.S.settings.rules, { fence: false, stay: false, warn: false, host: false });
    window.__log = []; const t0 = Date.now();
    const note = () => window.__log.push({ at: Date.now() - t0, msg: document.getElementById('msg').textContent, say: document.getElementById('dealerSay').hidden ? '' : document.getElementById('dealerSayT').textContent, busy: __bj.busy, chipsOff: [...document.querySelectorAll('#actions .chip')].every(c => c.disabled), pos: __bj.S.pos, round: !!__bj.S.round, done: !!(__bj.R && __bj.R.phase === 'done') });
    setInterval(note, 40);
    __bj.saveLocal(); __bj.render();
  });
  // one hand: a table-minimum bet, then Stand (or whatever ends it) until the chips come back
  async function hand(setup, during){
    await p.waitForFunction(() => !__bj.S.round && !__bj.busy, null, { timeout: 15000 });
    await p.evaluate(setup || (() => {}));
    await p.evaluate(() => { const S = __bj.S; __bj.hideSheets(); S.bankroll = Math.max(S.bankroll, 5000); S.bet = TABLES[S.table || 0].min; window.__log = []; __bj.render(); });
    await p.click('#actions .betrow button:first-child', { timeout: 3000 });
    await p.waitForFunction(() => __bj.S.round, null, { timeout: 8000 }).catch(() => {});   // the very first deal riffles a shoe before the round starts
    if (during) await p.evaluate(during);
    for (let i = 0; i < 300; i++){
      if (await p.evaluate(() => !__bj.S.round)) break;
      await p.evaluate(() => { if (__bj.S.round && [...document.querySelectorAll('.sheet')].some(x => !x.hidden)) __bj.hideSheets(); });
      const labels = await p.$$eval('#actions button:not([disabled]):not(.nobet)', bs => bs.map(x => x.textContent));
      const pick = labels.find(l => l === 'Stand') || labels.find(l => /^No|Decline|Take/.test(l));
      if (pick) await p.click(`#actions button:not([disabled]):text-is("${pick}")`, { timeout: 2000 }).catch(() => {});
      else await p.waitForTimeout(40);
    }
  }
  const settle = async () => { await p.waitForTimeout(300); await p.waitForFunction(() => !__bj.busy, null, { timeout: 15000 }); await p.waitForTimeout(200); };

  // 1) mid-shoe: nothing is shuffled after the hand
  await hand(() => { const S = __bj.S; if (!S.shoe) return; });
  await settle();
  await hand(() => { window.__shoe0 = __bj.S.shoe; });
  await settle();
  let r = await p.evaluate(() => ({ same: __bj.S.shoe === window.__shoe0, msg: document.getElementById('msg').textContent, shuffled: window.__log.some(x => /Shuffling/.test(x.msg)) }));
  check('midShoeNoShuffle', r.same && !r.shuffled && /Place your next bet\.$/.test(r.msg) && !/Fresh shoe/.test(r.msg), r);

  // 2) the hand that reaches the cut card: shuffled right after it
  await hand(() => { const S = __bj.S; S.pos = S.shoe.length - Math.max(20, Math.ceil(S.shoe.length * 0.25)) - 2; window.__shoe0 = S.shoe; window.__posAtDeal = S.pos; });
  // the hand is over: the result shows, then the shuffle
  await p.waitForFunction(() => window.__log.some(x => /Shuffling a fresh shoe/.test(x.msg)), null, { timeout: 12000 }).catch(() => {});
  if (shots){ await p.waitForTimeout(250); await p.screenshot({ path: shots + '/shuffle-during.png' }); }
  await settle();
  if (shots) await p.screenshot({ path: shots + '/shuffle-after.png' });
  r = await p.evaluate(() => {
    const L = window.__log, done = L.find(x => x.done && !x.round), sh = L.find(x => /Shuffling a fresh shoe/.test(x.msg));
    const dealShuffle = L.some(x => !x.done && /Shuffling/.test(x.msg));
    return { dealShuffle, resultFirst: !!(done && sh) && sh.at - done.at >= 1400, gap: done && sh ? sh.at - done.at : null,
      resultInLine: !!sh && /^You (won|lost)|^Even this hand/.test(sh.msg), sh: sh && sh.msg,
      lockedWhile: L.filter(x => /Shuffling/.test(x.msg)).every(x => x.busy && x.chipsOff),
      call: L.some(x => /Shuffle|shuffl|shoe|Fresh|deck|Cut card/i.test(x.say) && /Shuffling/.test(x.msg)),
      newShoe: __bj.S.shoe !== window.__shoe0 && __bj.S.pos === 0, count: __bj.counts().rc,
      msg: document.getElementById('msg').textContent, chipsOn: [...document.querySelectorAll('#actions .chip')].some(c => !c.disabled) };
  });
  check('notAtDeal', !r.dealShuffle, r);
  check('resultShownFirst', r.resultFirst && r.resultInLine, r);
  check('chipsLockedWhileShuffling', r.lockedWhile, r);
  check('dealerCallsIt', r.call, r);
  check('freshShoeReady', r.newShoe && r.count === 0 && /Fresh shoe\. Place your next bet\.$/.test(r.msg) && r.chipsOn, r);

  // and once the dealer's shuffle call has gone, the result box stays gone: the table is ready for a bet (Mike, 2026-12-21: "after a
  // shuffle, the outcome text reappears on the screen instead of the screen being ready for the player to place his bet")
  await p.waitForFunction(() => document.getElementById('dealerSay').hidden, null, { timeout: 15000 }).catch(() => {}); await p.waitForTimeout(1200);
  r = await p.evaluate(() => ({ sayGone: document.getElementById('dealerSay').hidden, banner: !document.getElementById('banner').hidden && document.getElementById('banner').textContent, msg: document.getElementById('msg').textContent }));
  check('noResultAfterShuffle', r.sayGone && !r.banner && /Fresh shoe\. Place your next bet\.$/.test(r.msg), r);

  // 3) the next deal does not shuffle again
  await hand(() => { window.__shoe0 = __bj.S.shoe; });
  await settle();
  r = await p.evaluate(() => ({ same: __bj.S.shoe === window.__shoe0, shuffled: window.__log.some(x => /Shuffling/.test(x.msg)), msg: document.getElementById('msg').textContent }));
  check('nextDealNoShuffle', r.same && !r.shuffled && !/Fresh shoe/.test(r.msg), r);

  // 3b) a pop-up after the cut-card hand: no shuffle behind it; it happens once the pop-up is closed
  // with the table cleared for it first, as the live game does (2026-12-15): the shuffle still comes before you bet
  await p.evaluate(() => { __bj.MSG_CLEAR.on = true; });
  await hand(() => { const S = __bj.S; S.pos = S.shoe.length - Math.max(20, Math.ceil(S.shoe.length * 0.25)) - 2; window.__shoe0 = S.shoe; }, () => { window.__popped = false; __bj.sheetQueue.push(() => { window.__popped = true; __bj.openStuff(); }); });
  await p.waitForFunction(() => window.__popped, null, { timeout: 15000 }).catch(() => {}); await p.waitForTimeout(1500);   // the result, then the sweep, then the pop-up
  r = await p.evaluate(() => ({ popped: window.__popped, dealt: __bj.S.shoe.length - __bj.S.pos < 80, open: [...document.querySelectorAll('.sheet')].some(x => !x.hidden), shuffled: window.__log.some(x => /Shuffling/.test(x.msg)), same: __bj.S.shoe === window.__shoe0 }));
  check('popupHoldsShuffle', r.popped && r.dealt && r.open && !r.shuffled && r.same, r);
  await p.evaluate(() => __bj.hideSheets());
  await p.waitForFunction(() => window.__log.some(x => x.done && /Shuffling/.test(x.msg)), null, { timeout: 8000 }).catch(() => {});
  await settle();
  r = await p.evaluate(() => ({ shuffled: window.__log.some(x => x.done && /Shuffling/.test(x.msg)), newShoe: __bj.S.shoe !== window.__shoe0 && __bj.S.pos === 0, why: { busy: __bj.busy, round: !!__bj.S.round, dead: !!__bj.S.dead, open: [...document.querySelectorAll('.sheet')].filter(x => !x.hidden).map(x => x.id), q: __bj.sheetQueue.length, phase: __bj.R && __bj.R.phase, need: __bj.needShuffle(), fv: __bj.firstVisit, decks: [__bj.S.shoeDecks, __bj.S.settings.decks], left: __bj.S.shoe.length - __bj.S.pos } }));
  check('shuffleAfterPopupCloses', r.shuffled && r.newShoe, r);

  // 4) Shuffle after every hand: still at the deal, never after the hand
  await hand(() => { __bj.S.settings.rules.csm = true; window.__shoe0 = __bj.S.shoe; });
  await settle();
  r = await p.evaluate(() => { const L = window.__log; return { atDeal: L.some(x => !x.done && /Shuffling/.test(x.msg)), after: L.some(x => x.done && /Shuffling/.test(x.msg)), changed: __bj.S.shoe !== window.__shoe0 }; });
  check('csmStillAtDeal', r.atDeal && !r.after && r.changed, r);

  out.errors = errs; out.fails = fails; console.log(JSON.stringify(out, null, 1));
  await b.close(); fs.unlinkSync(dir + '/sah-page.html');
  process.exit(fails.length || errs.length ? 1 : 0);
})();
