// Recreates the iPhone fault: the normal save loses everything after the starting bankroll.
const { chromium, devices } = require('playwright');
// Usage: node tools/lost-save-test.js [address]; with none it serves its own copy (2026-12-11).
(async () => {
  const site = process.argv[2] ? null : await require('./serve')(), url = process.argv[2] || site.url;
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['iPhone 13'] });
  await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() !== 'log' && !m.text().includes('ERR_FAILED')) errs.push(m.type() + ': ' + m.text()); });
  await p.goto(url);
  if (await p.isVisible('#bankStart')) await p.click('#bankStart');
  await p.waitForTimeout(300);
  const oldState = await p.evaluate(() => localStorage.getItem('cg.state.v3'));   // what the iPhone kept
  let played = 0;
  for (let i = 0; i < 600 && played < 5; i++) {
    if (await p.isVisible('#fenceSheet')) { await p.click('#fenceBtns button.take, #fenceBtns button:last-child'); await p.waitForTimeout(300); continue; }   // a message between hands (2026-12-11)
    const labels = await p.$$eval('#actions button:not([disabled])', bs => bs.map(x => x.textContent));
    if (!labels.length) { await p.waitForTimeout(80); continue; }
    if (labels.some(l => /^(Deal|Repeat last bet|Place your bet|Bet at least)/.test(l))) { const bets = labels.some(l => /Repeat last bet/.test(l)); await p.click('#actions .betrow button:first-child'); if (!bets) played++; continue; }   // red: it puts the last bet down first
    if (labels.some(l => /^(5|25|100|500|1K)$/.test(l))) { await p.click('#actions .chip:not([disabled])'); continue; }
    const pick = ['Stand', 'No insurance', 'No thanks'].find(l => labels.includes(l)) || labels[0];
    await p.click(`#actions button:not([disabled]):text-is("${pick}")`); if (await p.isVisible('#warnOk')) await p.click('#warnOk');
  }
  // finish the last hand, however slow the machine: at 100 tries (8 s) it could give up while a win was still being paid,
  // and read the chips before they landed ($987.50 for $1,037.50, 2026-12-22)
  // Repeat last bet (.nobet) comes alive before the chips land, so only the bet chips say the hand is over (2026-12-29)
  let over = false;
  for (let i = 0; i < 600 && !over; i++) {
    if (await p.isVisible('#fenceSheet')) { await p.click('#fenceBtns button.take, #fenceBtns button:last-child'); await p.waitForTimeout(300); continue; }   // a message between hands (2026-12-11)
    const labels = await p.$$eval('#actions button:not([disabled]):not(.nobet)', bs => bs.map(x => x.textContent));
    if (labels.some(l => /^(5|25|100|500|1K)$/.test(l) || /^(Deal|Repeat last bet|Place your bet|Bet at least)/.test(l) || l.startsWith('Rebet'))) { over = true; break; }
    if (!labels.length) { await p.waitForTimeout(80); continue; }
    const pick = ['Stand', 'No insurance', 'No thanks'].find(l => labels.includes(l)) || labels[0];
    await p.click(`#actions button:not([disabled]):text-is("${pick}")`); if (await p.isVisible('#warnOk')) await p.click('#warnOk');
  }
  if (!over) throw new Error('the last hand never finished');
  // the chips count up after a win: wait until the number on screen stops moving (read mid-count it was $1,014.64 for $1,015, 2026-12-15)
  const settle = async pg => { let last = null; for (let k = 0; k < 40; k++){ await pg.waitForTimeout(250); const t = await pg.textContent('#bankAmt'); if (t === last) return; last = t; } };
  await p.waitForTimeout(800); await settle(p);
  const before = await p.evaluate(() => ({ bank: document.querySelector('#bankAmt').textContent, hands: JSON.parse(localStorage.getItem('cg.history.v2') || '[]').length }));
  before.idb = await p.evaluate(() => new Promise(res => { const r = indexedDB.open('compulsive-gambler'); r.onsuccess = () => { const t = r.result.transaction(['kv','rounds']); const c = t.objectStore('rounds').count(); const k = t.objectStore('rounds').getAllKeys(); t.oncomplete = () => { res({ rounds: c.result, keys: k.result }); r.result.close(); }; }; }));
  // the fault: normal save rolls back to just after choosing the bankroll
  await p.close();
  const p2 = await ctx.newPage(); p2.on('pageerror', e => errs.push(e.message));
  await p2.addInitScript(s => { localStorage.setItem('cg.state.v3', s); localStorage.removeItem('cg.history.v2'); }, oldState);
  await p2.goto(url); await p2.waitForTimeout(1500); await settle(p2);
  const rolledBack = oldState;
  const after = await p2.evaluate(() => ({ bank: document.querySelector('#bankAmt').textContent, hands: JSON.parse(localStorage.getItem('cg.history.v2') || '[]').length, bankSheetOpen: !document.querySelector('#bankSheet').hidden }));
  for (let i = 0; i < 5 && await p2.isVisible('#fenceSheet'); i++) { await p2.click('#fenceBtns button.take, #fenceBtns button:last-child'); await p2.waitForTimeout(300); }   // Welcome back
  await p2.click('#openMenu'); await p2.click('#openRecord'); await p2.waitForTimeout(300);
  const listed = await p2.$$eval('#log .entry', es => es.length);
  console.log(JSON.stringify({ before, after, listedInRecord: listed, errors: errs }));
  await b.close(); if (site) await site.close();
  // the game must recover from its backup: same chips, same hands, all of them in the Record, no starting-money screen
  const ok = after.bank === before.bank && after.hands === before.hands && listed >= before.hands && !after.bankSheetOpen && !errs.length;
  console.log(ok ? 'PASS' : 'FAIL'); process.exitCode = ok ? 0 : 1;
})();
