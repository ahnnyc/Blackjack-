// Anti-cheat for the save (Mike, 2026-12-08: "yes to fix", "Do all"; brought up to date 2026-12-26): the save holds no upcoming card order and no
// face-down card, is scrambled, and a hand-edited save is refused. Usage: node tools/anticheat-test.js
const { chromium } = require('playwright'); 
const HOOK = "window.__bj = { get S(){ return S; }, get R(){ return R; }, unseal, sealStr, showCards, hideCards, rk, cv, counts };\n";
const URL = require('./page')('ac-page.html', { hook: HOOK, rules: { fence: false, warn: false }, cover: true, autoClose: true });
(async () => {
  const b = await chromium.launch(); const out = {}, fails = [], errs = [];
  const check = (n, ok, got) => { out[n] = got; if (!ok) fails.push(n); };
  const mkCtx = () => b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
  const watch = p => { p.on('pageerror', e => errs.push(e.message)); };
  let ctx = await mkCtx(); await ctx.route(/fonts/, r => r.abort());
  let p = await ctx.newPage(); watch(p);
  await p.goto(URL); await p.waitForTimeout(1500); if (await p.isVisible('#bankStart')) await p.click('#bankStart'); await p.waitForTimeout(500);
  const play = async page => {   // bet the smallest chip, deal, then stand until the hand is over
    for (let i = 0; i < 80; i++){
      const labels = await page.$$eval('#actions button:not([disabled]):not(.nobet)', bs => bs.map(x => x.textContent));
      if (labels.some(l => /^(Deal|Repeat last bet|Place your bet|Bet at least)/.test(l))){ if (await page.evaluate(() => __bj.S.bet > 0)) { await page.click('#actions .betrow button:first-child'); await page.waitForTimeout(400); continue; } }
      if (labels.some(l => /^(5|25|100|500|1K)$/.test(l))){ await page.click('#actions .chip:not([disabled])'); await page.waitForTimeout(150); continue; }
      if (labels.includes('Stand')){ await page.click('#actions button:text-is("Stand")'); await page.waitForTimeout(400); continue; }
      if (labels.some(l => /^No/.test(l))){ await page.click('#actions button:has-text("No")'); await page.waitForTimeout(300); continue; }
      if (await page.evaluate(() => !__bj.S.round && __bj.R && __bj.R.phase === 'done')) return;
      await page.waitForTimeout(200);
    }
  };
  const hideSheets = page => page.evaluate(() => document.querySelectorAll('.sheet:not([hidden]) button').forEach(x => { if (/Play|OK|Got it|Close/.test(x.textContent)) x.click(); }));

  // 1. a hand in play: the save holds no card order and no face-down card
  // (a blackjack ends the hand before it can be looked at, about 1 deal in 10, so then deal another; 2026-12-27)
  for (let deal = 0, inPlay = false; deal < 8 && !inPlay; deal++){
    for (let i = 0; i < 6; i++){
      const labels = await p.$$eval('#actions button:not([disabled]):not(.nobet)', bs => bs.map(x => x.textContent));
      if (labels.some(l => /^(5|25|100|500|1K)$/.test(l)) && await p.evaluate(() => __bj.S.bet === 0)){ await p.click('#actions .chip:not([disabled])'); await p.waitForTimeout(200); }
      else if (labels.some(l => /^(Deal|Repeat last bet|Place your bet|Bet at least)/.test(l))){ await p.click('#actions .betrow button:first-child'); break; }
      else await p.waitForTimeout(300);
    }
    await p.waitForFunction(() => __bj.S.round && __bj.R.dealer.length === 2 && __bj.R.phase !== 'deal', null, { timeout: 15000 }).catch(() => {});
    inPlay = await p.evaluate(() => !!(__bj.S.round && __bj.R.hole && __bj.R.phase !== 'deal')); if (!inPlay) await p.waitForTimeout(2500);
  }
  await p.evaluate(() => { __bj.S.updatedAt = Date.now(); });
  await p.evaluate(() => { localStorage.setItem('cg.state.v3', __bj.sealStr(__bj.S)); });   // what saveLocal writes
  const mid = await p.evaluate(() => {
    const raw = localStorage.getItem('cg.state.v3'), s = __bj.unseal(raw), S = __bj.S;
    const tail = s.shoe.slice(s.pos), live = S.shoe.slice(S.pos);
    const sorted = a => a.slice().sort((x, y) => x - y).join(',');
    const liveHole = __bj.R.hole ? __bj.R.dealer[1].c : null;
    return { scrambled: raw.startsWith('VW1.') && !/"bankroll"|"shoe"/.test(raw), hole: __bj.R.hole, savedHole: s.round.dealer[1].c,
      tailSorted: tail.join(',') === sorted(tail), liveShuffled: live.join(',') !== sorted(live),
      sameCards: sorted(s.shoe) === sorted(S.shoe), sameLeft: s.shoe.length - s.pos === live.length + (liveHole !== null ? 1 : 0),
      bankroll: s.bankroll === S.bankroll };
  });
  check('saveScrambled', mid.scrambled, mid.scrambled);
  check('faceDownCardNotSaved', mid.hole && mid.savedHole === -1, [mid.hole, mid.savedHole]);
  check('upcomingCardsNotInOrder', mid.tailSorted && mid.liveShuffled, [mid.tailSorted, mid.liveShuffled]);
  check('sameCardsKept', mid.sameCards && mid.sameLeft && mid.bankroll, mid);

  // 2. reopening mid-hand: the face-down card is dealt again, the hand carries on, the count is unchanged
  const countBefore = await p.evaluate(() => __bj.counts().rc);
  const p2 = await ctx.newPage(); watch(p2); await p.close();
  await p2.goto(URL); await p2.waitForTimeout(2500);
  const resumed = await p2.evaluate(() => ({ round: !!__bj.S.round, hole: __bj.R && __bj.R.dealer[1] && __bj.R.dealer[1].c, shoeLen: __bj.S.shoe.length, rc: __bj.counts().rc }));
  check('resumeMidHand', resumed.round && resumed.hole >= 0 && resumed.hole < 52, resumed);
  check('countUnchanged', resumed.rc === countBefore, [countBefore, resumed.rc]);
  await hideSheets(p2); await p2.waitForTimeout(400); await play(p2); await p2.waitForTimeout(1200);
  p = p2;

  // 3. after the dealer has checked for blackjack, the face-down card dealt again is never a blackjack
  const peek = await p.evaluate(() => {
    let bj = 0, freeTens = 0;
    for (let i = 0; i < 400; i++){
      const shoe = []; for (let c = 0; c < 52; c++) shoe.push(c);
      const mk = done => ({ v:2, pos:0, shoe:shoe.slice(), round:{ hole:true, peekDone:done, dealer:[{ c:0, id:1 }, { c:-1, id:2 }], hands:[] } });
      const a = __bj.showCards(mk(true)); if (__bj.cv(a.round.dealer[1].c) === 10) bj++;
      const f = __bj.showCards(mk(false)); if (__bj.cv(f.round.dealer[1].c) === 10) freeTens++;
    }
    return { bj, freeTens };
  });
  check('noBlackjackAfterCheck', peek.bj === 0 && peek.freeTens > 50, peek);

  // 4. editing the chips by hand: the edit is refused and the real chips come back from the other copy
  await p.evaluate(() => { __bj.S.updatedAt = Date.now(); localStorage.setItem('cg.state.v3', __bj.sealStr(__bj.S)); });
  const real = await p.evaluate(() => __bj.S.bankroll);
  await p.waitForTimeout(800);
  const edits = {
    plain: () => { const s = JSON.parse(JSON.stringify(__bj.S)); s.bankroll = 987654321; s.updatedAt = Date.now() + 1e9; localStorage.setItem('cg.state.v3', JSON.stringify(s)); },
    resealed: () => { const raw = localStorage.getItem('cg.state.v3'); const [tag, nonce, b64, sum] = raw.split('.'); const s = __bj.unseal(raw); s.bankroll = 987654321; s.updatedAt = Date.now() + 1e9;
      const fresh = __bj.sealStr(s).split('.'); localStorage.setItem('cg.state.v3', [tag, fresh[1], fresh[2], sum].join('.')); },   // scrambled again but the check number left as it was
    garbled: () => { const raw = localStorage.getItem('cg.state.v3'); const i = Math.floor(raw.length / 2); localStorage.setItem('cg.state.v3', raw.slice(0, i) + (raw[i] === 'A' ? 'B' : 'A') + raw.slice(i + 1)); },
  };
  for (const [name, fn] of Object.entries(edits)){
    await p.evaluate(fn);
    const pn = await ctx.newPage(); watch(pn); await p.close(); p = pn;
    await p.goto(URL); await p.waitForTimeout(2500);
    const got = await p.evaluate(() => ({ bank: __bj.S.bankroll, shown: document.querySelector('#bankAmt').textContent }));
    check('edit_' + name + '_refused', got.bank === real && !/987/.test(got.shown), { real, got });
  }

  // 5. a player's game from before this change (a plain save) opens with its chips, and is scrambled from then on
  await ctx.close(); ctx = await mkCtx(); await ctx.route(/fonts/, r => r.abort());
  p = await ctx.newPage(); watch(p); await p.goto(URL); await p.waitForTimeout(1500);
  const old = await p.evaluate(() => { const s = JSON.parse(JSON.stringify(__bj.S)); s.bankroll = 4321; s.updatedAt = Date.now(); return JSON.stringify(s); });
  await ctx.close(); ctx = await mkCtx(); await ctx.route(/fonts/, r => r.abort());
  await ctx.addInitScript(s => { if (!localStorage.getItem('x')){ localStorage.setItem('x', 1); localStorage.setItem('cg.state.v2', s); } }, old);
  p = await ctx.newPage(); watch(p); await p.goto(URL); await p.waitForTimeout(2500);
  const idbKeys = page => page.evaluate(() => new Promise(res => { const r = indexedDB.open('compulsive-gambler'); r.onsuccess = () => { const q = r.result.transaction('kv').objectStore('kv').getAllKeys(); q.onsuccess = () => { res(q.result.join()); r.result.close(); }; }; }));
  const mig = await p.evaluate(() => ({ bank: __bj.S.bankroll, scrambled: (localStorage.getItem('cg.state.v3') || '').startsWith('VW1.') }));
  mig.oldKept = await p.evaluate(s => localStorage.getItem('cg.state.v2') === s, old); mig.idb = await idbKeys(p);
  check('oldGameCarriesOver', mig.bank === 4321 && mig.scrambled && mig.oldKept && /sealed/.test(mig.idb), mig);

  // 6. a plain save turning up later (an older copy of the game still open, or one written by hand) changes nothing,
  //    even when the phone has lost the everyday scrambled copy
  for (const lost of [false, true]){
    await p.waitForTimeout(500);
    const pn = await ctx.newPage(); watch(pn); await p.close(); p = pn;
    await p.addInitScript(([s, lost]) => { const o = JSON.parse(s); o.bankroll = 987654321; o.updatedAt = Date.now() + 1e9; localStorage.setItem('cg.state.v2', JSON.stringify(o)); if (lost) localStorage.removeItem('cg.state.v3'); }, [old, lost]);
    await p.goto(URL); await p.waitForTimeout(2500);
    const bank = await p.evaluate(() => __bj.S.bankroll);
    check(lost ? 'plainIgnoredBackupUsed' : 'plainIgnored', bank === 4321, bank);
  }

  // 7. saving is quick enough not to be felt
  const ms = await p.evaluate(() => { const t = performance.now(); for (let i = 0; i < 20; i++) __bj.sealStr(__bj.S); return (performance.now() - t) / 20; });
  check('savingIsQuick', ms < 30, +ms.toFixed(2));

  out.errors = errs; if (errs.length) fails.push('errors');
  console.log(JSON.stringify(out, null, 1)); console.log(fails.length ? 'FAIL: ' + fails.join(', ') : 'PASS');
  await b.close(); process.exit(fails.length ? 1 : 0);
})();
