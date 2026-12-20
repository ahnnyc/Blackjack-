// A purchase on the first day, once Minnow is earned but held until day 2, shows its real rank boost (Mike, 2026-12-11:
// "I'm buying goods with 0 rank boost. That's wrong."). It used to be measured toward Minnow, already past, so it showed +0%.
// Plays a real first day at $250 with the hold on until Minnow is earned and held, then offers a thing and buys it: the offer's
// range and the reveal must count toward Barracuda (not zero) and say it counts from day 2. Then plays on into day 2: the bar
// must open on Minnow with the boost already on it.
// Usage: node tools/first-day-boost-test.js [shotsdir]
const { chromium } = require('playwright'); const shots = process.argv[2];
const url = require('./page')('fdb-page.html', { hook: 'FIRST_DAY_HOLD.on = true; window.__bj = { get S(){ return S; }, OFFERS, LEVELS, fenceOffer, hideSheets, render, applyMotion, prestige, rankNo, rankPct, handsThisGame, lineOf, owns, RANK_LUCK };', rules: { warn: false } });
const isChip = l => /^(5|25|100|250|500|1K|5K|25K|100K)$/.test(l);
(async () => {
  const b = await chromium.launch();
  const fails = []; const check = (n, ok, got) => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : ' ' + JSON.stringify(got))); if (!ok) fails.push(n); };
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })).newPage();
  await p.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(url); await p.waitForTimeout(1500); await p.click('#bankStart'); await p.waitForTimeout(400);
  await p.evaluate(() => { const S = __bj.S; S.settings.rules.motion = false; __bj.applyMotion(); S.bankroll = 3000; S.fenceLast = 1e9; __bj.render(); __bj.hideSheets(); });   // no random offers between hands: one arriving after the table clears (2026-12-14) would cover Deal
  const clear = () => p.evaluate(() => { __bj.hideSheets(); document.querySelectorAll('.sheet').forEach(s => s.hidden = true); });
  const hand = async () => {
    await clear();
    await p.evaluate(() => { const S = __bj.S; if (S.bankroll < 1000) S.bankroll = 3000; S.bet = 250; __bj.render(); });
    if (!(await p.isVisible('#actions button:has-text("Deal")'))) { await p.waitForTimeout(200); return; }
    await p.click('#actions button:has-text("Deal")');
    for (let j = 0; j < 300; j++){
      const labels = await p.$$eval('#actions button:not([disabled])', bs => bs.map(x => x.textContent));
      if (labels.some(isChip) || labels.includes('Borrow')) break;
      if (!labels.length){ await p.waitForTimeout(40); continue; }
      const pick = ['No insurance', 'No thanks'].find(l => labels.includes(l)) || (labels.includes('Stand') ? 'Stand' : labels[0]);
      await p.click(`#actions button:not([disabled]):text-is("${pick}")`);
    }
    await p.waitForTimeout(300);
  };
  const st = () => p.evaluate(() => ({ n: __bj.handsThisGame(), r: __bj.rankNo(), line: __bj.lineOf(__bj.prestige()), to: document.getElementById('rbTo').textContent, bar: document.getElementById('levelPct').dataset.pc }));
  // betting barely raises rank since 2026-12-12 (every $100 earns $1), so the day starts just short of Minnow: a few hands earn it
  await p.evaluate(() => { __bj.S.presHigh = 0, __bj.S.playPres = 990; });
  let s = await st();
  for (let i = 0; i < 74 && !(s.line >= 1 && s.r === 0); i++){ await hand(); s = await st(); }
  check('heldOnDay1', s.line >= 1 && s.r === 0 && s.n < 75, s);
  if (s.line >= 1 && s.r === 0){
    // a thing to keep the player can afford, offered now
    const id = await p.evaluate(() => { const S = __bj.S; S.bankroll = 5000; __bj.render();
      const o = __bj.OFFERS.find(o => o.kind === 'rank' && !o.clubOnly && !o.excl && !o.retired && o.rank <= 1 && o.price >= 100 && o.price <= 2000 && !__bj.owns(o.id)); return o && o.id; });
    await p.evaluate(() => { __bj.RANK_LUCK.roll = () => 2 / 3; });   // the middle of the range
    await p.evaluate(id => __bj.fenceOffer(__bj.OFFERS.find(o => o.id === id)), id);
    await p.waitForSelector('#fenceSheet:not([hidden])', { timeout: 5000 }).catch(() => {}); await p.waitForTimeout(300);   // an offer waits for the table to clear (2026-12-14)
    const offer = await p.innerText('#fenceText');
    const m = offer.match(/Worth (?:at least )?([\d,]+)(?: to ([\d,]+))? pts toward Barracuda, from day 2/);   // in points since 2026-12-19
    check('offerRangeTowardBarracuda', !!m && +(m[2] || m[1]).replace(/,/g, '') > 0, offer);
    const p0 = await p.evaluate(() => __bj.prestige());
    await p.click('#fenceBtns button:last-child'); await p.waitForTimeout(900);
    const rv = await p.evaluate(() => { const r = document.getElementById('reveal'); return r.hidden ? null : { big: document.getElementById('revealBig').innerText, sub: document.getElementById('revealSub').innerText,
      bigPx: parseFloat(getComputedStyle(document.getElementById('revealBig')).fontSize), subPx: parseFloat(getComputedStyle(document.getElementById('revealSub')).fontSize) }; });
    const msg = await p.evaluate(() => (document.body.innerText.match(/You bought[^\n]*/) || [''])[0]);
    if (shots && rv) await p.screenshot({ path: shots + '/first-day-boost.png' });
    const got = rv && +(rv.big.match(/\+([\d,]+) pts/) || [0, '0'])[1].replace(/,/g, '');
    check('revealNotZero', got > 0 && /toward Barracuda/.test(rv.big), rv);
    check('revealSaysDay2', rv && /Counts from day 2/.test(rv.sub), rv);
    check('revealReadable', rv && rv.bigPx >= 16 && rv.subPx >= 16, rv);
    check('messageSaysDay2', /\+[1-9][\d,]* pts toward Barracuda, counts from day 2/.test(msg), msg);
    check('barStillMinnowOnDay2', (await st()).to === 'Minnow on day 2', await st());
    console.log('bought ' + id + ' on hand ' + s.n + ': ' + (rv && rv.big) + ' / ' + (rv && rv.sub) + ' | offer said: ' + (m && m[0]));
    // into day 2: Minnow, with that progress already on the bar
    for (let i = 0; i < 110 && (await st()).n < 75; i++) await hand();
    await clear(); await p.evaluate(() => __bj.render());
    const d2 = await p.evaluate(() => ({ r: __bj.rankNo(), to: document.getElementById('rbTo').textContent, bar: +document.getElementById('levelPct').dataset.pc, pc: __bj.rankPct(), pts: Math.round(__bj.prestige()).toLocaleString('en-US'), shown: document.getElementById('rbN').textContent }));
    check('day2Minnow', d2.r >= 1 && /^Barracuda|^Swordfish|^Shark/.test(d2.to), d2);
    check('day2BarHasProgress', d2.bar > 0 && d2.shown === d2.pts + ' / 5,000 pts', d2);
    console.log('day 2: ' + JSON.stringify(d2) + ' (prestige before buying ' + p0 + ')');
  }
  check('noErrors', !errs.length, errs);
  console.log(fails.length ? 'FAIL ' + fails.join(', ') : 'PASS all'); await b.close(); process.exit(fails.length ? 1 : 0);
})();
