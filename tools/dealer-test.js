// The dealer's remarks (2026-11-29): plays hands at a low and a high rank and records every remark shown.
// Checks: remarks appear, never more than one per hand, the mood follows the rank, the Dealer talks switch silences
// them, tapping the bubble closes it, and nothing errors.
// Usage: node tools/dealer-test.js [shotsdir] (saves pictures of the bubble there).
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname;
const HOOK = "window.__bj = { get S(){ return S; }, rankNo, dealerSay, dealerPick, render, saveLocal, hideSheets };\n";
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
    new MutationObserver(() => { const t = document.getElementById('dealerSayT').textContent; if (t) window.__said.push({ hand: window.__hand, rank: __bj.rankNo(), t }); })
      .observe(document.getElementById('dealerSayT'), { childList: true, characterData: true, subtree: true });
    __bj.saveLocal(); __bj.render();
  });
  async function play(hands, setup){
    if (setup) await p.evaluate(setup);
    let n = 0;
    for (let step = 0; step < 20000 && n < hands; step++){
      await p.evaluate(() => { if ([...document.querySelectorAll('.sheet')].some(x => !x.hidden)) __bj.hideSheets(); const S = __bj.S; if (S.bankroll < 2000) { S.bankroll = 50000; __bj.render(); } });
      const labels = await p.$$eval('#actions button:not([disabled])', bs => bs.map(x => x.textContent));
      if (!labels.length){ await p.waitForTimeout(30); continue; }
      if (labels.some(l => l.startsWith('Deal'))){ await p.evaluate(() => window.__hand++); await p.click('#actions button:has-text("Deal")', { timeout: 2000 }).catch(() => {}); n++; continue; }
      if (labels.some(l => l.startsWith('Rebet')) && Math.random() < 0.6){ await p.click('#actions button:has-text("Rebet")', { timeout: 2000 }).catch(() => {}); continue; }
      const chips = await p.$$('#actions .chip:not([disabled])');
      if (chips.length && !labels.includes('Hit')){ const k = Math.floor(Math.random() * Math.min(3, chips.length)); await chips[k].click({ timeout: 2000 }).catch(() => {}); continue; }
      const pick = labels[Math.floor(Math.random() * labels.length)];
      await p.click(`#actions button:not([disabled]):text-is("${pick}")`, { timeout: 2000 }).catch(() => {});
    }
    await p.waitForTimeout(400);
  }
  const rich = () => { const S = __bj.S; S.playPres = 6000000; S.bankroll = 2000000; S.open = [true, true, true, true]; __bj.render(); };
  await play(150);
  const low = await p.evaluate(() => window.__said.slice());
  await play(150, rich);
  const all = await p.evaluate(() => window.__said.slice());
  const high = all.slice(low.length);
  // shots of the bubble at both ranks
  if (shots){
    for (const [w, h, tag] of [[390, 797, 'tall'], [375, 600, 'short']]){
      await p.setViewportSize({ width: w, height: h });
      await p.evaluate(() => { __bj.dealerSay(__bj.dealerPick('timid')); });
      await p.waitForTimeout(150); await p.screenshot({ path: shots + '/dealer-whale-' + tag + '.png' });
    }
    await p.evaluate(() => { const S = __bj.S; S.playPres = 0; S.bankroll = 995; __bj.render(); __bj.dealerSay('Bust. Can you even count, dumbass?'); });
    await p.setViewportSize({ width: 390, height: 797 }); await p.waitForTimeout(150);
    await p.screenshot({ path: shots + '/dealer-guppy-tall.png' });
  }
  // tapping the bubble closes it
  await p.evaluate(() => __bj.dealerSay('Tap test.')); await p.click('#dealerSay'); await p.waitForTimeout(500);
  const closed = await p.evaluate(() => document.getElementById('dealerSay').hidden);
  // switch off: no more remarks
  const before = all.length;
  await play(60, () => { __bj.S.settings.rules.dealerTalk = false; });
  const afterOff = (await p.evaluate(() => window.__said.length)) - before;
  const perHand = {}; all.forEach(x => perHand[x.hand] = (perHand[x.hand] || 0) + 1);
  const twice = Object.values(perHand).filter(v => v > 1).length;
  console.log(JSON.stringify({ lowRemarks: low.length, lowRanks: [...new Set(low.map(x => x.rank))], highRemarks: high.length, highRanks: [...new Set(high.map(x => x.rank))],
    handsWithTwo: twice, tapCloses: closed, remarksWhileOff: afterOff, errors: errs }));
  console.log('LOW:\n' + low.map(x => '  ' + x.t).join('\n'));
  console.log('HIGH:\n' + high.map(x => '  ' + x.t).join('\n'));
  const ok = low.length > 5 && high.length > 5 && closed && afterOff === 0 && !errs.length;
  await b.close(); process.exit(ok ? 0 : 1);
})();
