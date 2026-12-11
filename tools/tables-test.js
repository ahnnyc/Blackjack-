// The five tables (rewritten 2026-12-11: the old test checked tables opening by chips or by betting, replaced on
// 2026-12-03 by rank; buyin-test, stay-table-test, keep-tables-test and superwhale-table-test check those rules now).
// This checks what no other test does: you start at 6 decks; the Limits sign opens the list of all five tables; a table
// your rank has opened can be chosen there; and each table deals its own shoe (its number of decks) with its own chips
// and its own limits on the sign; one you can't cover can't be chosen. Usage: node tools/tables-test.js
const { chromium } = require('playwright'); const dir = __dirname;
require('./page')('tables-page.html', { hook: 'window.__bj = { get S(){ return S; }, render, applyMotion, hideSheets, TABLES };', rules: { fence: false, warn: false }, autoClose: true });
(async () => { const b = await chromium.launch(); const p = await (await b.newContext({ viewport: { width: 390, height: 797 }, isMobile: true, hasTouch: true })).newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.stack || e.message));
  await p.route(/fonts/, r => r.abort()); await p.goto('file://' + dir + '/tables-page.html'); await p.waitForTimeout(1600); await p.click('#bankStart');
  await p.evaluate(() => { __bj.S.settings.rules.motion = false; __bj.applyMotion(); __bj.hideSheets(); });
  const out = {}, fails = []; const check = (n, ok, got) => { out[n] = got; if (!ok) fails.push(n); };
  const isChip = l => /^(5|25|100|500|1K|5K|25K|100K|250K|1M)$/.test(l);
  const read = () => p.evaluate(() => ({ table: __bj.S.table, decks: __bj.S.settings.decks, sign: document.getElementById('limitsV').textContent,
    chips: [...document.querySelectorAll('#actions .chip')].map(c => c.textContent) }));
  // a hand at this table, then the shoe it was dealt from
  const look = async () => { const r = await read();
    await p.click('#actions .chip:not([disabled])', { timeout: 15000 }); await p.click('#actions button:has-text("Deal"):not([disabled])', { timeout: 15000 });
    for (let i = 0; i < 300; i++) { const l = await p.$$eval('#actions button:not([disabled])', bs => bs.map(x => x.textContent));
      if (l.some(isChip)) break; if (!l.length) { await p.waitForTimeout(40); continue; }
      const pick = l.includes('Stand') ? 'Stand' : (['No insurance', 'No thanks'].find(x => l.includes(x)) || l[0]); await p.click(`#actions button:not([disabled]):text-is("${pick}")`, { timeout: 2000 }).catch(() => {}); }
    await p.waitForTimeout(800); await p.evaluate(() => __bj.hideSheets());
    r.shoeCards = await p.evaluate(() => __bj.S.shoe && __bj.S.shoe.length); return r; };
  const list = async () => { await p.click('#limits'); await p.waitForTimeout(300); return p.$$eval('#tablesList .trow', rs => rs.map(r => r.innerText.replace(/\n/g, ' | '))); };
  const s0 = await look();
  check('startsAt6Decks', s0.table === 0 && s0.decks === 6 && s0.shoeCards === 312 && s0.chips.join() === '5,25,100', s0);
  const rows = await list();
  check('listsFiveTables', rows.length === 5, rows);
  await p.evaluate(() => __bj.hideSheets());
  // a Swordfish with $30,000 has the 4-deck and 2-deck tables open
  await p.evaluate(() => { const S = __bj.S; S.playPres = 10000; S.bankroll = 30000; __bj.hideSheets(); __bj.render(); });
  await list();
  const pick = async i => { await p.click(`#tablesList .trow:nth-child(${i + 1}) button`, { timeout: 3000 }).catch(() => {}); await p.waitForTimeout(500); await p.evaluate(() => __bj.hideSheets()); await p.waitForTimeout(300); return look(); };
  const t4 = await pick(1);
  check('fourDeckTable', t4.table === 1 && t4.decks === 4 && t4.shoeCards === 208 && /\$25/.test(t4.sign) && t4.chips.includes('5K') && !t4.chips.includes('5'), t4);
  await list(); const t2 = await pick(2);
  check('twoDeckTable', t2.table === 2 && t2.decks === 2 && t2.shoeCards === 104 && /\$500/.test(t2.sign) && t2.chips.includes('25K'), t2);
  // the 1-deck table needs a Whale: a Swordfish can't choose it
  await list(); const t1 = await pick(3);
  check('rankKeepsOneDeckShut', t1.table === 2, t1);
  await list(); const back = await pick(0);
  check('backTo6Decks', back.table === 0 && back.decks === 6 && back.shoeCards === 312 && back.chips.join() === '5,25,100', back);
  out.errors = errs; if (errs.length) fails.push('errors');
  console.log(JSON.stringify(out, null, 1)); console.log(fails.length ? 'FAIL: ' + fails.join(', ') : 'PASS');
  await b.close(); require('fs').unlinkSync(dir + '/tables-page.html'); process.exitCode = fails.length ? 1 : 0; })();
