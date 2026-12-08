// Anti-cheat for the save (Mike, 2026-12-08: "yes to fix", "Do all"): the save holds no upcoming card order and no
// face-down card, is scrambled, and a hand-edited save is refused. Usage: node tools/anticheat-test.js
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname;
const HOOK = "window.__bj = { get S(){ return S; }, get R(){ return R; }, unseal, sealStr, showCards, hideCards, rk, cv, counts };\n";
fs.writeFileSync(dir + '/ac-page.html', '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>[hidden]{display:none!important}body{margin:0}</style></head><body>' +
  fs.readFileSync(dir + '/game.html', 'utf8').replace('/* ---------- boot ---------- */', HOOK + '/* ---------- boot ---------- */') + '</body></html>');
const URL = 'file://' + dir + '/ac-page.html';
(async () => {
  const b = await chromium.launch(); const out = {}, fails = [], errs = [];
  const check = (n, ok, got) => { out[n] = got; if (!ok) fails.push(n); };
  const mkCtx = () => b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
  const watch = p => { p.on('pageerror', e => errs.push(e.message)); };
  let ctx = await mkCtx(); await ctx.route(/fonts/, r => r.abort());
  let p = await ctx.newPage(); watch(p);
  await p.goto(URL); await p.waitForTimeout(1500); await p.click('#bankStart'); await p.waitForTimeout(500);
  const play = async page => {   // bet the smallest chip, deal, then stand until the hand is over
    for (let i = 0; i < 80; i++){
      const labels = await page.$$eval('#actions button:not([disabled])', bs => bs.map(x => x.textContent));
      if (labels.some(l => l.startsWith('Deal'))){ if (await page.evaluate(() => __bj.S.bet > 0)) { await page.click('#actions button:has-text("Deal")'); await page.waitForTimeout(400); continue; } }
      if (labels.some(l => /^(5|25|100)$/.test(l))){ await page.click('#actions .chip:not([disabled])'); await page.waitForTimeout(150); continue; }
      if (labels.includes('Stand')){ await page.click('#actions button:text-is("Stand")'); await page.waitForTimeout(400); continue; }
      if (labels.some(l => /^No/.test(l))){ await page.click('#actions button:has-text("No")'); await page.waitForTimeout(300); continue; }
      if (await page.evaluate(() => !__bj.S.round && __bj.R && __bj.R.phase === 'done')) return;
      await page.waitForTimeout(200);
    }
  };
  const hideSheets = page => page.evaluate(() => document.querySelectorAll('.sheet:not([hidden]) button').forEach(x => { if (/Play|OK|Got it|Close/.test(x.textContent)) x.click(); }));

  // 1. a hand in play: the save holds no card order and no face-down card
  for (let i = 0; i < 6; i++){
    const labels = await p.$$eval('#actions button:not([disabled])', bs => bs.map(x => x.textContent));
    if (labels.some(l => /^(5|25|100)$/.test(l)) && await p.evaluate(() => __bj.S.bet === 0)){ await p.click('#actions .chip:not([disabled])'); await p.waitForTimeout(200); }
    else if (labels.some(l => l.startsWith('Deal'))){ await p.click('#actions button:has-text("Deal")'); break; }
    else await p.waitForTimeout(300);
  }
  await p.waitForFunction(() => __bj.S.round && __bj.R.dealer.length === 2 && __bj.R.phase !== 'deal', null, { timeout: 15000 }).catch(() => {});
  await p.evaluate(() => { __bj.S.updatedAt = Date.now(); });
  await p.evaluate(() => { localStorage.setItem('cg.state.v2', __bj.sealStr(__bj.S)); });   // what saveLocal writes
  const mid = await p.evaluate(() => {
    const raw = localStorage.getItem('cg.state.v2'), s = __bj.unseal(raw), S = __bj.S;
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
  await p.evaluate(() => { __bj.S.updatedAt = Date.now(); localStorage.setItem('cg.state.v2', __bj.sealStr(__bj.S)); });
  const real = await p.evaluate(() => __bj.S.bankroll);
  await p.waitForTimeout(800);
  const edits = {
    plain: () => { const s = JSON.parse(JSON.stringify(__bj.S)); s.bankroll = 987654321; s.updatedAt = Date.now() + 1e9; localStorage.setItem('cg.state.v2', JSON.stringify(s)); },
    resealed: () => { const raw = localStorage.getItem('cg.state.v2'); const [tag, nonce, b64, sum] = raw.split('.'); const s = __bj.unseal(raw); s.bankroll = 987654321; s.updatedAt = Date.now() + 1e9;
      const fresh = __bj.sealStr(s).split('.'); localStorage.setItem('cg.state.v2', [tag, fresh[1], fresh[2], sum].join('.')); },   // scrambled again but the check number left as it was
    garbled: () => { const raw = localStorage.getItem('cg.state.v2'); const i = Math.floor(raw.length / 2); localStorage.setItem('cg.state.v2', raw.slice(0, i) + (raw[i] === 'A' ? 'B' : 'A') + raw.slice(i + 1)); },
  };
  for (const [name, fn] of Object.entries(edits)){
    await p.evaluate(fn);
    const pn = await ctx.newPage(); watch(pn); await p.close(); p = pn;
    await p.goto(URL); await p.waitForTimeout(2500);
    const got = await p.evaluate(() => ({ bank: __bj.S.bankroll, shown: document.querySelector('#bankAmt').textContent }));
    check('edit_' + name + '_refused', got.bank === real && !/987/.test(got.shown), { real, got });
  }

  // 5. a player's game from before this change (plain save, never scrambled) still opens, and is scrambled from then on
  await ctx.close(); ctx = await mkCtx(); await ctx.route(/fonts/, r => r.abort());
  p = await ctx.newPage(); watch(p); await p.goto(URL); await p.waitForTimeout(1200); await p.click('#bankStart'); await p.waitForTimeout(400);
  const old = await p.evaluate(() => { const s = JSON.parse(JSON.stringify(__bj.S)); s.bankroll = 4321; s.updatedAt = Date.now() + 1e9; return JSON.stringify(s); });
  await ctx.close(); ctx = await mkCtx(); await ctx.route(/fonts/, r => r.abort());
  await ctx.addInitScript(s => { if (!sessionStorage.getItem('x')){ sessionStorage.setItem('x', 1); localStorage.setItem('cg.state.v2', s); } }, old);
  p = await ctx.newPage(); watch(p); await p.goto(URL); await p.waitForTimeout(2500);
  const mig = await p.evaluate(() => { __bj.S.updatedAt = Date.now(); dispatchEvent(new Event('pagehide')); return { bank: __bj.S.bankroll, nowScrambled: localStorage.getItem('cg.state.v2').startsWith('VW1.'), mark: localStorage.getItem('cg.seal') }; });
  check('oldGameCarriesOver', mig.bank === 4321 && mig.nowScrambled && mig.mark === '1', mig);

  out.errors = errs; if (errs.length) fails.push('errors');
  console.log(JSON.stringify(out, null, 1)); console.log(fails.length ? 'FAIL: ' + fails.join(', ') : 'PASS');
  await b.close(); process.exit(fails.length ? 1 : 0);
})();
