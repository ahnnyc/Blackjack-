// How each offer turned out (Mike, 2026-12-23: "I'd like an outcome for each offer", "Show the outcome right after player our purchases"):
// all 124 (86 until 2026-12-26) have one; it comes straight after Buy, stays until OK is tapped, and only then the money counts down and the rank rolls up;
// the purchase is safe if the game is closed while it shows; every card fits a 320 x 568 screen. Usage: node tools/outcomes-test.js [folder for pictures]
const { chromium } = require('playwright');
const url = require('./page')('oc-page.html', { cover: true, rules: { warn: false }, hook: 'window.__bj = { get S(){ return S; }, OFFERS, fenceOffer, showOutcome, hideSheets, render, prestige };' });
(async () => {
  const b = await chromium.launch(), fails = [], out = {}; const check = (n, ok, got) => { out[n] = got; if (!ok) fails.push(n); };
  const p = await (await b.newContext({ viewport: { width: 320, height: 568 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })).newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message)); await p.route(/fonts\./, r => r.abort()); await p.goto(url); await p.waitForTimeout(900);
  if (await p.isVisible('#bankStart')) await p.click('#bankStart');
  const list = await p.evaluate(() => __bj.OFFERS.filter(o => /^[vh]\d\d$/.test(o.id)).map(o => [o.id, o.out || '']));
  check('allHaveOne', list.length === 124 && list.every(x => x[1].length > 20) && new Set(list.map(x => x[1])).size === 124, list.length);
  const odd = list.map(x => x[1]).join(' ').match(/\b(dinner|lunch|breakfast|supper|meals?|food|ate|eat|he|she|him|her|his)\b/gi);
  check('noFoodNorHeShe', !odd, odd);
  const ready = () => p.evaluate(() => { const S = __bj.S; S.settings.rules.stay = false; S.clubCard = { t: 1, fp: 0, up: 6 }; S.bankroll = 5000; __bj.hideSheets(); __bj.render(); });
  const now = () => p.evaluate(() => { const f = document.getElementById('fenceSheet'), t = i => document.getElementById(i).textContent; return { sheet: f.hidden ? '' : [t('fenceCat'), t('fenceH'), t('fenceText'), [...f.querySelectorAll('#fenceBtns button')].map(x => x.textContent).join('/')].join(' | '),
    roll: !document.getElementById('reveal').hidden, bank: __bj.S.bankroll, pres: __bj.prestige(), msg: t('msg') }; });
  await ready(); await p.waitForTimeout(500);
  const p0 = (await now()).pres; await p.evaluate(() => __bj.fenceOffer(__bj.OFFERS.find(o => o.id === 'h02'))); await p.waitForTimeout(900);
  await p.click('#fenceBtns button.take'); await p.waitForTimeout(150); const a = await now();
  check('straightAfterBuy', /^How it went \| Two dozen peonies in your room \| .*You could smell them from the hallway.* \| OK$/.test(a.sheet) && a.bank === 5000 - 28 && a.pres > p0, a);
  await p.waitForTimeout(6000); const c = await now(); check('staysUntilTapped', c.sheet === a.sheet && !c.roll, c.roll);
  if (process.argv[2]) await p.screenshot({ path: process.argv[2] + '/outcome.png' });
  await p.click('#fenceBtns button'); await p.waitForTimeout(700); const d = await now();
  check('thenTheRollUp', !d.sheet && d.roll && d.msg.startsWith('You bought two dozen peonies in your room for $28.') && d.bank === a.bank && d.pres === a.pres, d);
  if (process.argv[2]) await p.screenshot({ path: process.argv[2] + '/outcome-after.png' });
  await p.waitForTimeout(6000); check('onlyOnce', !(await now()).sheet, '');
  // betting works again once it has played out
  await p.click('.chip:not([disabled])', { timeout: 15000 }); check('canBet', await p.evaluate(() => __bj.S.bet > 0), '');
  // closed while the card shows: paid once, ranked once, the game carries on
  await p.evaluate(() => __bj.fenceOffer(__bj.OFFERS.find(o => o.id === 'h05'))); await p.waitForTimeout(900); const e0 = await now(); await p.click('#fenceBtns button.take'); await p.waitForTimeout(500); const e = await now();
  await p.reload(); await p.waitForTimeout(1500); const f = await now(); check('safeWhenClosed', Math.abs(e0.bank - 35 - e.bank) < 0.01 && f.pres === e.pres && !/How it went/.test(f.sheet), [e0.bank, e.bank, f.bank]);
  const bad = []; await ready(); for (const [id, text] of list){ const r = await p.evaluate(async id => { __bj.hideSheets(); __bj.showOutcome(__bj.OFFERS.find(o => o.id === id), null); await new Promise(r => requestAnimationFrame(r));
      const pn = document.querySelector('#fenceSheet .panel'), bt = document.querySelector('#fenceBtns button').getBoundingClientRect(), bl = document.querySelector('.o-blurb');
      return [bl.textContent, pn.scrollHeight - pn.clientHeight, bt.bottom <= innerHeight && bt.height >= 44, parseFloat(getComputedStyle(bl).fontSize)]; }, id);
    if (r[0] !== text || r[1] > 1 || !r[2] || r[3] < 16) bad.push([id, ...r]); }
  check('cardsFit', !bad.length, bad.slice(0, 4));
  check('noErrors', !errs.length, errs); await b.close();
  console.log(JSON.stringify(out)); console.log(fails.length ? 'FAIL: ' + fails.join(', ') : 'PASS'); process.exit(fails.length ? 1 : 0);
})();
