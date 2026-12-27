// Minnow the moment its points are earned, on the first day too (Mike, 2026-12-20: "Drop the day 2 rule"). A fresh game at hand
// 40 gets 1,200 points: the New prestige level screen must come at once, the bar must read Minnow with Barracuda at its end (never "on day 2"),
// and the next hand's note must not say "from day 2". Fails with the old hold switched on (FIRST_DAY_HOLD.on = true).
const { chromium } = require('playwright');
const url = require('./page')('md1-page.html', { hook: 'window.__bj = { get S(){ return S; }, get history(){ return history; }, hideSheets, render, applyMotion, prestige, handsThisGame, levelOf, checkLevel, rankStand, handRankNote };', rules: { warn: false } });
(async () => {
  const b = await chromium.launch(); const p = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  await p.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  const fails = []; const check = (n, ok, got) => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : ' ' + JSON.stringify(got))); if (!ok) fails.push(n); };
  await p.goto(url); await p.waitForTimeout(1500); if (await p.isVisible('#bankStart')) await p.click('#bankStart'); await p.waitForTimeout(400);
  const s = await p.evaluate(() => { const S = __bj.S; S.settings.rules.motion = false; __bj.applyMotion(); __bj.hideSheets();
    for (let i = 0; i < 40; i++) __bj.history.push({ s: S.session });
    S.presHigh = 1200; __bj.checkLevel(); __bj.render();
    return { hands: __bj.handsThisGame(), level: __bj.levelOf(__bj.prestige()), btn: document.getElementById('levelBtn').textContent,
      to: document.getElementById('rbTo').textContent, stand: __bj.rankStand(), note: __bj.handRankNote(1200, 1250, false) };
  });
  await p.waitForTimeout(1200);
  const sheet = await p.evaluate(() => { const f = document.getElementById('fenceSheet'); return f.hidden ? '' : f.innerText; });
  check('minnowOnDay1', s.hands < 75 && s.level === 1 && s.btn === 'Minnow', s);
  check('barTowardBarracuda', s.to === 'Barracuda', s.to);
  check('noDay2Words', !/day 2/.test(s.to + s.stand + s.note), s);
  check('newRankScreen', /You are now a Minnow/.test(sheet), sheet.slice(0, 120));
  check('noErrors', !errs.length, errs);
  console.log(fails.length ? 'FAILED: ' + fails.join(', ') : 'ALL PASS');
  await b.close(); process.exit(fails.length ? 1 : 0);
})();
