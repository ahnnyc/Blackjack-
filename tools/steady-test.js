// Plays many hands (insurance, splits, doubles, surrender, dealer turns, out of chips) and records where
// the bottom rail and every button sit each time. The bottom panel must stay put (see the note at the end).
const { chromium } = require('playwright'); const fs = require('fs');
const dir = __dirname;
require('./page')('steady-page.html', { rules: { fence: false, warn: false }, cover: true, autoClose: true });
const isChip = l => /^(5|25|100|500|1K|5K|25K|100K|250K|1M)$/.test(l);
(async () => {
  const b = await chromium.launch(); const out = {};
  for (const [w, h] of [[390, 797], [320, 568]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto('file://' + dir + '/steady-page.html');
    await p.evaluate(() => { const r = localStorage.getItem('cg.state.v3'); });
    if (await p.isVisible('#bankStart')) await p.click('#bankStart');
    // nothing may slide the page: bringing a chip "into view" used to push the whole table up, for good (2026-12-24)
    const slid = await p.evaluate(() => { const c = document.getElementById('ctl'), top = c.getBoundingClientRect().top, o = [];
      for (const block of ['start', 'center', 'end']){ document.querySelector('.chip').scrollIntoView({ block }); o.push(Math.round(c.getBoundingClientRect().top - top)); } return o; });
    const rail = new Set(), panel = new Set(), slots = {}, phasesSeen = new Set(); let shots = 0;
    const snap = async tag => {
      const m = await p.evaluate(() => {
        const r = e => { const b = e.getBoundingClientRect(); return [Math.round(b.left), Math.round(b.top), Math.round(b.width), Math.round(b.height)].join(','); };
        const ctl = document.getElementById('ctl'), rows = [...document.querySelectorAll('#actions > *')];
        return { ctl: r(ctl), rows: rows.map(r).join(' | '), bank: r(document.getElementById('bank')),
          buttons: [...document.querySelectorAll('#actions button')].map(x => [x.textContent.replace(/\$[\d,.K]+/, '$'), r(x)]) };
      });
      rail.add(m.ctl + ' rows ' + m.rows + ' bank ' + m.bank); panel.add(m.ctl);
      for (const [l, pos] of m.buttons) (slots[l] = slots[l] || new Set()).add(pos);
      phasesSeen.add(tag);
    };
    let bigBets = 0;
    for (let round = 0; round < 30; round++) {
      await snap('betting');
      const bank = Number((await p.textContent('#bankAmt')).replace(/[^0-9.]/g, ''));
      if (bank < 5) { await snap('out of chips'); await p.screenshot({ path: require('os').tmpdir() + `/steady-out-${w}.png` }); break; }
      await require('./page').waitBuy(p); 
      // every so often bet everything, so we run out of chips at the end
      if (round >= 24) { for (const c of ['100', '25', '5']) { for (let k = 0; k < 8; k++) { const el = await p.$(`.chip:not([disabled]):text-is("${c}")`); if (!el) break; await el.click({ timeout: 3000 }).catch(() => {}); await p.waitForTimeout(60); } } }
      else { await p.waitForSelector('.chip.c100:not([disabled])', { timeout: 15000 }).catch(() => {}); await p.click('.chip.c100', { timeout: 3000 }).catch(() => {}); await p.waitForTimeout(200); }   // chips lock while the dealer shuffles
      await snap('bet placed');
      await p.click('#actions .betrow button:first-child:not([disabled])', { timeout: 15000 }).catch(() => {});
      for (let i = 0; i < 400; i++) {
        await snap(await p.evaluate(() => document.querySelector('#actions button:not([disabled])') ? 'live' : 'waiting'));
        const labels = await p.$$eval('#actions button:not([disabled]):not(.nobet)', bs => bs.map(x => x.textContent));
        if (labels.some(isChip) || labels.includes('Buy chips') || labels.includes('Leave town') || labels.includes('Start over')) break;   // out of chips ends the run
        if (!labels.length) { await p.waitForTimeout(80); continue; }
        if (labels.some(l => /^Insure|Even money/.test(l))) { await snap('insurance'); if (!shots++) await p.screenshot({ path: require('os').tmpdir() + `/steady-ins-${w}.png` }); }
        const pick = labels.includes('Split') ? 'Split' : labels.includes('Surrender') ? 'Surrender' : labels.includes('Double') && round % 3 === 0 ? 'Double' : labels.includes('Stand') ? 'Stand' : (['No insurance', 'No thanks'].find(l => labels.includes(l)) || labels[0]);
        if (pick === 'Stand' && round === 2) await p.screenshot({ path: require('os').tmpdir() + `/steady-play-${w}.png` });
        await p.click(`#actions button:not([disabled]):text-is("${pick}")`);
        if (await p.isVisible('#warnOk')) await p.click('#warnOk');
      }
      await p.waitForTimeout(400); await snap('after hand');
      if (round === 1) await p.screenshot({ path: require('os').tmpdir() + `/steady-bet-${w}.png` });
      await p.waitForTimeout(1200);
    }
    const moving = Object.fromEntries(Object.entries(slots).filter(([, v]) => v.size > 1).map(([k, v]) => [k, [...v]]));
    out[w + 'x' + h] = { panelPositions: [...panel], railPositions: rail.size, rail: [...rail].slice(0, 4), buttonsThatMoved: moving, buttonsSeen: Object.keys(slots), slid, errors: errs };
    await ctx.close();
  }
  console.log(JSON.stringify(out, null, 1)); await b.close();
  // Since 2026-12-09 the rows inside the bottom panel change by design (buttons on top, chips under them, the money
  // beside the chips or on its own line: Mike chose "2"), so what must stay put is the panel itself: same place, same
  // size, every moment, at every size. Buttons that moved are listed above for a person to look at.
  const bad = Object.entries(out).filter(([, r]) => r.panelPositions.length !== 1 || r.slid.some(Boolean) || r.errors.length).map(([k]) => k);
  console.log(bad.length ? 'FAIL: ' + bad.join(', ') : 'PASS'); process.exitCode = bad.length ? 1 : 0;
})();
