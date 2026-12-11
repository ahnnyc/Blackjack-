// The tables: you start at the 6-deck table; bigger tables open by rank (4-deck at Minnow, 2-deck at Swordfish, 1-deck at
// Whale, Super Whale table at Super Whale; README 2026-12-03); you're moved up only with chips for 10 bets there, and
// otherwise told the table is open (2026-12-04); borrowed chips count toward moving up (2026-12-02: "If I'm down and I
// borrow money I should be able to move to the table I was last cleared for"); short for a table you're asked (move down
// or borrow), and with nothing to borrow you're cut off to a cheaper table; each table deals its own shoe and chips; the
// Tables screen says what's open and lets you move by hand; the Rules screen names the table you're at.
// Usage: node tools/tables-test.js [shotsdir]   (reads tools/game.html; pictures go to shotsdir, or the temp folder)
const { chromium } = require('playwright'); const fs = require('fs'), os = require('os'), path = require('path');
const testPage = require('./test-page'), PAGE = 'tables-test-page.html';
const HOOK = "window.__bj = { get S(){ return S; }, applyMotion, render, tablesAfterHand, hideSheets, minBet, rankNo, tableNo };\n";
const url = testPage(PAGE, HOOK);
const cleanup = () => fs.rmSync(path.join(__dirname, PAGE), { force: true });
const shots = process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), 'tables-test-'));
const isChip = l => /^(5|25|100|500|1K|5K|25K|100K|250K|1M)$/.test(l);
(async () => { const b = await chromium.launch(); const p = await (await b.newContext({ viewport: { width: 390, height: 797 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })).newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.stack || e.message));
  const out = {}, fails = []; const check = (n, ok, got) => { out[n] = got; if (!ok) fails.push(n); };
  await p.route(/fonts/, r => r.abort()); await p.goto(url); await p.waitForTimeout(1600); await p.click('#bankStart');
  await p.evaluate(() => { const S = __bj.S; Object.assign(S.settings.rules, { motion: false, fence: false, stay: false, warn: false, host: false, dealerTalk: false, voice: false, sound: false }); S.fenceLast = 1e9; __bj.applyMotion(); __bj.render(); });
  const shot = n => p.screenshot({ path: path.join(shots, 'tb-' + n + '.png') });
  const look = () => p.evaluate(() => ({ table: __bj.S.table || 0, decks: __bj.S.settings.decks, sign: document.getElementById('limitsV').textContent, shoeLabel: document.getElementById('shoeLabel').textContent,
    chips: [...document.querySelectorAll('#actions .chip')].map(c => c.textContent) }));
  const sheetNow = async () => (await p.isVisible('#fenceSheet')) ? { h: await p.textContent('#fenceH'), text: (await p.innerText('#fenceText')).replace(/\n+/g, ' / '), btns: await p.$$eval('#fenceBtns button', bs => bs.map(x => x.textContent)) } : null;
  // every message that comes up, one after another; `answer(sheet)` returns the button to tap, or null to close it
  const sheets = async (answer = () => null) => { const all = []; for (let k = 0, idle = 0; k < 15 && idle < 4; k++){ await p.waitForTimeout(350); const s = await sheetNow(); if (!s){ idle++; continue; } idle = 0;
    all.push(s); const pick = answer(s); if (pick) await p.click(`#fenceBtns button:text-is("${pick}")`); else await p.evaluate(() => __bj.hideSheets()); } return all; };
  const playHand = async () => {
    for (let k = 0; k < 20 && await p.evaluate(() => __bj.S.bet < __bj.minBet()); k++){ await p.click('#actions .chip:not([disabled])'); await p.waitForTimeout(60); }
    await p.click('#actions button:has-text("Deal")');
    for (let i = 0; i < 300; i++) { const labels = await p.$$eval('#actions button:not([disabled])', bs => bs.map(x => x.textContent));
      if (labels.some(isChip) || labels.includes('Borrow') || labels.includes('See what happened')) break; if (!labels.length) { await p.waitForTimeout(40); continue; }
      const pick = labels.includes('Stand') ? 'Stand' : (['No insurance', 'No thanks'].find(l => labels.includes(l)) || labels[0]);
      await p.click(`#actions button:not([disabled]):text-is("${pick}")`); }
    await p.waitForTimeout(1100);
  };
  const goBtn = s => s && (s.btns.find(t => /^Go to the/.test(t)) || (s.btns.includes('OK') ? 'OK' : null));
  // 1) the start: the 6-deck table, its chips and sign; the Tables screen shows the rest locked by rank
  const start = await look();
  check('startAt6Decks', start.table === 0 && start.decks === 6 && start.sign === '$5–$250' && start.shoeLabel === '6 decks' && start.chips.join() === '5,25,100', start);
  await p.click('#limits'); await p.waitForTimeout(200);
  const rows0 = await p.$$eval('#tablesList .trow', rs => rs.map(r => r.innerText.replace(/\n+/g, ' | ')));
  check('tablesScreenAtStart', rows0.length === 5 && /You’re here/i.test(rows0[0]) && /Opens at Minnow/.test(rows0[1]) && /Opens at Swordfish/.test(rows0[2]) && /Opens at Whale/.test(rows0[3]) && /Opens at Super Whale/.test(rows0[4]), rows0);
  await shot('sheet-start'); await p.click('#tablesSheet [data-close]');
  await playHand(); await sheets();   // a first hand as a Guppy, as every game starts
  // 2) Minnow with chips for 10 bets at the 4-deck table: it opens and you're moved there
  await p.evaluate(() => { const S = __bj.S; S.playPres = 1000; S.bankroll = 30000; __bj.render(); });
  const rank1 = await sheets(s => goBtn(s));   // the New rank message, answered before the next hand
  check('newRankMinnow', rank1.some(s => s.h === 'New rank' && /Minnow/.test(s.text)), rank1);
  await playHand();
  const up1 = await sheets(s => goBtn(s));
  const mv1 = up1.find(s => s.h === 'Moved up');
  check('openedByRankAndMovedUp', !!mv1 && /Minnow now, so the 4-deck table is open/.test(mv1.text) && mv1.btns.some(t => /^Stay on the 6.deck table$/.test(t)) && mv1.btns.some(t => /^Go to the 4.deck table$/.test(t)), up1);
  await shot('opened');
  const at4 = await look();
  check('at4Decks', at4.table === 1 && at4.decks === 4 && at4.sign === '$25–$5,000' && at4.shoeLabel === '4 decks' && at4.chips.join() === '25,100,500,1K,5K', at4);
  await playHand(); await sheets();
  const shoe4 = await p.evaluate(() => ({ shoeDecks: __bj.S.shoeDecks, cards: __bj.S.shoe.length }));
  check('ownShoeAt4', shoe4.shoeDecks === 4 && shoe4.cards === 4 * 52, shoe4);
  // 3) Swordfish without chips for 10 bets at the 2-deck table ($5,000): told it's open, not moved; then with the chips, moved
  await p.evaluate(() => { const S = __bj.S; S.playPres = 10000; S.bankroll = 3000; __bj.render(); });
  await sheets(s => goBtn(s));
  await playHand();
  const told = await sheets(s => goBtn(s));
  const newT = told.find(s => s.h === 'A new table is open');
  check('openNotMovedWhenShort', !!newT && /2-deck table/.test(newT.text) && !told.some(s => s.h === 'Moved up') && (await look()).table === 1, told);
  await p.evaluate(() => { const S = __bj.S; S.bankroll = 30000; __bj.render(); });
  await playHand();
  const up2 = await sheets(s => goBtn(s));
  const at2 = await look();
  check('movedUpTo2Decks', up2.some(s => s.h === 'Moved up' && /2-deck table/.test(s.text)) && at2.table === 2 && at2.decks === 2 && at2.sign === '$500–$25K' && at2.chips.join() === '500,1K,5K,25K', { up2, at2 });
  await shot('at2');
  // 4) borrowed chips count toward moving up: a Whale short of 10 bets at the 1-deck table borrows from the juice man
  await p.evaluate(() => { const S = __bj.S; S.playPres = 250000; S.bankroll = 5000; __bj.render(); });
  await sheets(s => goBtn(s)); await playHand(); await sheets(s => goBtn(s));
  check('whaleShortStays', (await look()).table === 2, await look());
  const need = await p.evaluate(() => 25000 - __bj.S.bankroll + 100);
  await p.click('#openCredit'); await p.waitForTimeout(300);
  if (await p.isVisible('#sharkBorTab')) await p.click('#sharkBorTab');
  await p.fill('#sharkInput', String(need)); await p.click('#sharkBorrow');
  const up3 = await sheets(s => goBtn(s));
  const at1 = await look();
  check('borrowedChipsMoveYouUp', up3.some(s => s.h === 'Moved up' && /1-deck table/.test(s.text)) && at1.table === 3 && at1.decks === 1 && at1.shoeLabel === '1 deck', { borrowed: need, up3, at1 });
  // 5) short of the minimum here: asked (move down or borrow); Move down takes you to the best table you can cover
  await p.evaluate(() => { const S = __bj.S; S.shark = 0; S.sharkNext = 0; S.bankroll = 600; __bj.render(); __bj.tablesAfterHand(); });
  const short = await sheets(s => s.h === 'Short for this table' ? 'Move down' : null);
  const sh = short.find(s => s.h === 'Short for this table');
  const down1 = await look();
  check('shortAsksThenMovesDown', !!sh && sh.btns.includes('Move down') && sh.btns.includes('Borrow to stay') && down1.table === 2 && down1.decks === 2, { short, down1 });
  await shot('moved-down');
  // ...and with nothing left to borrow you're cut off to the best table you can cover: $60 covers the 4-deck, $10 the 6-deck
  await p.evaluate(() => { const S = __bj.S; S.shark = 1e9; S.card = 1e9; S.bankroll = 60; S.shortAt = null; __bj.render(); __bj.tablesAfterHand(); });
  const cut = await sheets(s => goBtn(s));
  const down2 = await look();
  check('cutOffWithNothingToBorrow', cut.some(s => s.h === 'Cut off' && /4-deck table/.test(s.text)) && down2.table === 1 && down2.decks === 4, { cut, down2 });
  await p.evaluate(() => { const S = __bj.S; S.bankroll = 10; __bj.render(); __bj.tablesAfterHand(); });
  const cut2 = await sheets(s => goBtn(s));
  const down3 = await look();
  check('cutOffAgainTo6Decks', cut2.some(s => s.h === 'Cut off' && /6-deck table/.test(s.text)) && down3.table === 0 && down3.decks === 6, { cut2, down3 });
  await p.evaluate(() => { const S = __bj.S; S.shark = 0; S.sharkNext = 0; S.card = 0; __bj.render(); });
  // 6) the Tables screen later, back at the 6-deck table with $2,000: an open table you can't cover says so; moving up by hand works
  await p.evaluate(() => { __bj.S.bankroll = 2000; __bj.render(); });
  await p.click('#shoeBox'); await p.waitForTimeout(200);
  const rows1 = await p.$$eval('#tablesList .trow', rs => rs.map(r => r.innerText.replace(/\n+/g, ' | ')));
  check('tablesScreenLater', /You’re here/i.test(rows1[0]) && /Move to this table/.test(rows1[1]) && /Move to this table/.test(rows1[2]) && /You need \$2,500 to sit here/.test(rows1[3]) && /Opens at Super Whale/.test(rows1[4]), rows1);
  await shot('sheet-later');
  await p.click('#tablesList .trow:nth-child(3) button'); await p.waitForTimeout(300); await sheets();
  const byHand = await look();
  check('movedUpByHand', byHand.table === 2 && byHand.decks === 2 && byHand.sign === '$500–$25K', byHand);
  // 7) the Rules screen names the table
  await p.click('#openMenu'); await p.click('#openRules'); await p.waitForTimeout(200);
  const note = await p.textContent('#tableNote');
  check('rulesNamesTable', /2 decks|2-deck/.test(note), note); await shot('rules');
  await b.close(); cleanup();
  for (const n of Object.keys(out)) console.log((fails.includes(n) ? 'FAIL ' : 'PASS ') + n + (fails.includes(n) ? ': ' + JSON.stringify(out[n]) : ''));
  for (const e of errs) console.log('FAIL page error: ' + e.split('\n')[0]);
  const ok = !fails.length && !errs.length;
  console.log((ok ? 'PASS' : 'FAIL') + ': tables-test (pictures in ' + shots + ')');
  process.exit(ok ? 0 : 1);
})().catch(e => { console.error(e); cleanup(); console.log('FAIL: tables-test (crashed)'); process.exit(1); });
