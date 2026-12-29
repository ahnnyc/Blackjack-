// Insurance, even money and surrender look nothing like Hit and Stand (Mike, 2026-12-05: "color code the buttons so I don't
// get them mixed up with hit and stand"). Mike is colourblind, so each is told apart by colour, shape (a pill) and an icon.
// Checks: the words stay the same; insurance and even-money buttons are blue pills with a shield; Surrender is a pill with a
// white flag; Hit and Stand stay square-cornered with no icon; nothing spills out of its button at 320px; on every table.
// Usage: node tools/offer-buttons-test.js [shotsdir]
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname, shots = process.argv[2];
const HOOK = "window.__bj = { get S(){ return S; }, get R(){ return R; }, hideSheets, render };\n";
fs.writeFileSync(dir + '/ob-page.html', '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>[hidden]{display:none!important}body{margin:0}</style></head><body>' +
  fs.readFileSync(dir + '/game.html', 'utf8').replace('/* ---------- boot ---------- */', HOOK + '/* ---------- boot ---------- */') + '</body></html>');
(async () => {
  const b = await chromium.launch(); const out = {}, fails = []; const check = (n, ok, got) => { out[n] = { ok, got }; if (!ok) fails.push(n); };
  for (const W of [390, 320]){
    const ctx = await b.newContext({ viewport: { width: W, height: W === 320 ? 568 : 844 }, deviceScaleFactor: shots ? 2 : 1, isMobile: true, hasTouch: true });
    await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.stack || e.message));
    await p.goto('file://' + dir + '/ob-page.html'); await p.waitForTimeout(1200); if (await p.isVisible('#bankStart')) await p.click('#bankStart'); await p.waitForTimeout(400);
    await p.evaluate(() => { const r = __bj.S.settings.rules; r.motion = false; r.dealerTalk = false; r.fence = false; r.stay = false; r.warn = false; r.lateSurrender = true; r.insurance = true; __bj.S.fenceLast = 1e9; });
    const look = () => p.$$eval('#actions button', bs => bs.map(x => { const cs = getComputedStyle(x), bf = getComputedStyle(x, '::before'), r = x.getBoundingClientRect();
      return { t: x.textContent, cls: x.className, rad: parseFloat(cs.borderTopLeftRadius), icon: bf.content, bg: cs.backgroundColor, dis: x.disabled, fits: (on => { x.classList.remove('suggest'); const f = x.scrollWidth <= x.clientWidth + 1; x.classList.toggle('suggest', on); return f; })(x.classList.contains('suggest')) }; }));
    for (const tb of [0, 1, 2, 3]){
      const deal = async hand => {
        await p.evaluate(([hand, tb]) => { const S = __bj.S; __bj.hideSheets(); S.round = null; S.table = tb; S.settings.decks = 6; S.bankroll = 1000000; S.bet = [25, 100, 1000, 5000][tb];
          S.shoe = hand.concat(Array(312 - hand.length).fill(6)); S.pos = 0; S.shoeDecks = 6; __bj.render(); }, [hand, tb]);
        await p.click('#actions .betrow button:first-child');
        for (let i = 0; i < 100; i++){ const l = await p.$$eval('#actions button:not([disabled]):not(.nobet)', bs => bs.map(x => x.textContent)); if (l.includes('Hit') || l.some(x => /Insur|insurance|Even money/.test(x))) break; await p.waitForTimeout(60); }
        await p.waitForTimeout(500);
      };
      // insurance: you 10+7, dealer ace up, a 6 underneath
      await deal([9, 0, 6, 5]);
      const ins = await look(), tag = W + '-t' + tb;
      const noI = ins.find(x => x.t === 'No insurance'), yes = ins.find(x => /^Insure \$/.test(x.t));
      check('insWords-' + tag, !!noI && !!yes, ins.map(x => x.t));
      check('insLook-' + tag, noI && yes && /\bins\b/.test(noI.cls) && /\bins\b/.test(yes.cls) && noI.rad >= 20 && yes.rad >= 20 && /🛡/.test(noI.icon) && /🛡/.test(yes.icon) && yes.bg === 'rgb(30, 122, 60)' && noI.bg === 'rgb(163, 35, 27)'   /* take green, decline red (Mike, 2026-12-21) */, { noI, yes });
      check('insTakeLeft-' + tag, ins.indexOf(yes) >= 0 && ins.indexOf(yes) < ins.indexOf(noI), ins.map(x => x.t));   // taking it on the left (Mike, 2026-12-21)
      check('insFits-' + tag, ins.every(x => x.fits), ins.filter(x => !x.fits));
      if (shots) await p.screenshot({ path: shots + '/offer-ins-' + tag + '.png' });
      await p.click('#actions button:text-is("No insurance")'); await p.waitForTimeout(900);
      const play = await look();
      const hit = play.find(x => x.t === 'Hit'), stand = play.find(x => x.t === 'Stand'), sur = play.find(x => x.t === 'Surrender');
      check('surrLook-' + tag, sur && !sur.dis && /\bsurr\b/.test(sur.cls) && sur.rad >= 20 && /🏳/.test(sur.icon), sur);
      check('hitStandPlain-' + tag, hit && stand && !/offer/.test(hit.cls + stand.cls) && hit.rad < 20 && stand.rad < 20 && hit.icon === 'none' && stand.icon === 'none', { hit, stand });
      check('playFits-' + tag, play.every(x => x.fits), play.filter(x => !x.fits));
      if (shots) await p.screenshot({ path: shots + '/offer-surr-' + tag + '.png' });
      await p.click('#actions button:text-is("Stand")'); await p.waitForTimeout(1500);
      // even money: you blackjack, dealer ace up
      await deal([0, 0, 9, 5]);
      const em = await look(), e1 = em.find(x => x.t === 'Even money'), e0 = em.find(x => x.t === 'No thanks');
      check('emLook-' + tag, e1 && e0 && /\bins\b/.test(e1.cls) && /\bins\b/.test(e0.cls) && /🛡/.test(e1.icon), { e1, e0 });
      check('emTakeLeft-' + tag, em.indexOf(e1) >= 0 && em.indexOf(e1) < em.indexOf(e0), em.map(x => x.t));
      if (shots && tb === 0) await p.screenshot({ path: shots + '/offer-em-' + tag + '.png' });
      await p.click('#actions button:text-is("No thanks")'); await p.waitForTimeout(1500);
    }
    check('noErrors-' + W, errs.length === 0, errs);
    await ctx.close();
  }
  await b.close(); fs.unlinkSync(dir + '/ob-page.html');
  console.log(JSON.stringify(out, null, 1)); console.log(fails.length ? 'FAIL: ' + fails.join(', ') : 'ALL PASS'); process.exit(fails.length ? 1 : 0);
})();
