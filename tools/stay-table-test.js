// Short for a table: asked, not moved (Mike, 2026-12-02). Borrow to stay keeps your seat; Move down moves you; with nothing
// to borrow you're cut off as before; owing the juice man, being short for one table doesn't bring him. And "You can move
// up" when your chips cover a table above you, once per time you newly qualify. Amounts follow the table minimums of 2026-12-19 ($100, $1,000, $5,000).
// Usage: node tools/stay-table-test.js [shotsdir]
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname, shots = process.argv[2];
const HOOK = "window.__bj = { get S(){ return S; }, hideSheets, render, applyMotion, tableNo, giveRankLine, sharkMax, tablesAfterHand, brokeAfterHand, canSit, sheetQueue };\n";
fs.writeFileSync(dir + '/st-page.html', '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>[hidden]{display:none!important}body{margin:0}</style></head><body>' +
  fs.readFileSync(dir + '/game.html', 'utf8').replace('/* ---------- boot ---------- */', HOOK + '/* ---------- boot ---------- */') + '</body></html>');
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: shots ? 2 : 1, isMobile: true, hasTouch: true });
  await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.stack || e.message));
  await p.goto('file://' + dir + '/st-page.html'); await p.waitForTimeout(1500); if (await p.isVisible('#bankStart')) await p.click('#bankStart'); await p.waitForTimeout(400);
  const out = {}, fails = []; const check = (n, ok, got) => { out[n] = { ok, got }; if (!ok) fails.push(n); };
  const sheet = async () => (await p.isVisible('#fenceSheet')) ? (await p.innerText('#fenceH')) + ' | ' + (await p.innerText('#fenceText')).replace(/\n+/g, ' / ') : null;
  const bar = () => p.$$eval('#actions button', bs => bs.map(x => x.textContent + (x.disabled ? '(off)' : '')));
  const tap = async label => { await p.waitForTimeout(800); for (let i = 0; ; i++){ try { await p.click(((await p.isVisible('#fenceSheet')) ? '#fenceBtns ' : '#actions ') + `button:text-is("${label}")`, { timeout: 3000 }); break; } catch (e) { if (i === 4) throw e; } }   // looks again: on a slow computer the message can come up just after the first look (2026-12-29)
    await p.waitForTimeout(500); };
  const at = (table, chips, extra) => p.evaluate(([t, c, x]) => { const S = __bj.S; __bj.sheetQueue.length = 0; __bj.hideSheets();
    S.settings.rules.motion = false; __bj.applyMotion(); S.settings.rules.fence = false; S.settings.rules.stay = false; S.fenceLast = 1e9;
    S.presHigh = 0, S.playPres = 6e6; S.openSeen = 5; S.table = t; S.settings.decks = [6, 4, 2, 1][t]; S.bankroll = c; S.bet = 0; S.shark = 0; S.sharkRescues = 0; S.sharkOffer = null;
    S.shortAt = null; S.upTold = null; Object.assign(S, x || {}); __bj.render(); S.line = null; S.card = 0; S.savings = 5000; S.home = 300000; S.folks = null; if (!(x && x.shark > 1e6)) { S.gifted = (x && x.gifted) ?? 6; __bj.giveRankLine(S.gifted); } __bj.sheetQueue.length = 0; __bj.hideSheets(); __bj.render(); }, [table, chips, extra]);   // casino credit to borrow; none, and the juice man used up, for the cut-off checks (since 2026-12-27 he isn't offered while you have chips)
  const after = async () => { await p.evaluate(() => __bj.tablesAfterHand()); await p.waitForTimeout(1000); };
  const table = () => p.evaluate(() => __bj.tableNo());
  const shoe = () => p.evaluate(() => ({ decks: __bj.S.shoeDecks, pos: __bj.S.pos, flag: !!__bj.S.moveShuffle, msg: document.getElementById('msg') ? document.getElementById('msg').innerText : '' }));
  const btns = () => p.$$eval('#fenceBtns button', bs => bs.map(x => x.textContent));

  // 1) a real hand lost at the 1-deck table leaves you short: asked, not moved
  for (let i = 0; i < 40; i++){
    await at(3, 6000);
    await p.evaluate(() => { __bj.S.bet = 5000; __bj.render(); });
    await p.click('#actions .betrow button:first-child');
    for (let k = 0; k < 300; k++){
      const labels = await p.$$eval('#actions button:not([disabled]):not(.nobet)', bs => bs.map(x => x.textContent));
      if (!labels.some(l => ['Stand', 'Hit', 'No insurance', 'No thanks', 'Insurance'].includes(l)) && labels.length && !labels.includes('Dealing…')) break;
      if (!labels.length){ await p.waitForTimeout(40); continue; }
      const pick = ['No insurance', 'No thanks'].find(l => labels.includes(l)) || (labels.includes('Stand') ? 'Stand' : labels[0]);
      await p.click(`#actions button:not([disabled]):text-is("${pick}")`).catch(() => {});
      if (await p.isVisible('#warnOk')) await p.click('#warnOk');
    }
    await p.waitForTimeout(2500);
    if (await p.evaluate(() => __bj.S.bankroll < 5000)) break;
  }
  const s1 = await sheet();
  check('realLossAsks', (await table()) === 3 && /^Short for this table \| The 1-deck table’s minimum bet is \$5,000\. You have \$1,000, so you need \$4,000 more to stay\./.test(s1 || ''), [await table(), s1]);
  if (shots) await p.screenshot({ path: shots + '/short-sheet.png' });
  // 2) close it without choosing: the buttons under the table keep the choice
  await p.evaluate(() => __bj.hideSheets()); await p.waitForTimeout(300);
  const msg = await p.innerText('#msg').catch(() => '');
  check('barKeepsChoice', JSON.stringify(await bar()).includes('Move down') && JSON.stringify(await bar()).includes('Borrow to stay'), [await bar(), msg]);
  if (shots) await p.screenshot({ path: shots + '/short-bar.png' });
  // 3) Borrow to stay: the loans open; borrowing enough keeps your seat, and nothing else pops up
  await at(3, 4000); await after();
  await tap('Borrow to stay');
  check('borrowOpensLoans', await p.isVisible('#cashSheet'), await p.isVisible('#cashSheet'));
  await p.fill('#cardInput', '1000'); await p.dispatchEvent('#cardInput', 'input'); await p.click('#cardBorrow'); await p.waitForTimeout(1200);
  check('borrowStays', (await table()) === 3 && (await p.evaluate(() => __bj.S.bankroll)) === 5000 && !(await sheet()), [await table(), await p.evaluate(() => __bj.S.bankroll), await sheet()]);
  check('canDealAfterBorrow', !(await bar()).some(l => /Move down/.test(l)), await bar());
  // 4) borrowing too little asks nothing new; the buttons still offer the choice
  await at(3, 3000); await after(); await tap('Borrow to stay');
  await p.fill('#cardInput', '1000'); await p.dispatchEvent('#cardInput', 'input'); await p.click('#cardBorrow'); await p.waitForTimeout(1200);
  check('tooLittle', (await table()) === 3 && !(await sheet()) && JSON.stringify(await bar()).includes('Move down'), [await table(), await sheet(), await bar()]);
  // 5) Move down: to the best table you can cover
  await at(3, 2000); await after(); await tap('Move down');
  check('moveDown', (await table()) === 2 && !(await sheet()), [await table(), await sheet()]);
  // 6) nothing to borrow: cut off as before
  await at(3, 2000, { shark: 1e7 }); await after();
  const s6 = await sheet();
  check('cutOffWhenNoCredit', (await table()) === 2 && /^Cut off \|.*no one left to lend you enough to stay\. You’re now at the 2-deck table/.test(s6 || ''), [await table(), s6]);
  // only the juice man left: he offers before you're moved down (Mike, 2026-12-29)
  await at(3, 2000, { shark: 1e7 }); await p.evaluate(() => { __bj.S.shark = 0; }); await after();
  check('juiceOffers', (await table()) === 3 && /^Short for this table \|.*The casino won’t lend to you now\. The juice man will, up to \$[\d,]+\./.test((await sheet()) || '') && JSON.stringify(await btns()) === '["Move down","Go to the juice man"]', [await table(), await sheet(), await btns()]);
  if (shots) await p.screenshot({ path: shots + '/juice-offer.png' });
  await tap('Go to the juice man'); check('juiceOpens', await p.isVisible('#sharkBorrow'), '');
  await p.fill('#sharkInput', '5000'); await p.dispatchEvent('#sharkInput', 'input'); await p.click('#sharkBorrow'); await p.waitForTimeout(1200);
  check('juiceKeepsSeat', (await table()) === 3 && await p.evaluate(() => __bj.S.bankroll === 7000 && __bj.S.shark === 5000), [await table(), await p.evaluate(() => [__bj.S.bankroll, __bj.S.shark])]);
  // he can't lend enough to keep you there: no offer, moved down
  await at(3, 2000, { shark: 1e7 }); await p.evaluate(() => { __bj.S.shark = __bj.sharkMax() - 2999; }); await after();
  check('juiceTooLittle', (await table()) === 2 && /^Cut off/.test((await sheet()) || ''), [await table(), await sheet()]);
  // the button names the table you're going to, not OK (Mike, 2026-12-05: "go to x deck table")
  check('cutOffButton', JSON.stringify(await btns()) === JSON.stringify(['Go to the 2\u2011deck table']), await btns());
  if (shots) await p.screenshot({ path: shots + '/cut-off.png' });
  check('noShuffleWhileMessageOpen', (await shoe()).decks !== 2, await shoe());
  await tap('Go to the 2\u2011deck table'); check('cutOffButtonCloses', (await table()) === 2 && !(await sheet()), [await table(), await sheet()]);
  // moved by the game: the new table's dealer shuffles before you bet (Mike, 2026-12-05: "Dealer should shuffle first before I bet", "When game moves me")
  await p.waitForTimeout(400); if (shots) await p.screenshot({ path: shots + '/shuffling.png' });
  await p.waitForFunction(() => __bj.S.shoeDecks === 2, null, { timeout: 15000 }).catch(() => {}); await p.waitForTimeout(1500);
  { const sh = await shoe(); check('shuffledAfterCutOff', sh.decks === 2 && sh.pos === 0 && !sh.flag && /Fresh shoe\. Place your next bet\./.test(sh.msg), sh); }
  if (shots) await p.screenshot({ path: shots + '/fresh-shoe.png' });
  // 7) owing the juice man, short for this table only: he doesn't come
  await at(3, 4000, { shark: 500, sharkNext: 99999 }); await p.evaluate(() => { __bj.brokeAfterHand(); __bj.tablesAfterHand(); }); await p.waitForTimeout(1000);
  check('juiceStaysAway', !(await p.evaluate(() => __bj.S.sharkOffer)) && /^Short for this table/.test((await sheet()) || ''), [await p.evaluate(() => __bj.S.sharkOffer), await sheet()]);
  // 8) truly out of chips still brings the out-of-chips choices
  await at(3, 2, {}); await p.evaluate(() => { __bj.brokeAfterHand(); __bj.tablesAfterHand(); }); await p.waitForTimeout(1000);
  check('outOfChips', /^Out of chips/.test((await sheet()) || ''), await sheet());
  // 9) always pushed to the biggest table your chips cover (Mike, 2026-12-02: "Always push to the biggest tables")
  await at(2, 2000); await after(); check('noMsgBelow', !(await sheet()), await sheet());
  // only with chips for 10 bets there (Mike, 2026-12-04: "it's annoying when the player is between tables and he's bouncing back and forth", "go with 10")
  await p.evaluate(() => { __bj.S.bankroll = 6000; }); await after();
  check('oneBetNotEnough', (await table()) === 2 && !(await sheet()), [await table(), await sheet()]);
  await p.evaluate(() => { __bj.S.bankroll = 50000; }); await after();
  const s9 = await sheet();
  check('pushedUp', (await table()) === 3 && /^Moved up \| You have \$50,000, enough for 10 bets at the 1-deck table, so you’re there now: bets \$5,000 to \$100,000\./.test(s9 || ''), [await table(), s9]);
  check('movedUpButtons', JSON.stringify(await btns()) === JSON.stringify(['Stay on the 2\u2011deck table', 'Go to the 1\u2011deck table']), await btns());
  if (shots) await p.screenshot({ path: shots + '/move-up.png' });
  await p.evaluate(() => { window.__shoeBefore = __bj.S.shoe; });
  await tap('Stay on the 2\u2011deck table'); await p.waitForTimeout(2500);
  { const sh = await shoe(), same = await p.evaluate(() => __bj.S.shoe === window.__shoeBefore); check('stayNoShuffle', !sh.flag && same && !/Shuffling/.test(sh.msg), [sh, same]); }
  await after();
  check('backNotPushedAgain', (await table()) === 2 && !(await sheet()), [await table(), await sheet()]);
  await p.evaluate(() => { __bj.S.bankroll = 40000; }); await after();
  await p.evaluate(() => { __bj.S.bankroll = 52000; }); await after();
  check('pushedAgainAfterDropping', (await table()) === 3 && /^Moved up/.test((await sheet()) || ''), [await table(), await sheet()]);
  await tap('Go to the 1\u2011deck table');
  await p.waitForFunction(() => __bj.S.shoeDecks === 1 && !__bj.S.moveShuffle, null, { timeout: 15000 }).catch(() => {}); await p.waitForTimeout(1500);
  { const sh = await shoe(); check('shuffledAfterMoveUp', sh.decks === 1 && sh.pos === 0 && /Fresh deck/.test(sh.msg) && !/shoe/i.test(sh.msg), sh); }   // one deck: "deck", never "shoe" (Mike, 2026-12-07)
  check('okStays', (await table()) === 3 && !(await sheet()), [await table(), await sheet()]);
  // the bounce is gone: down to a few bets at the 1-deck table you stay; short of one bet you're asked; back to 3 bets you're not moved up
  await p.evaluate(() => { __bj.S.bankroll = 15000; }); await after();
  check('staysWithFewBets', (await table()) === 3 && !(await sheet()), [await table(), await sheet()]);
  await at(1, 2400); await after();
  check('noBounceUp', (await table()) === 1 && !(await sheet()), [await table(), await sheet()]);
  // a table opening by rank that your chips already cover: moved there, and the message says it opened
  await at(1, 30000, { playPres: 10000, level: 3, gifted: 3, openSeen: 2 }); await after();
  const s9b = await sheet();
  check('openedAndPushed', (await table()) === 2 && /^Moved up \| You’re a Swordfish now, so the 2-deck table is open\. You have \$30,000/.test(s9b || ''), [await table(), s9b]);
  // a table opening with chips for a bet or two there, not ten: told it's open and when you'll be moved
  await at(1, 2000, { playPres: 10000, level: 3, gifted: 3, openSeen: 2 }); await after();
  const s9c = await sheet();
  check('openedNotReady', (await table()) === 1 && /^A new table is open \| .*You’ll be moved there when you have \$10,000, enough for 10 bets\.$/.test(s9c || ''), [await table(), s9c]);
  // 10) choosing a lower table yourself: no "move up" for tables you could already afford
  await at(3, 50000); await p.evaluate(() => { __bj.S.upTold = null; }); await after();
  await p.evaluate(() => { const S = __bj.S; __bj.hideSheets(); __bj.sheetQueue.length = 0; }); 
  await p.click('#limits'); await p.waitForTimeout(300); await p.click('#tablesList .trow:nth-child(1) button'); await p.waitForTimeout(300); await after();
  check('ownChoiceNoNag', (await table()) === 0 && !(await sheet()), [await table(), await sheet()]);
  await p.waitForTimeout(2500); { const sh = await shoe(); check('ownChoiceShufflesAtDeal', sh.decks !== 6 && !sh.flag, sh); }
  // 11) borrowing past a table's minimum after being cut off: told you can move back up
  await at(3, 2000, { shark: 1e7 }); await after(); await p.evaluate(() => { __bj.hideSheets(); __bj.S.shark = 0; __bj.render(); });
  await p.evaluate(() => { document.getElementById('sharkInput').value = 0; }); await p.click('#actions button:has-text("Borrow")').catch(() => {});
  await p.evaluate(() => { __bj.S.bankroll = 49500; __bj.render(); });
  await p.evaluate(() => { __bj.hideSheets(); }); await p.click('#openCredit').catch(() => {}); await p.evaluate(() => __bj.hideSheets());
  await p.evaluate(() => { document.getElementById('cashSheet').hidden = false; const i = document.getElementById('sharkInput'); i.value = 1000; i.dispatchEvent(new Event('input')); });
  await p.click('#sharkBorrow'); await p.waitForTimeout(1200);
  // borrowing moves you up at once (Mike, 2026-12-02: "Yes"), with a way back
  const s11 = await sheet();
  check('borrowMovesUp', (await table()) === 3 && /^Moved up \| You have \$50,500, enough for 10 bets at the 1-deck table, so you’re there now/.test(s11 || ''), [await table(), s11]);
  if (shots) await p.screenshot({ path: shots + '/moved-up.png' });
  await tap('Stay on the 2\u2011deck table');
  check('wayBack', (await table()) === 2 && !(await sheet()), [await table(), await sheet()]);
  await after();
  check('noNagAfterBack', !(await sheet()), await sheet());
  // 12) Moved down (a table this game never opened): its button names where you're going too
  await at(3, 50000, { playPres: 0, level: 0, gifted: 0, openSeen: 1 }); await after();
  const s12 = await sheet();
  if (/^Moved down/.test(s12 || '')){ check('movedDownButton', /^Go to the \d\u2011deck table$/.test((await btns()).join('|')) && (await btns()).length === 1, [s12, await btns()]);
    if (shots) await p.screenshot({ path: shots + '/moved-down.png' }); }
  else check('movedDownShown', false, s12);
  out.errors = errs; if (errs.length) fails.push('errors');
  console.log(JSON.stringify(out, null, 1)); console.log(fails.length ? 'FAIL: ' + fails.join(', ') : 'PASS'); await b.close();
  fs.unlinkSync(dir + '/st-page.html'); process.exit(fails.length ? 1 : 0);   // it used to pass whatever it found (2026-12-26)
})();
