// After a purchase, one thing at a time (Mike, 2026-12-24: "first show the roll-up of points to rank, and then animate the rank status
// bar growing after the points fly into the status bar"): every frame is watched, and the bar may not move while the points count or
// fly; it grows once they land, to where you now stand. Also: an outcome's card, a rental, a tiny gain, a tap mid-count, dealing
// before they fly (no flight, the bar still grows), the first day's full bar, a phone 320 wide, and Animations off. A message that was waiting (moved up a table) comes only when the bar has finished.
// Sounds (Mike, 2026-12-24: "a sound effect when the points go to the bar and the bar grows"): a rush as they fly, then a climbing chime as the bar grows; none where nothing flies or grows.
// Usage: node tools/points-fly-test.js [folder for pictures]
const { chromium } = require('playwright'); const shots = process.argv[2];
const url = require('./page')('pf-page.html', { cover: true, rules: { warn: false }, hook: 'window.__bj = { get S(){ return S; }, OFFERS, LEVELS, fenceOffer, hideSheets, render, applyMotion, prestige, FIRST_DAY_HOLD, luck: v => { RANK_LUCK.roll = () => v; } };' });
const CASES = [
  { n: 'outcome', id: 'h02', pres: 2000, rank: 1, luck: 1, shoot: true }, { n: 'small phone', id: 'h02', pres: 4400, rank: 1, luck: 1, w: 320, h: 568 }, { n: 'sideways', id: 'h02', pres: 2000, rank: 1, luck: 1, w: 667, h: 375 },
  { n: 'rental', kind: 'save', pres: 2000, rank: 1, luck: .5 }, { n: 'tiny gain', id: 'h02', pres: 60000, rank: 4, luck: 0 },
  { n: 'a message waiting', id: 'h02', pres: 2000, rank: 1, luck: 1, bank: 1e5, waits: true }, { n: 'tap mid-count', kind: 'save', pres: 1200, rank: 1, luck: 1, act: 'tap' }, { n: 'deal before flight', id: 'h02', pres: 1200, rank: 1, luck: 1, act: 'deal' },
  { n: 'first day fills', id: 'v07', pres: 985, rank: 0, luck: 1, day1: true }, { n: 'animations off', id: 'h02', pres: 2000, rank: 1, luck: 1, still: true }];
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), fails = [], errs = [];
  const one = async c => {
    const p = await (await b.newContext({ viewport: { width: c.w || 390, height: c.h || 844 }, deviceScaleFactor: shots ? 2 : 1, isMobile: true, hasTouch: true })).newPage();
    p.on('pageerror', e => errs.push(c.n + ': ' + e.message)); await p.route(/fonts\./, r => r.abort()); await p.goto(url); await p.waitForTimeout(1000);
    if (await p.isVisible('#bankStart')) await p.click('#bankStart'); await p.waitForTimeout(300);
    await p.evaluate(c => { const S = __bj.S; Object.assign(S.settings.rules, { motion: !c.still, dealerTalk: false }); __bj.applyMotion(); if (c.day1) __bj.FIRST_DAY_HOLD.on = true; S.fenceLast = 1e9; S.clubCard = { t: 1, fp: 0, up: 6 }; S.bankroll = c.bank || 950; S.lineChecked = 2;
      S.presHigh = 0; S.playPres = c.pres; S.level = S.gifted = c.rank; __bj.luck(c.luck); __bj.hideSheets(); __bj.render(); __bj.hideSheets();
      if (c.act === 'deal'){ S.bet = 50; __bj.render(); }
      __bj.fenceOffer(__bj.OFFERS.find(o => c.id ? o.id === c.id : o.kind === c.kind && o.price < 900 && !o.keep && !o.retired && o.rank <= c.rank)); }, c); await p.waitForTimeout(900);
    const p0 = await p.evaluate(() => { const $ = i => document.getElementById(i); window.__f = []; window.__soundLog = []; const x = () => { const t = $('rbMid').getBoundingClientRect(), k = $('rbK').getBoundingClientRect(); return +((k.left + k.width / 2 - t.left) / t.width * 100).toFixed(2); };
      const look = () => { const fl = document.querySelector('.fly-pts'), r = fl && fl.getBoundingClientRect(), k = $('rbK').getBoundingClientRect(); __f.push({ t: performance.now(), box: $('reveal').hidden || $('reveal').classList.contains('out') ? '' : $('revealBig').textContent, fly: fl ? fl.textContent : '', gap: r ? Math.hypot(r.left + r.width / 2 - k.left - k.width / 2, r.top + r.height / 2 - k.top - k.height / 2) : null, inside: !r || r.left >= -1 && r.right <= innerWidth + 1 && r.top >= -1, x: x(), n: $('rbN').textContent, sheet: $('fenceSheet').hidden ? '' : $('fenceH').textContent }); requestAnimationFrame(look); }; look(); return __bj.prestige(); });
    await p.click('#fenceBtns button.take'); await p.waitForTimeout(400);
    if (/^How it went/i.test(await p.innerText('#fenceCat').catch(() => '')) && await p.isVisible('#fenceBtns')) await p.click('#fenceBtns button');
    const shot = async (when, name) => { await p.waitForFunction(when, null, { timeout: 15000, polling: 'raf' }); if (shots && c.shoot) await p.screenshot({ path: shots + '/' + name + '.png' }); };
    if (!c.still){ await p.waitForFunction(() => !document.getElementById('reveal').hidden, null, { timeout: 9000 });
      if (c.act === 'tap'){ await p.waitForTimeout(1500); await p.click('#reveal'); }
      if (c.act === 'deal'){ const d = p.locator('#actions button', { hasText: /^(Deal|Repeat last bet|Place your bet|Bet at least)/ }); await d.waitFor({ state: 'visible', timeout: 20000 }); await d.click(); }
      if (c.shoot){ await p.waitForTimeout(1600); await shot(() => true, '1-counting'); await shot(() => { const f = __f[__f.length - 1]; return f.fly && f.gap < 190; }, '2-flying'); await shot(() => { const f = __f, n = f.length - 1; return !f[n].fly && f[n].x - f[0].x > .8; }, '3-growing'); } }
    await p.waitForFunction(n => { const f = __f, l = f[f.length - 1], w = f.filter(x => l.t - x.t < 1500); return l.t - f[0].t > n && !l.fly && w.every(x => x.x === l.x && x.n === l.n && !x.fly) && f.some(x => x.n !== f[0].n); }, 3000, { timeout: 40000 }).catch(() => fails.push(c.n + ' never settled'));
    if (shots && c.shoot) await p.screenshot({ path: shots + '/4-done.png' });
    const { f, p1, snd } = await p.evaluate(() => ({ f: __f, p1: __bj.prestige(), snd: __soundLog })); await p.close();
    const a = f[0], z = f[f.length - 1], flew = f.filter(x => x.fly), first = f.findIndex(x => x.x !== a.x || x.n !== a.n), last = f.map(x => !!x.fly).lastIndexOf(true), gain = '+' + Math.round(p1 - p0).toLocaleString('en-US') + ' prestige', bad = [];
    const nums = f.slice(first).map(x => +x.n.split('/')[0].replace(/\D/g, '')).filter((v, i) => f[first + i].n), xs = f.slice(first).map(x => x.x);
    { const of = k => snd.filter(x => x.name === k).map(x => x.at), fl = of('fly'), gr = of('grow'), near = (a, t, by) => a.length === 1 && Math.abs(a[0] - t) < by;
      if (flew.length ? !near(fl, flew[0].t, 200) : fl.length) bad.push('flight sound ' + fl.length); if (c.still ? gr.length : !near(gr, flew.length ? flew[flew.length - 1].t : f[first].t, 250)) bad.push('bar sound ' + gr.length); }
    if (c.still || c.act === 'deal'){ if (flew.length) bad.push('flew'); } else {
      if (!flew.length || flew.some(x => x.fly !== gain)) bad.push('flight ' + (flew[0] || {}).fly + ' not ' + gain); if (first <= last) bad.push('bar moved before the points landed');
      if (flew.length && flew[flew.length - 1].gap > 15) bad.push('landed ' + flew[flew.length - 1].gap + ' from the bar'); if (flew.some(x => !x.inside)) bad.push('off screen'); }
    if (!c.still){ const boxed = f.filter(x => x.box); if (!boxed.length || !/^\+0 prestige/.test(boxed[0].box)) bad.push('no count'); if (f.slice(0, first).filter(x => x.box).length < boxed.length - 2) bad.push('bar moved under the count');
      if (xs.some((v, i) => i && v < xs[i - 1] - .05)) bad.push('bar went back'); if (nums.some((v, i) => i && v < nums[i - 1])) bad.push('points went back');
      if (new Set(xs).size < (c.n === 'tiny gain' ? 1 : 5)) bad.push('bar did not glide ' + new Set(xs).size); }
    if (c.act === 'tap' && !f.some(x => x.box && x.box[1] !== '0' && !x.box.startsWith(gain))) bad.push('not mid-count');
    const over = f.slice(f.findIndex(x => x.box)).findIndex(x => x.sheet); if (!!c.waits !== over >= 0) bad.push('message ' + over); if (c.waits && f.slice(0, f.findIndex(x => x.box) + over).slice(-1)[0].n !== z.n) bad.push('message came over the bar');
    if (c.day1 ? z.n !== '' || z.x < 95 : z.n.split(' /')[0] !== Math.round(p1).toLocaleString('en-US')) bad.push('ends at ' + z.n + ' x ' + z.x);
    if (!(z.x > a.x) && c.n !== 'tiny gain') bad.push('bar no longer than before');
    console.log((bad.length ? 'FAIL ' : 'PASS ') + c.n + ': ' + gain + ', bar ' + a.x + '% to ' + z.x + '%, ' + a.n + ' to ' + (z.n || 'full') + (bad.length ? ' ' + bad.join('; ') : '')); if (bad.length) fails.push(c.n);
  };
  const q = CASES.slice(); await Promise.all([1, 2, 3].map(async () => { while (q.length) { const c = q.shift(); await one(c).catch(e => { fails.push(c.n); console.log('FAIL ' + c.n + ': ' + e.message.split('\n')[0]); }); }; }));
  if (errs.length) fails.push('errors ' + errs.join(' / ')); await b.close(); require('fs').unlinkSync(__dirname + '/pf-page.html');
  console.log(fails.length ? 'FAIL ' + fails.join(', ') : 'PASS all'); process.exit(fails.length ? 1 : 0);
})();
