// Resplitting aces up to four hands with a stacked shoe; an older saved game gets the switch turned on;
// (Guy's visit odds were removed with the rank offers.)
const { chromium } = require('playwright'); const dir = __dirname;
// its own page, made fresh from the game: it borrowed cg-test's, which could be missing or out of date (2026-12-26)
const URL = require('./page')('resplit-page.html', { hook: 'window.__bj = { get S(){ return S; }, applyMotion, render };', rules: { fence: false }, cover: true });
(async () => { const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 797 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.route(/fonts/, r => r.abort()); const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(URL); await p.waitForTimeout(1600); if (await p.isVisible('#bankStart')) await p.click('#bankStart');
  const out = {};
  out.switchOnInNewGame = await p.evaluate(() => __bj.S.settings.rules.resplitAces);
  // aces everywhere: player A A, dealer 5 9, then more aces
  await p.evaluate(() => { const S = __bj.S; S.settings.rules.motion = false; __bj.applyMotion();
    const top = [0, 4, 13, 8, 26, 39, 1, 14, 27, 40, 52 + 0, 52 + 13, 9, 10, 11];
    const rest = []; for (let d = 0; d < 6; d++) for (let c = 0; c < 52; c++) rest.push(c);
    S.shoe = top.map(c => c % 52).concat(rest); S.pos = 0; S.shoeDecks = S.settings.decks; __bj.render(); });
  await p.click('.chip.c25'); await p.click('#actions .betrow button:first-child'); await p.waitForTimeout(1500);
  const splits = [];
  for (let i = 0; i < 12; i++) {
    const can = await p.$('#actions button:not([disabled]):text-is("Split")');
    if (!can) break;
    await can.click(); if (await p.isVisible('#warnOk')) await p.click('#warnOk');
    await p.waitForTimeout(1200);
    splits.push(await p.$$eval('#hands .hand', hs => hs.length));
  }
  out.handsAfterEachSplit = splits;
  await p.screenshot({ path: dir + '/resplit.png' });
  out.splitStillOfferedAtFour = !!(await p.$('#actions button:not([disabled]):text-is("Split")'));
  // an older saved game, from before this change, with the switch off
  const st0 = await p.evaluate(() => { const st = JSON.parse(JSON.stringify(__bj.S)); st.settings.rules.resplitAces = false; delete st.settings.fix; st.round = null; st.updatedAt = Date.now() + 99999; return JSON.stringify(st); });
  const ctx2 = await b.newContext({ viewport: { width: 390, height: 797 }, isMobile: true, hasTouch: true }); await ctx2.route(/fonts/, r => r.abort());
  await ctx2.addInitScript(s => localStorage.setItem('cg.state.v2', s), st0);   // a phone with only the plain save from before
  const p2 = await ctx2.newPage(); p2.on('pageerror', e => errs.push(e.message)); await p2.goto(URL); await p2.waitForTimeout(2200);
  out.oldGameSwitchTurnedOn = await p2.evaluate(() => [__bj.S.settings.rules.resplitAces, __bj.S.settings.fix]);
  out.errors = errs;
  // it used to print these and pass whatever they were (2026-12-26)
  const fails = Object.entries({ switchOnInNewGame: out.switchOnInNewGame === true, handsAfterEachSplit: splits.join() === '2,3,4', splitStillOfferedAtFour: out.splitStillOfferedAtFour === false,
    oldGameSwitchTurnedOn: out.oldGameSwitchTurnedOn[0] === true, errors: !errs.length }).filter(([, ok]) => !ok).map(([n]) => n);
  out.fails = fails;
  console.log(JSON.stringify(out, null, 1)); await b.close(); process.exit(fails.length ? 1 : 0); })();
