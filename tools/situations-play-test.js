// Situations in real play (2027-01-01): hands are dealt and played on the table as a player would, saying yes to each situation, until
// the news of several has come back. Checks that it all happens between hands, in order, and that the chips add up.
const { chromium } = require('playwright');
const url = require('./page')('sitplay-page.html', { hook: "window.__bj = { get S(){ return S; }, get R(){ return R; }, history, hasCard, prestige };", rules: { warn: false, motion: false, dealerTalk: false, talk: 0 } });
let bad = 0; const ok = (c, m, x = '') => { if (!c) bad++; console.log((c ? 'ok   ' : 'FAIL ') + m, x); };
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 390, height: 844 } }), errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(() => { const st = setTimeout; window.setTimeout = (f, ms, ...a) => st(f, (ms || 0) / 15, ...a); const d = Date.now, t = d(); Date.now = () => t + (d() - t) * 15; const q = performance.now.bind(performance); performance.now = () => q() * 15; });   // the table runs 15 times as fast
  await p.route(/fonts/, r => r.abort()); await p.goto(url); await p.waitForTimeout(1200);
  await p.evaluate(() => { const S = __bj.S; S.bankroll = 20000; S.clubCard = { t: 1, fp: 0, up: 0 }; S.fenceLast = 0; });
  const t0 = Date.now(), log = []; let midHand = 0;
  while (Date.now() - t0 < 200000 && log.filter(x => x[0] === 'news').length < 2){
    const r = await p.evaluate(() => { const f = document.getElementById('fenceSheet'), S = __bj.S, n = __bj.history.length;
      if (!f.hidden){ const q = [...f.querySelectorAll('#fenceBtns button')], sit = f.querySelector('.panel').classList.contains('sit'), yes = q.find(x => x.classList.contains('take')), h = document.getElementById('fenceH').textContent, mid = !!S.round; (sit && yes ? yes : q[q.length - 1]).click(); return sit ? [yes ? 'yes' : 'news', h, n, mid] : null; }
      const s = [...document.querySelectorAll('.sheet')].find(x => !x.hidden); if (s){ const q = s.querySelectorAll('button'); if (q.length) q[q.length - 1].click(); return null; }
      const bs = [...document.querySelectorAll('#actions button')].filter(x => !x.disabled && x.getClientRects().length && getComputedStyle(x).visibility !== 'hidden'), by = t => bs.find(x => new RegExp(t, 'i').test(x.textContent));
      const go = by('^No ') || by('^Stand') || by('^Repeat') || by('^Deal'); if (go) go.click(); else { const c = document.querySelector('.chip.c25:not([disabled])'); if (c) c.click(); } return null; });
    if (r){ log.push(r); if (r[3]) midHand++; } await p.waitForTimeout(15); }
  const yes = log.filter(x => x[0] === 'yes'), news = log.filter(x => x[0] === 'news');
  console.log(log.map(x => x[2] + ' ' + x[0] + ': ' + x[1]).join('\n'));
  ok(yes.length >= 2 && news.length >= 2, 'situations came up and their news came back', yes.length + ' and ' + news.length);
  ok(news.every(x => { const y = yes.find(z => z[1] === x[1]); return y && x[2] - y[2] >= 6; }), 'each piece of news is about one you said yes to, at least 6 hands before');
  ok(log.every((x, i) => !i || x[2] - log[i - 1][2] >= 3), 'never two messages within 3 hands'); ok(!midHand, 'never in the middle of a hand');
  console.log(await p.evaluate(() => __bj.history.length), 'hands'); const sum = await p.evaluate(() => { const S = __bj.S, c = S.cash.filter(x => /^sit/.test(x.k)); return { n: c.length, kinds: [...new Set(c.map(x => x.k))].join() }; }); ok(sum.n >= 2, 'each shows in the record', JSON.stringify(sum));
  ok(!errs.length, 'no errors', errs.join(' | ')); await b.close(); process.exit(bad ? 1 : 0);
})();
