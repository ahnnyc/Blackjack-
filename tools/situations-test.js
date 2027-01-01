// Situations in place of offers (Mike, 2027-01-01): what comes up, saying yes or no, the news later, bills that wait, prestige that can
// drop but never a level, and nothing twice until the whole level has been seen, across games.
const { chromium } = require('playwright');
const fs = require('fs');
const hook = 'window.__bj = { get S(){ return S; }, set S(v){ S = v; }, SITS, OFFERS, LEVELS, sitKey, sitId, drawSit, showSit, takeSit, sitNews, sitReady, sitPts, sitBack, sitCost, addPres, prestige, rankNo, fenceAfterHand, newGame, migrate, hasCard, render, hideSheets, history, get q(){ return sheetQueue; }, MSG_CLEAR };';
const url = require('./page')('sittest-page.html', { hook });
let bad = 0; const ok = (c, m, x = '') => { if (!c) bad++; console.log((c ? 'ok   ' : 'FAIL ') + m, x); };
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 390, height: 844 } }), errs = [];
  p.on('pageerror', e => errs.push(e.message)); await p.route(/fonts/, r => r.abort()); await p.goto(url); await p.waitForTimeout(1500);
  const ev = (f, a) => p.evaluate(f, a), txt = () => p.textContent('#fenceSheet .panel'), vis = () => p.isVisible('#fenceSheet');
  // the text file and the game hold the same ones
  const lines = fs.readFileSync(__dirname + '/situations.txt', 'utf8').split('\n').filter(l => l && l[0] !== '#'), game = await ev(() => Object.entries(__bj.SITS).flatMap(([k, a]) => a.map(t => k + '|' + t[0] + '|' + t[3] + '|' + t[4].map(e => e[3]).join('|'))));
  ok(lines.length === game.length && lines.every((l, i) => { const f = l.split('|'); return game[i] === f[0] + '|' + f[2] + '|' + f[5] + '|' + f.slice(6).map(x => x.split(';')[3]).join('|'); }), 'the game holds every situation in situations.txt', game.length);
  ok(await ev(() => { const ids = Object.values(__bj.SITS).flat().map(__bj.sitId); return new Set(ids).size === ids.length; }), 'every one can be told apart');
  // early situations make money on average, and it gets harder with wealth (Mike, 2027-01-01)
  const back = await ev(() => Object.fromEntries(Object.entries(__bj.SITS).map(([k, v]) => [k, v.reduce((a, t) => a + t[4].reduce((b, e) => b + e[0] / 100 * e[1], 0), 0) / v.length])));
  ok(Object.entries({ G: 1.3, M: 1.15, B: 0.95, S: 0.65, W: 0.3 }).every(([k, x]) => Math.abs(back[k] - x) < 0.03), 'money back per dollar, by level', JSON.stringify(back));
  // no repeats: a whole level is seen before any comes back, and a new game remembers
  const rep = await ev(() => { const S = () => __bj.S, out = {}; [['G', 0], ['M', 1000], ['B', 5000], ['S', 10000], ['W', 250000]].forEach(([k, at]) => { S().playPres = at; S().gifted = 0; S().presHigh = at; S().level = null; S().sitSeen = []; const n = __bj.SITS[k].length, got = [];
      for (let i = 0; i < n * 3; i++){ const t = __bj.drawSit(), id = __bj.sitId(t); got.push(id); S().sitSeen = [id].concat(S().sitSeen.filter(x => x !== id)); }
      let gap = 1e9; got.forEach((id, i) => { const j = got.lastIndexOf(id, i - 1); if (i && j >= 0) gap = Math.min(gap, i - j); }); out[k] = [new Set(got.slice(0, n)).size === n && __bj.SITS[k].some(t => __bj.sitId(t) === got[0]), n, gap]; }); return out; });
  for (const k in rep) ok(rep[k][0] && rep[k][2] >= rep[k][1] - 2, 'level ' + k + ': all ' + rep[k][1] + ' seen before one comes back', 'closest repeat ' + rep[k][2] + ' later');
  await ev(() => { __bj.S.sitSeen = ['x1', 'x2']; __bj.newGame(); }); ok(await ev(() => __bj.S.sitSeen.join()) === 'x1,x2', 'a new game remembers what you have seen');
  ok(await ev(() => !(__bj.S.sits || []).length), 'nothing from the old game is still to come in the new one');
  // a situation: text, one yes with its price, one no
  await ev(() => { __bj.hideSheets(); const S = __bj.S; S.bankroll = 3000; S.playPres = 0; S.rankBonus = 0; S.presHigh = 0; __bj.render(); __bj.T = __bj.SITS.G[3]; __bj.showSit(__bj.T); }); await p.waitForTimeout(900);
  const T = await ev(() => __bj.T), cost = await ev(() => __bj.sitCost(__bj.T));
  let t = await txt(); ok(t.includes(T[0]) && t.includes(T[3]) && t.includes(T[1] + ': $' + cost) && t.includes('No thanks'), 'the card tells it, with a price on yes and a no', '$' + cost);
  ok(!/prestige/i.test(t), 'it gives nothing away about prestige');
  const shot = process.env.SHOT; if (shot) await p.screenshot({ path: shot + '-1.png' });
  await p.click('#fenceBtns .pass'); await p.waitForTimeout(500); ok(!(await vis()) && await ev(() => __bj.S.bankroll === 3000 && !(__bj.S.sits || []).length), 'No thanks: nothing happens');
  await ev(() => __bj.showSit(__bj.T)); await p.waitForTimeout(900); await p.click('#fenceBtns .take'); await p.waitForTimeout(500);
  const s1 = await ev(() => ({ c: __bj.S.bankroll, s: __bj.S.sits, p: __bj.prestige() })); ok(s1.c === 3000 - cost && s1.s.length === 1 && s1.p === 0, 'yes: the money goes, the news is still to come, no prestige yet', JSON.stringify([s1.s[0].due, s1.p]));
  ok(s1.s[0].due >= 6 && s1.s[0].due <= 30 && await ev(() => !__bj.sitReady()), 'the news is 6 to 30 hands away');
  // the news: a win
  const news = async (x, chips, pres) => { await ev(([x, chips, pres]) => { const S = __bj.S; __bj.hideSheets(); S.bankroll = chips; S.playPres = pres; S.rankBonus = 0; S.usedPaid = 0; S.presHigh = pres; S.gifted = 0; S.gifted = __bj.LEVELS.reduce((a, l, i) => pres >= l.at ? i : a, 0); S.level = S.gifted; S.sits = [x]; __bj.render(); __bj.sitNews(S.sits[0]); }, [x, chips, pres]); await p.waitForTimeout(900); };
  await news({ t: 'The rabbit', x: 'The rabbit came home.', b: 2, p: 3, cost: 100, r: 0, due: 0 }, 2000, 300); t = await txt();
  ok(/How it turned out/.test(t) && t.includes('The rabbit came home.') && t.includes('You get $200 back: $100 ahead.') && /prestige\./.test(t), 'the news: how it turned out, the money and the prestige'); if (shot) await p.screenshot({ path: shot + '-2.png' });
  await p.click('#fenceBtns button'); await p.waitForTimeout(600); const w = await ev(() => [__bj.S.bankroll, __bj.prestige(), __bj.S.sits.length]); ok(w[0] === 2200 && w[1] > 300 && !w[2], 'money and prestige arrive', w.join());
  if (shot) { await p.waitForTimeout(700); await p.screenshot({ path: shot + '-3.png' }); } await p.waitForTimeout(5000);
  // a loss of prestige, and its floor
  await news({ t: 'The rabbit', x: 'It went badly.', b: -0.5, p: -2, cost: 400, r: 2, due: 0 }, 6000, 6000); t = await txt(); ok(t.includes('there’s a bill for $200') && /cost you a (lot of|little) prestige/.test(t), 'a bad one: the bill and the prestige it cost'); if (shot) await p.screenshot({ path: shot + '-4.png' });
  await p.click('#fenceBtns button'); await p.waitForTimeout(600); let l = await ev(() => [__bj.S.bankroll, __bj.prestige(), __bj.rankNo()]); ok(l[0] === 5800 && l[1] < 6000 && l[2] === 2, 'chips and prestige go down', l.join());
  await news({ t: 'The rabbit', x: 'It went badly.', b: 0, p: -2, cost: 60000, r: 2, due: 0 }, 6000, 5010); await p.click('#fenceBtns button'); await p.waitForTimeout(600); l = await ev(() => [__bj.prestige(), __bj.rankNo()]); ok(l[0] === 5000 && l[1] === 2, 'never below the level you have reached', l.join());
  // a bill waits for the money
  ok(await ev(() => { const S = __bj.S; S.sits = [{ t: 'A', x: 'B', b: -1, p: 0, cost: 1000, r: 2, due: 0 }]; S.bankroll = 3000; const no = !__bj.sitReady(); S.bankroll = 4000; return no && !!__bj.sitReady(); }), 'a bill waits until it is a quarter of your chips or less');
  // after a hand: situations only, never an old offer
  const after = await ev(async () => { const S = __bj.S, seen = []; S.bankroll = 50000; for (let i = 0; i < 60; i++){ __bj.hideSheets(); S.sits = []; S.fenceLast = 0; S.sitLast = 0; S.fenceSeen = -1; __bj.history.push({ s: S.session, n: 50, w: 50, h: [], d: [], t: Date.now() }, { s: S.session, n: 50, w: 50, h: [], d: [], t: Date.now() }); S.fenceLast = __bj.history.length - 20 > 0 ? __bj.history.length - 20 : 0; __bj.fenceAfterHand(); if (__bj.q.length){ __bj.q.shift()(); seen.push(document.getElementById('fenceH').textContent); } } return seen; });
  const titles = new Set(lines.map(l => l.split('|')[2])); ok(after.length > 20 && after.every(x => titles.has(x)) && new Set(after).size === after.length, 'winning runs bring situations, no old offers, none twice', after.length + ' of 60');
  // eye candy and an entourage leave an old save, and their prestige stays
  ok(await ev(() => { __bj.hideSheets(); const S = __bj.S; S.playPres = 300000; S.rankBonus = 0; S.usedPaid = 0; S.people = { candy: true, crew: true }; S.peoplePres = { candy: 500, crew: 9000 }; S.presHigh = 0; const was = __bj.prestige(); __bj.migrate(); return !S.people.candy && !S.people.crew && __bj.prestige() === was; }), 'eye candy and an entourage leave an old game; the prestige stays');
  // every card fits the smallest phones, yes and no both in view
  for (const [w, h] of [[390, 844], [375, 667], [320, 568]]){ await p.setViewportSize({ width: w, height: h });
    const long = await ev(() => Object.values(__bj.SITS).flat().sort((a, b) => b[3].length - a[3].length).slice(0, 4).concat(Object.values(__bj.SITS).flat().sort((a, b) => b[1].length - a[1].length).slice(0, 2)).map(__bj.sitId));
    for (const id of long){ await ev(id => { __bj.hideSheets(); __bj.S.bankroll = 4000000; __bj.showSit(Object.values(__bj.SITS).flat().find(t => __bj.sitId(t) === id)); }, id); await p.waitForTimeout(250);
      const r = await ev(() => { const pn = document.querySelector('#fenceSheet .panel'), bs = [...document.querySelectorAll('#fenceBtns button')].map(x => x.getBoundingClientRect()), f = parseFloat(getComputedStyle(document.querySelector('.o-blurb')).fontSize); return { over: pn.scrollHeight - pn.clientHeight, low: Math.max(...bs.map(x => x.bottom)) - innerHeight, wide: pn.scrollWidth - pn.clientWidth, f }; });
      ok(r.over <= 1 && r.low <= 0 && r.wide <= 1 && r.f >= 16, 'fits ' + w + '×' + h, id + ' ' + JSON.stringify(r)); } if (shot) await p.screenshot({ path: shot + '-' + w + '.png' }); }
  // every one of them on the smallest phone: a long title takes a line too, so the longest text isn't always the tallest (2027-01-01)
  const tall = await ev(() => Object.values(__bj.SITS).flat().filter(t => { __bj.hideSheets(); __bj.showSit(t); const pn = document.querySelector('#fenceSheet .panel'); return !pn.textContent.includes(t[3]) || pn.scrollHeight - pn.clientHeight > 1; }).map(t => t[0]));
  ok(!tall.length, 'every situation fits 320×568', tall.join(', '));
  // and the longest endings, on the smallest phone
  const ends = await ev(() => Object.values(__bj.SITS).flat().flatMap(t => t[4].map(e => ({ t: t[0], x: e[3], b: e[1], p: e[2] }))).sort((a, b) => b.x.length - a.x.length).slice(0, 8));
  for (const e of ends){ await ev(() => { __bj.hideSheets(); __bj.q.length = 0; }); await p.waitForTimeout(700); await news({ ...e, cost: 3000, r: 3, due: 0 }, 400000, 12000);
    const r = await ev(() => { const pn = document.querySelector('#fenceSheet .panel'), ok = document.querySelector('#fenceBtns button').getBoundingClientRect(); return { shown: !document.getElementById('fenceSheet').hidden, over: pn.scrollHeight - pn.clientHeight, low: ok.bottom - innerHeight }; });
    ok(r.shown && r.over <= 1 && r.low <= 0, 'ending fits 320×568', e.t + ' ' + JSON.stringify(r)); } if (shot) await p.screenshot({ path: shot + '-end.png' });
  ok(!errs.length, 'no errors', errs.join(' | '));
  await b.close(); process.exit(bad ? 1 : 0);
})();
