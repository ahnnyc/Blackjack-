// A new, careful player sees the whole game in the first hour (Mike, 2026-12-14: "We need to show a new player the gameplay loop
// earlier. let's get them to advance to minnow within an hour of conservative gameplay, show them items to buy, card, etc.").
// Fresh game on a phone-size screen, the $5 minimum every hand, every hand played the right way (the game's own advice), no to
// every offer. Checks on which hand each part first shows: the players club card (about hand 200 since 2026-12-15, Mike: "Make the
// first players card offer at $1,000" of bets; it was hand 40), the first offer after it, on a winning run (2026-12-25, Mike: "it should be
// coming to them when they're feeling good"; it was always 3 to 5 hands later), here within 60 hands, and Minnow by hand 150 (one hour at the game's assumed 150 hands an hour), the hand its points are earned (the day-1 hold was dropped 2026-12-20).
// Stops once Minnow and the first offer have both come. Usage: node tools/new-player-test.js   (BET=25 for another bet; HANDS= for a longer cap; SHOTS=dir for pictures of the messages)
const { chromium } = require('playwright');
const url = require('./page')(process.env.PAGE || 'np-page.html', { hook: 'CARD_HOLD.on = true; COLL_INTRO.on = true; MSG_CLEAR.on = true; window.__bj = { get S(){ return S; }, get R(){ return R; }, get busy(){ return busy; }, advise, hideSheets, render, applyMotion, prestige, rankNo, handsThisGame, lineOf, rankPct, hasCard };', rules: { warn: false } });
const BET = Number(process.env.BET || 5), HANDS = Number(process.env.HANDS || 300);
const fails = []; const check = (n, ok, got) => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : ' ' + JSON.stringify(got))); if (!ok) fails.push(n); };
const isChip = l => /^(5|25|100|250|500|1K|5K|25K|100K)$/.test(l);
(async () => {
  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage();
  await p.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(url); await p.waitForTimeout(1500); if (await p.isVisible('#bankStart')) await p.click('#bankStart'); await p.waitForTimeout(400);
  await p.evaluate(() => { const S = __bj.S; S.settings.rules.motion = false; __bj.applyMotion(); __bj.hideSheets(); });
  const seen = []; const first = {}; let stuck = 0;
  const note = (k, n) => { if (first[k] == null) first[k] = n; };
  for (let i = 0; i < HANDS * 3; i++){
    const n = await p.evaluate(() => __bj.handsThisGame());
    if (n >= HANDS || (first.minnow != null && first.offer != null)) break;
    for (let k = 0; k < 8 && await p.isVisible('#fenceSheet'); k++){
      const t = await p.evaluate(() => ({ h: document.getElementById('fenceH').textContent, cat: document.getElementById('fenceCat').textContent, btns: [...document.querySelectorAll('#fenceBtns button')].map(x => x.textContent) }));
      if (process.env.SHOTS && seen.length < 12) await p.screenshot({ path: process.env.SHOTS + '/np-' + n + '-' + seen.length + '.png' });
      seen.push(n + ': ' + t.h + (t.cat ? ' [' + t.cat + ']' : '') + ' {' + t.btns.join('|') + '}');
      if (/players club card/i.test(t.h)) note('card', n);
      if (t.btns.some(x => /^(Buy|Rent|Hire|Lease|Tip|Take it|See it)/.test(x))) note('offer', n);
      if (t.h === 'Collectibles') note('collIntro', n);
      const no = t.btns.find(x => /^(No thanks|Not now|OK|Show me)$/.test(x)) || t.btns[0];
      await p.click(`#fenceBtns button:text-is("${no}")`); await p.waitForTimeout(200);
    }
    await p.evaluate(b => { __bj.hideSheets(); document.querySelectorAll('.sheet').forEach(s => s.hidden = true); const v = l => /K$/.test(l) ? parseFloat(l) * 1000 : Number(l);   // the table's smallest chip, once a new prestige level moves you to a bigger table (Minnow: the $25 table)
      const low = [...document.querySelectorAll('#actions button:not([disabled])')].map(x => v(x.textContent)).filter(x => x > 0).sort((x, y) => x - y)[0];
      __bj.S.bet = Math.max(b, low || b); __bj.render(); }, BET);
    if (!(await p.isVisible('#actions .betrow button:first-child:not([disabled])'))){   // another message is up (the day's bill, a meal): answer it
      const open = await p.evaluate(() => [...document.querySelectorAll('.sheet')].filter(s => !s.hidden && s.offsetParent !== null).map(s => s.id));
      for (const id of open){ const bs = await p.$$('#' + id + ' button:not([disabled])'); if (bs.length) await bs[bs.length - 1].click().catch(() => {}); }
      stuck++; if (stuck % 20 === 19) console.log('waiting to deal; open: ' + open.join(', '));
      await p.waitForTimeout(250); continue; }
    stuck = 0;
    await p.click('#actions .betrow button:first-child:not([disabled])');
    for (let j = 0; j < 300; j++){
      const labels = await p.$$eval('#actions button:not([disabled]):not(.nobet)', bs => bs.map(x => x.textContent));
      if (labels.some(isChip) || labels.includes('Borrow')) break;
      if (!labels.length){ await p.waitForTimeout(40); continue; }
      let pick = ['No insurance', 'No thanks'].find(l => labels.includes(l));
      if (!pick){ const a = await p.evaluate(() => { const R = __bj.R; const h = R && R.hands && R.hands[R.active]; return h ? __bj.advise(h) : null; }).catch(() => null);
        const want = { hit:'Hit', stand:'Stand', double:'Double', split:'Split', surrender:'Surrender' }[a];
        pick = labels.find(l => want && l.startsWith(want)) || (labels.includes('Stand') ? 'Stand' : labels[0]); }
      await p.click(`#actions button:not([disabled]):text-is("${pick}")`).catch(() => {});
    }
    await p.waitForTimeout(300);
    await p.waitForFunction(() => !__bj.busy, null, { timeout: 8000 }).catch(() => {});
    const st = await p.evaluate(() => ({ n: __bj.handsThisGame(), r: __bj.rankNo(), line: __bj.lineOf(__bj.prestige()), chips: __bj.S.bankroll }));
    if (st.line >= 1) note('minnowEarned', st.n);
    if (st.r >= 1) note('minnow', st.n);
    if (st.n % 25 === 0) console.log('hand ' + st.n + ' chips ' + st.chips + ' prestige ' + Math.round(await p.evaluate(() => __bj.prestige())));
  }
  console.log('BET $' + BET + ' first shown on hand: ' + JSON.stringify(first));
  console.log(seen.join('\n'));
  const after = seen.findIndex(x => / Collectibles /.test(x)), next = seen[after + 1] || '';
  check('cardByHand220', first.card != null && first.card <= 220, first.card);   // $1,000 of bets: hand 200 at $5, sooner with doubles and splits
  // no collectibles since 2026-12-16 (Mike: "turn off purchasing items"): the first offer is a Vegas experience
  check('firstOfferSoonAfterCard', first.offer != null && first.offer > first.card && first.offer - first.card <= 60, first);   // offers wait for a winning run, about one hand in 9: 60 hands without one is about 1 in 1,000
  check('noCollectiblesCard', after < 0 && seen.some(x => /\{(Buy|Tip) [^|]*\|No thanks\}/.test(x)), seen.slice(0, 3));   // a tip is an experience too: some games offer one first (2026-12-18)
  check('minnowWithinAnHour', first.minnow != null && first.minnow <= 150, first.minnow);
  check('minnowAsSoonAsEarned', first.minnow != null && first.minnow === first.minnowEarned, first);   // no day-1 hold since 2026-12-20
  check('noErrors', !errs.length, errs);
  console.log(fails.length ? 'FAILED: ' + fails.join(', ') : 'ALL PASS');
  await b.close(); process.exit(fails.length ? 1 : 0);
})();
