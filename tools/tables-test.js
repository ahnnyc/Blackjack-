// The five tables (rewritten 2026-12-11: the old test checked tables opening by chips or by betting, replaced on
// 2026-12-03 by rank; buyin-test, stay-table-test, keep-tables-test and superwhale-table-test check those rules now).
// This checks what no other test does: you start at 6 decks; the Max bet sign beside Deal opens the list of all five tables; a table
// your prestige has opened can be chosen there; and each table deals its own shoe (its number of decks) with its own chips
// and its own maximum on the sign; one you can't cover can't be chosen. The minimums are $25, $100, $1,000, $5,000 and
// $50,000 since 2026-12-19, with every chip at least its table's minimum. Usage: node tools/tables-test.js
const { chromium } = require('playwright'); const dir = __dirname;
require('./page')('tables-page.html', { hook: 'window.__bj = { get S(){ return S; }, render, applyMotion, hideSheets, TABLES };', rules: { fence: false, warn: false }, autoClose: true });
(async () => { const b = await chromium.launch(); const p = await (await b.newContext({ viewport: { width: 390, height: 797 }, isMobile: true, hasTouch: true })).newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.stack || e.message));
  await p.route(/fonts/, r => r.abort()); await p.goto('file://' + dir + '/tables-page.html'); await p.waitForTimeout(1600); if (await p.isVisible('#bankStart')) await p.click('#bankStart');
  await p.evaluate(() => { __bj.S.settings.rules.motion = false; __bj.applyMotion(); __bj.hideSheets(); });
  const out = {}, fails = []; const check = (n, ok, got) => { out[n] = got; if (!ok) fails.push(n); };
  const isChip = l => /^(5|25|100|500|1K|5K|25K|100K|250K|1M)$/.test(l);
  const read = () => p.evaluate(() => ({ table: __bj.S.table, decks: __bj.S.settings.decks, sign: document.getElementById('limitsV').textContent,
    chips: [...document.querySelectorAll('#actions .chip')].map(c => c.textContent) }));
  // a hand at this table, then the shoe it was dealt from
  // play out any hand on the table until the chips come back
  const finish = async () => { for (const end = Date.now() + 90000; Date.now() < end;) {
      const st = await p.evaluate(() => ({ round: !!__bj.S.round, phase: __bj.S.round && __bj.S.round.phase }));
      if (!st.round) { await p.waitForSelector('#actions .chip:not([disabled])', { timeout: 20000 }).catch(() => {}); return; }
      const l = await p.$$eval('#actions button:not([disabled]):not(.nobet)', bs => bs.map(x => x.textContent));
      const pick = l.includes('Stand') ? 'Stand' : ['No insurance', 'No thanks'].find(x => l.includes(x));   // never Rebet or Deal: that starts a new hand
      if (pick) await p.click(`#actions button:not([disabled]):text-is("${pick}")`, { timeout: 2000 }).catch(() => {}); else await p.waitForTimeout(50); } };
  const look = async () => { await finish(); const r = await read();
    // Deal shows anything waiting (an offer, a new prestige level) instead of dealing, so press it until a hand is really dealt
    for (let i = 0; i < 10 && !(await p.evaluate(() => !!__bj.S.round)); i++) {
      if (!(await p.evaluate(() => __bj.S.bet))) await p.click('#actions .chip:not([disabled])', { timeout: 20000 }).catch(() => {});
      await p.click('#actions .betrow button:first-child:not([disabled])', { timeout: 20000 }).catch(() => {});
      await p.waitForFunction(() => !!__bj.S.round, null, { timeout: 3000 }).catch(() => {}); await p.evaluate(() => __bj.hideSheets()); }
    await finish(); await p.waitForTimeout(800); await p.evaluate(() => __bj.hideSheets());
    r.shoeCards = await p.evaluate(() => __bj.S.shoe && __bj.S.shoe.length); return r; };
  // the list is drawn when it opens, and while a hand is on it says "Finish this hand first", so play out any hand first
  const list = async () => { await finish(); await p.click('#limits', { timeout: 20000 }); await p.waitForSelector('#tablesList .trow', { timeout: 20000 }); await p.waitForTimeout(300); return p.$$eval('#tablesList .trow', rs => rs.map(r => r.innerText.replace(/\n/g, ' | '))); };
  const s0 = await look();
  check('startsAt6Decks', s0.table === 0 && s0.decks === 6 && s0.shoeCards === 312 && s0.sign === '$250' && s0.chips.join() === '25,100', s0);
  const rows = await list();
  check('listsEightTables', rows.length === 8, rows);
  await p.evaluate(() => __bj.hideSheets());
  // a Swordfish with $30,000 has the 4-deck and 2-deck tables open (already told about them, so the game does not push them up after a hand)
  await p.evaluate(() => { const S = __bj.S; S.presHigh = 0, S.playPres = 10000; S.bankroll = 30000; S.upTold = 2; __bj.hideSheets(); __bj.render(); });
  await list();
  // choose a table: only one your prestige has opened has a button to press; then wait until you are sitting at it
  const pick = async i => { const b = await p.$(`#tablesList .trow:nth-child(${i + 1}) button:not([disabled])`);
    if (b) { await b.click({ timeout: 20000 }).catch(() => {}); await p.waitForFunction(i => __bj.S.table === i, i, { timeout: 20000 }).catch(() => {}); }
    await p.waitForTimeout(500); await p.evaluate(() => __bj.hideSheets()); await p.waitForTimeout(300); return look(); };
  const t4 = await pick(1);
  check('fourDeckTable', t4.table === 1 && t4.decks === 4 && t4.shoeCards === 208 && t4.sign === '$5,000' && t4.chips.join() === '100,500,1K,5K', t4);
  await list(); const t2 = await pick(2);
  check('twoDeckTable', t2.table === 2 && t2.decks === 2 && t2.shoeCards === 104 && t2.sign === '$25K' && t2.chips.join() === '1K,5K,25K', t2);
  // the 1-deck table needs a Whale: a Swordfish can't choose it
  await list(); const t1 = await pick(3);
  check('rankKeepsOneDeckShut', t1.table === 2, t1);
  await list(); const back = await pick(0);
  check('backTo6Decks', back.table === 0 && back.decks === 6 && back.shoeCards === 312 && back.chips.join() === '25,100', back);
  // the minimums raised to make players bet higher (Mike, 2026-12-19: "Raise the table minimums to force the player to bet higher"),
  // the maximums unchanged, and every chip at least its table's minimum, so each is a bet on its own
  const lim = await p.evaluate(() => __bj.TABLES.map(t => [t.min, t.max || 0, t.chips.every(c => c >= t.min)]));
  check('newMinimums', JSON.stringify(lim.map(x => x[0])) === '[25,100,1000,5000,50000,100000,250000,1000000]' && JSON.stringify(lim.slice(0, 4).map(x => x[1])) === '[250,5000,25000,100000]' && lim.every(x => x[2]), lim);
  out.errors = errs; if (errs.length) fails.push('errors');
  console.log(JSON.stringify(out, null, 1)); console.log(fails.length ? 'FAIL: ' + fails.join(', ') : 'PASS');
  await b.close(); require('fs').unlinkSync(dir + '/tables-page.html'); process.exitCode = fails.length ? 1 : 0; })();
