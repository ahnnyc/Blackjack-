// Every paid offer counts toward rank and the bar rises after a purchase; the juice man takes your things for his cut;
// paying back offers what buys time, the whole amount, or your own (Mike, 2026-12-03). Run: node tools/offer-rank-test.js
const fs = require('fs'), dir = __dirname;
{ let g = fs.readFileSync(dir + '/game.html', 'utf8');
  g = g.replace('/* ---------- boot ---------- */', "window.__bj = { rolled: () => Date.now() >= rollUntil, rangeWords, rankRange,  render, hideSheets, fenceOffer, OFFERS, debtsAfterHand, brokeAfterHand, openCashier, prestige, rankPct, levelOf, handsThisGame, get history(){ return history; }, get S(){ return S; } };\nRANK_LUCK.roll = () => 2 / 3;   // the rank roll fixed at what offers gave before the range (2026-12-05); tools/rank-range-test.js tests the roll\n/* ---------- boot ---------- */");
  fs.writeFileSync(dir + '/offer-page.html', '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1"><style>[hidden]{display:none!important}body{margin:0}</style></head><body>' + g + '</body></html>'); }
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const out = {}; const fails = [];
  const ctx = await b.newContext({ viewport:{width:390,height:844}, deviceScaleFactor:2, isMobile:true, hasTouch:true });
  await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  await ctx.route(/sw\.js/, r=>r.abort());
  const pg = await ctx.newPage(); const errs=[]; pg.on('pageerror',e=>errs.push(e.message));
  await pg.goto('file://' + dir + '/offer-page.html'); await pg.waitForTimeout(800);
  if (await pg.isVisible('#bankStart')) await pg.click('#bankStart');
  const check = (n, ok, got) => { out[n] = got; if (!ok) fails.push(n); };
  const txt = s => pg.evaluate(s=>{const e=document.querySelector(s); return e && !e.closest('[hidden]') ? e.innerText.replace(/\n+/g,' / ') : null;}, s);
  // 1. a treat: the offer says nothing about your prestige (Mike, 2026-12-22); buying it moves the bar
  await pg.evaluate(()=>{ __bj.hideSheets(); __bj.S.settings.rules.dealerTalk = false; /* his remark on a treat holds the next offer back (2026-12-16); these checks are about rank */ __bj.S.level = 0; __bj.S.gifted = 0; __bj.render(); __bj.fenceOffer(__bj.OFFERS.find(o=>o.id==='comedy')); }); await pg.waitForTimeout(400);
  const treatOffer = await txt('#fenceSheet .panel'); check('treatOfferHidesRank', /\$73/.test(treatOffer) && !/\d chips|toward|rank|prestige|Makes you|WHAT YOU GET|One use|Yours to keep/i.test(treatOffer), treatOffer);
  const p0 = await pg.evaluate(()=>__bj.prestige());
  await pg.click('#fenceBtns button:has-text("Buy")'); await pg.waitForTimeout(600);
  await pg.waitForTimeout(1600);
  const after = await pg.evaluate(()=>({ p: __bj.prestige(), used: __bj.S.usedPaid, msg: document.getElementById('msg').textContent, pct: document.getElementById('rbN').textContent }));
  check('treatRaisesRank', after.p === p0 + 68 &&   /* $73 at Guppy counts 68.99 points: 94.5 cents per dollar (2026-12-26) */ after.used === 73 && /\+[\d,]+ chips toward Minnow\.$/.test(after.msg), after);
  // 2. a deal (the food court pass) counts too
  await pg.evaluate(()=>{ __bj.hideSheets(); __bj.fenceOffer(__bj.OFFERS.find(o=>o.id==='mealdeal')); }); await pg.waitForTimeout(400);
  const dealOffer = await txt('#fenceSheet .panel'); check('dealOfferHidesRank', /\$120/.test(dealOffer) && !/\d chips|toward|rank|prestige|Makes you|WHAT YOU GET|One use|Yours to keep/i.test(dealOffer), dealOffer);
  await pg.click('#fenceBtns button:has-text("Buy")'); await pg.waitForTimeout(2200);
  check('dealRaisesRank', await pg.evaluate(()=>__bj.S.usedPaid) === 193, await pg.evaluate(()=>[__bj.S.usedPaid, document.getElementById('msg').textContent]));
  // 3. in debt it still counts (Mike, 2026-12-03: "make the purchases raise your prestige even if you have debt"); debt costs half its size
  await pg.evaluate(()=>{ __bj.hideSheets(); const S=__bj.S; S.presHigh = 0, S.playPres = (S.playPres || 0) + 300; S.shark = S.bankroll + 200; S.sharkNext = __bj.handsThisGame() + 5; __bj.render(); __bj.fenceOffer(__bj.OFFERS.find(o=>o.id==='comedy')); }); await pg.waitForTimeout(400);
  const debtOffer = await txt('#fenceSheet .panel'); const dp0 = await pg.evaluate(()=>__bj.prestige()), debtRange = await pg.evaluate(()=>{ const o = __bj.OFFERS.find(o=>o.id==='comedy'); return __bj.rangeWords(__bj.rankRange(o.price, __bj.prestige(), o), false, __bj.prestige(), o.price); });
  await pg.click('#fenceBtns button:has-text("Buy")'); await pg.waitForTimeout(500);
  const dmsg = await pg.evaluate(()=>document.getElementById('msg').textContent), dp1 = await pg.evaluate(()=>__bj.prestige());
  check('debtStillCounts', !/debts are paid/.test(debtOffer + dmsg) && !/chips toward/.test(debtOffer) && dp1 > dp0 && /chips toward Minnow\.$/.test(dmsg), [debtOffer, dmsg, dp0, dp1]);
  // the range said after buying is the one the offer showed, and once the debt is gone the purchase's own cost stops being set
  // aside, so buying in debt never ends up worth more than buying out of it (Mike, 2026-12-10)
  const shown = debtRange;   // worked out before buying; not on the card since 2026-12-22
  check('debtRangeMatches', !!shown && (([a, b]) => dp1 - dp0 >= a - 1 && dp1 - dp0 <= b + 1)(shown.replace(/,/g, '').match(/\d+/g).map(Number)) && !/possible/.test(dmsg), [shown, dmsg]);
  const cleared = await pg.evaluate(()=>{ const S=__bj.S, set = S.debtSpend; S.shark = 0; __bj.prestige(); return [set, S.debtSpend]; });
  check('debtSetAsideClears', cleared[0] > 0 && cleared[1] === 0, cleared);
  await pg.waitForFunction(() => __bj.rolled(), null, { timeout: 20000 });   // messages wait for the purchase's points to reach the rank bar (2026-12-24); in play a hand comes in between
  // 4. the juice man takes your things when your chips can't cover his cut
  await pg.evaluate(()=>{ __bj.hideSheets(); const S=__bj.S; S.shark = 1000; S.sharkRescues = 0; S.bankroll = 10; S.bet = 0;
    S.stash = [{ id:'a', item:'a silk shirt', paid:600, art:'👔' }, { id:'b', item:'a gold watch', paid:2000, art:'⌚' }, { id:'c', item:'a ring', paid:8000, art:'💍' }];
    S.sharkNext = __bj.handsThisGame(); S.debtSeen = -1; S.gifted = 6; S.level = __bj.levelOf(__bj.prestige()); __bj.render(); __bj.debtsAfterHand(); }); await pg.waitForTimeout(700);
  const took = await pg.evaluate(()=>({ stash: __bj.S.stash.map(x=>x.item), shark: __bj.S.shark, chips: __bj.S.bankroll, next: __bj.S.sharkNext - __bj.handsThisGame(), offer: !!__bj.S.sharkOffer }));
  const tookMsg = await txt('#fenceSheet .panel');
  check('juiceTakesLeast', JSON.stringify(took.stash) === JSON.stringify(['a silk shirt','a ring']) && took.shark === 700 && took.chips === 10 && took.next === 5 && !took.offer && /took a gold watch/.test(tookMsg), [took, tookMsg]);
  for (let k = 0; k < 6 && await pg.isVisible('#fenceSheet'); k++){ await pg.click('#fenceSheet button:has-text("OK")'); await pg.waitForTimeout(350); }   // his message, then any change of rank
  // 5. things not enough: he takes them, then the bridge loan for the rest
  await pg.evaluate(()=>{ __bj.hideSheets(); const S=__bj.S; S.shark = 10000; S.bankroll = 10; S.stash = [{ id:'a', item:'a silk shirt', paid:600, art:'👔' }];
    S.sharkNext = __bj.handsThisGame(); S.debtSeen = -1; S.level = __bj.levelOf(__bj.prestige()); __bj.render(); __bj.debtsAfterHand(); }); await pg.waitForTimeout(700);
  const first = await txt('#fenceSheet .panel');
  await pg.click('#fenceSheet button:has-text("OK")'); await pg.waitForTimeout(600);
  const second = await txt('#fenceSheet .panel');
  check('thenBridgeLoan', /took a silk shirt/.test(first) && /That still leaves \$1,850/.test(first) && /bridge loan/i.test(second) && /\$1,850/.test(second), [first, second]);
  await pg.evaluate(()=>{ window.__mustAnswerReset = true; });
  // 6. the Credit screen: pay-back choices
  await pg.evaluate(()=>{ const S=__bj.S; __bj.hideSheets(); S.sharkOffer = null; S.stash = []; S.shark = 1000; S.sharkRescues = 0; S.bankroll = 3000; S.sharkNext = __bj.handsThisGame() + 3;
    __bj.render(); S.line = { id:'storecard', name:'a players club card', limit:2000, rate:0.015 }; S.card = 800; __bj.openCashier('cardPay'); });   // set after render: render now gives the rank's own line (2026-12-17) await pg.waitForTimeout(500);
  const opts = await pg.evaluate(()=>[...document.querySelectorAll('.payopts button')].map(b=>b.innerText.replace(/\n/g,' / ')));
  check('payOptions', opts.length === 4 && /Pay today’s interest: \$12/.test(opts[0]) && /Pay it all: \$800/.test(opts[1]) && /Pay his interest now: \$200/.test(opts[2]) && /Pay it all: \$1,/.test(opts[3]), opts);
  await pg.evaluate(()=>{ const p=document.querySelector('#cashSheet .panel'); p.scrollTop = document.getElementById('sharkH').offsetTop - 60; }); await pg.waitForTimeout(200);
  // pay his cut now: chips down $200, next collection 5 hands later than before
  const nb = await pg.evaluate(()=>__bj.S.sharkNext);
  await pg.click('.payopts button:has-text("Pay his interest now")'); await pg.waitForTimeout(500);
  const pc = await pg.evaluate(()=>({ chips: __bj.S.bankroll, shark: __bj.S.shark, next: __bj.S.sharkNext, msg: document.getElementById('msg').textContent }));
  check('prepayCut', pc.chips === 2800 && pc.shark === 1000 && pc.next === nb + 5, pc);
  // marker: pay half moves the due date back a day (7 days until 2026-12-06)
  await pg.evaluate(()=>{ const S=__bj.S; __bj.hideSheets(); S.line = { id:'marker', name:'a casino marker', limit:100000, rate:0 }; S.card = 20000; S.bankroll = 30000; S.mDue = null; S.mStop = false; __bj.render(); __bj.openCashier('cardPay'); }); await pg.waitForTimeout(400);
  const mopts = await pg.evaluate(()=>[...document.querySelectorAll('#cardPayOpts button')].map(b=>b.innerText.replace(/\n/g,' / ')));
  const due0 = await pg.evaluate(()=>__bj.S.mDue);
  await pg.click('#cardPayOpts button:has-text("Pay half")'); await pg.waitForTimeout(400);
  const m = await pg.evaluate(()=>({ card: __bj.S.card, chips: __bj.S.bankroll, due: __bj.S.mDue, msg: document.getElementById('msg').textContent }));
  check('markerHalf', /Pay half: \$10,000/.test(mopts[0]) && m.card === 10000 && m.chips === 20000 && m.due === due0 + 1 && /now due/.test(m.msg), [mopts, due0, m]);
  check('noErrors', !errs.length, errs);
  console.log(JSON.stringify({ fails, out }, null, 1)); await b.close(); process.exit(fails.length ? 1 : 0);
})();
