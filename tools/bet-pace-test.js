// Bigger bets climb faster (Mike, 2026-12-27: "Yes, four times the bet climbs twice as fast"). Plays real hands at Guppy on a
// phone-size screen at $25, $100 and $250, standing on everything, and checks what each hand added to prestige against the
// rule, from the bet, the result and whether a move was wrong. Usage: node tools/bet-pace-test.js
const { chromium } = require('playwright');
const url = require('./page')('bp-page.html', { rules: { fence: false, warn: false },
  hook: 'window.__bj = { get S(){ return S; }, get R(){ return R; }, get history(){ return history; }, prestige, rankNo, render, hideSheets };' });
(async () => {
  const b = await chromium.launch();
  const fails = []; const check = (n, ok, got) => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : ' ' + JSON.stringify(got))); if (!ok) fails.push(n); };
  const errs = [], got = { 25: [], 100: [], 250: [] };
  await Promise.all([25, 100, 250].map(async bet => {   // the three bets side by side, each on its own page
  const p = await (await b.newContext({ viewport: { width: 375, height: 667 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' })).newPage();
  p.on('pageerror', e => errs.push(e.message)); await p.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  await p.goto(url); await p.waitForTimeout(1000); if (await p.isVisible('#bankStart')) await p.click('#bankStart'); await p.waitForTimeout(300);
  for (let k = 0; k < 40 && got[bet].filter(x => !x.wrong).length < 3; k++){   // until three hands were played right
    await p.evaluate(bet => { __bj.hideSheets(); const S = __bj.S; S.bankroll = 1500; S.presHigh = 0; S.playPres = 0; S.bet = bet; __bj.render(); }, bet);
    await require('./page').waitBuy(p);
    const a = await p.evaluate(() => { window.__R0 = __bj.R; return { p: __bj.prestige(), n: __bj.history.length, r: __bj.rankNo() }; });
    await p.click('#actions .betrow button:first-child', { timeout: 5000 }).catch(() => {});
    for (let i = 0; i < 200; i++){
      const st = await p.evaluate(() => ({ round: !!__bj.S.round, labels: [...document.querySelectorAll('#actions button:not([disabled])')].map(x => x.textContent) }));
      if (!st.round && await p.evaluate(n => __bj.history.length > n, a.n)) break;
      const l = st.labels.find(x => /^(No insurance|No thanks|No)/.test(x)) || st.labels.find(x => x === 'Stand');
      if (l) await p.click('#actions button:text-is("' + l + '")', { timeout: 1000 }).catch(() => {});
      await p.waitForTimeout(60);
    }
    const z = await p.evaluate(n => { const h = __bj.history, x = h[h.length - 1]; return { played: h.length > n, w: x && x.w, n: x && x.n, wrong: !!(__bj.R && __bj.R.wrong), p: __bj.prestige(), earned: __bj.S.playPres }; }, a.n);
    if (z.played) got[bet].push({ w: z.w, won: z.n > 0, wrong: z.wrong, gain: z.earned, shown: z.p - a.p, rank: a.r });
  }
  }));
  const want = x => x.wrong ? 0 : 1000 / 90 * Math.sqrt(x.w / 25) * (x.won ? 2 : 1) / 1.2155;
  for (const bet of [25, 100, 250]){
    const l = got[bet], lost = l.filter(x => !x.won && !x.wrong), won = l.filter(x => x.won && !x.wrong);
    console.log('$' + bet + ': ' + l.length + ' hands; a right hand won adds ' + (won[0] ? won[0].gain.toFixed(1) : '?') + ', not won ' + (lost[0] ? lost[0].gain.toFixed(1) : '?'));
    check('played$' + bet, l.every(x => x.w === bet && x.rank === 0) && lost.length + won.length >= 3, l);
    check('earnsByTheBet$' + bet, l.every(x => Math.abs(x.gain - want(x)) < 0.02 && x.shown === Math.floor(x.gain))   // the bar shows whole points
     , l.map(x => [x.gain, x.shown, want(x)]));
  }
  check('noErrors', !errs.length, errs);
  await b.close(); console.log(fails.length ? 'FAILED: ' + fails.join(', ') : 'ALL PASS'); process.exit(fails.length ? 1 : 0);
})();
