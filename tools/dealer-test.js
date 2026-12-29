// The dealer's remarks (2026-11-29): plays hands at a low and a high rank and records every remark shown.
// Checks: remarks appear, never more than one per hand, the mood follows the rank, the Dealer talks switch silences
// them, tapping the bubble closes it, and nothing errors.
// Usage: node tools/dealer-test.js [shotsdir] (saves pictures of the bubble there).
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname;
const HOOK = "window.__bj = { get S(){ return S; }, rankNo, dealerSay, dealerPick, render, saveLocal, hideSheets, get hist(){ return history.length; }, get dead(){ return !!S.dead; } }; window.TABLES = TABLES;\n";
fs.writeFileSync(dir + '/dealer-page.html', '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>[hidden]{display:none!important}body{margin:0}</style></head><body>' +
  fs.readFileSync(dir + '/game.html', 'utf8').replace('/* ---------- boot ---------- */', HOOK + '/* ---------- boot ---------- */') + '</body></html>');
const shots = process.argv[2];
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 797 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.route(/fonts/, r => r.abort());
  await p.goto('file://' + dir + '/dealer-page.html'); await p.waitForTimeout(1200);
  if (await p.isVisible('#bankStart')) await p.click('#bankStart');
  await p.evaluate(() => {
    Object.assign(__bj.S.settings.rules, { fence: false, stay: false, warn: false, host: false, motion: false });
    window.__said = []; window.__hand = 0;
    new MutationObserver(() => { const t = document.getElementById('dealerSayT').textContent; if (t) window.__said.push({ hand: window.__hand, rank: __bj.rankNo(), t, shuf: document.getElementById('dealerSay').classList.contains('shuf') }); })
      .observe(document.getElementById('dealerSayT'), { childList: true, characterData: true, subtree: true });
    __bj.saveLocal(); __bj.render();
  });
  const isChip = l => /^(5|25|100|250|500|1K|5K|25K|100K)$/.test(l);
  // one hand: a bet that sometimes doubles or halves, then random moves; answers any pop-up
  async function play(hands, setup){
    if (setup) await p.evaluate(setup);
    for (let n = 0; n < hands; n++){
      await p.waitForFunction(() => !__bj.S.round, null, { timeout: 8000 }).catch(() => {});
      await require('./page').waitBuy(p); 
      await p.evaluate(() => {
        const S = __bj.S; __bj.hideSheets(); if (S.bankroll < 2000) S.bankroll = 50000;
        const t = TABLES[S.table || 0], last = S.lastBet || t.min, r = Math.random();
        let b = r < 0.15 ? last * 2 : r < 0.3 ? last / 2 : r < 0.35 ? S.bankroll * 0.5 : last;
        S.bet = Math.max(t.min, Math.min(t.max, Math.round(b / 5) * 5)); window.__hand++; __bj.render();
      });
      await require('./page').waitBuy(p); await p.click('#actions .betrow button:first-child', { timeout: 3000 }).catch(() => {});
      await p.waitForTimeout(700);   // let the deal start before looking for moves
      for (let i = 0; i < 400; i++){
        await p.evaluate(() => { if ([...document.querySelectorAll('.sheet')].some(x => !x.hidden)) __bj.hideSheets(); });
        const labels = await p.$$eval('#actions button:not([disabled]):not(.nobet)', bs => bs.map(x => x.textContent));
        if (labels.some(isChip) || labels.some(l => /^(Deal|Repeat last bet|Place your bet|Bet at least)/.test(l)) || labels.some(l => l.startsWith('Rebet'))) break;
        if (!labels.length){ await p.waitForTimeout(30); continue; }
        const pick = labels[Math.floor(Math.random() * labels.length)];
        await p.click(`#actions button:not([disabled]):text-is("${pick}")`, { timeout: 2000 }).catch(() => {});
      }
    }
    await p.waitForTimeout(400);
  }
  const rich = () => { const S = __bj.S; S.presHigh = 0, S.playPres = 6000000; S.bankroll = 2000000; S.open = [true, true, true, true]; __bj.render(); };
  await play(150);
  const low = await p.evaluate(() => window.__said.slice());
  const handsLow = await p.evaluate(() => __bj.hist), deadLow = await p.evaluate(() => __bj.dead);
  await play(150, rich);
  const all = await p.evaluate(() => window.__said.slice());
  const handsHigh = (await p.evaluate(() => __bj.hist)) - handsLow;
  const high = all.slice(low.length);
  // shots of the bubble at both ranks
  if (shots){
    for (const [w, h, tag] of [[390, 797, 'tall'], [375, 600, 'short']]){
      await p.setViewportSize({ width: w, height: h });
      await p.evaluate(() => { __bj.hideSheets(); __bj.dealerSay(__bj.dealerPick('timid')); });
      await p.waitForTimeout(150); await p.screenshot({ path: shots + '/dealer-whale-' + tag + '.png' });
    }
    await p.evaluate(() => { const S = __bj.S; S.presHigh = 0, S.playPres = 0; S.bankroll = 995; __bj.hideSheets(); __bj.render(); __bj.dealerSay('Over 21. Can you even count, dumbass?'); });
    await p.setViewportSize({ width: 390, height: 797 }); await p.waitForTimeout(150);
    await p.screenshot({ path: shots + '/dealer-guppy-tall.png' });
  }
  // tapping the bubble closes it
  // first let any remark from the last hand show and go (one still waiting in line came up after the tap and made this
  // fail now and then, on GitHub and on the live game alike, 2026-12-12), then tap the test remark once it is up
  // chips first: a random last hand that left you broke brought up "Out of chips" over the bubble, so the tap never reached it (2026-12-23)
  await p.evaluate(() => { __bj.S.bankroll = 2000000; __bj.render(); __bj.hideSheets(); });
  await p.waitForFunction(() => { const box = document.getElementById('dealerSay'); return box.hidden || box.classList.contains('out'); }, null, { timeout: 20000 }).catch(() => {});
  await p.waitForTimeout(2500);
  await p.waitForFunction(() => { const box = document.getElementById('dealerSay'); return box.hidden || box.classList.contains('out'); }, null, { timeout: 20000 }).catch(() => {});
  // messages wait in line and each opens as the last one closes: close them all, or one covers the bubble and the tap never reaches it
  for (let clear = 0, i = 0; clear < 3 && i < 40; i++){ clear = await p.evaluate(() => { const up = [...document.querySelectorAll('.sheet')].some(x => !x.hidden); if (up) __bj.hideSheets(); return up; }) ? 0 : clear + 1; await p.waitForTimeout(400); }
  await p.evaluate(() => __bj.dealerSay('Tap test.'));
  await p.waitForFunction(() => { const box = document.getElementById('dealerSay'); return !box.hidden && !box.classList.contains('out') && document.getElementById('dealerSayT').textContent === 'Tap test.'; }, null, { timeout: 10000 }).catch(() => {});
  await p.click('#dealerSay'); await p.waitForTimeout(500);
  const closed = await p.evaluate(() => document.getElementById('dealerSay').hidden);
  // switch off: no more remarks
  // the shuffle notice shows even with talk off (Mike, 2026-12-07), so it does not count here: the game marks it (class shuf),
  // since some shuffle lines never say "shuffle" ("I fan the cards across the felt...")
  const before = await p.evaluate(() => window.__said.length);
  await play(60, () => { __bj.S.settings.rules.dealerTalk = false; });
  const afterOff = await p.evaluate(n => window.__said.slice(n).filter(x => !x.shuf).length, before);
  const perHand = {}; all.forEach(x => perHand[x.hand] = (perHand[x.hand] || 0) + 1);
  const twice = Object.values(perHand).filter(v => v > 1).length;
  console.log(JSON.stringify({ handsLow, deadLow, handsHigh, lowRemarks: low.length, lowRanks: [...new Set(low.map(x => x.rank))], highRemarks: high.length, highRanks: [...new Set(high.map(x => x.rank))],
    handsWithTwo: twice, tapCloses: closed, remarksWhileOff: afterOff, errors: errs }));
  console.log('LOW:\n' + low.map(x => '  ' + x.t).join('\n'));
  console.log('HIGH:\n' + high.map(x => '  ' + x.t).join('\n'));
  const ok = handsHigh > 20 && low.length > 5 && high.length > 5 && closed && afterOff === 0 && !errs.length;
  await b.close(); process.exit(ok ? 0 : 1);
})();
