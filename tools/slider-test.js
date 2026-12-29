// The "How often the dealer talks" slider (Mike, 2026-11-29). Moves the real slider on the Rules screen and checks the
// setting and its name in words, then plays the same steady game (a $25 bet, the minimum since 2026-12-19, stand on everything) at Rarely, Sometimes
// and Every hand and counts the dealer's remarks: Every hand must talk more than either, and Off not at all.
// (Rarely and Sometimes speak of unusual hands only since 2026-12-23, a handful in 60, too few to tell apart here: talk-rate-test.js compares all the levels over thousands of hands.)
// Usage: node tools/slider-test.js [picture.png]
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname;
const HOOK = "window.__bj = { get S(){ return S; }, hideSheets, render };\n";
fs.writeFileSync(dir + '/sl-page.html', '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>[hidden]{display:none!important}body{margin:0}</style></head><body>' +
  fs.readFileSync(dir + '/game.html', 'utf8').replace('/* ---------- boot ---------- */', HOOK + '/* ---------- boot ---------- */') + '</body></html>');
(async () => {
  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 390, height: 797 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })).newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  await p.goto('file://' + dir + '/sl-page.html'); await p.waitForTimeout(1200);
  if (await p.isVisible('#bankStart')) await p.click('#bankStart');
  await p.evaluate(() => { __bj.hideSheets(); Object.assign(__bj.S.settings.rules, { motion:false, warn:false, fence:false, stay:false, host:false }); __bj.render();
    window.__said = 0; window.__texts = []; new MutationObserver(() => { if (document.getElementById('dealerSay').classList.contains('shuf')) return;   // the shuffle call shows even with talk Off (Mike, 2026-12-07), so it isn't chatter
      window.__said++; window.__texts.push(document.getElementById('dealerSayT').textContent); }).observe(document.getElementById('dealerSayT'), { childList: true, characterData: true, subtree: true }); });
  // move the slider on the Rules screen
  const setLevel = async v => {
    await p.click('#openMenu'); await p.click('#openRules'); await p.waitForTimeout(200);
    await p.$eval('#sl-talk', (el, v) => { el.value = String(v); el.dispatchEvent(new Event('input')); el.dispatchEvent(new Event('change')); }, v);
    const shown = await p.textContent('#sv-talk');
    await p.click('#rulesSheet [data-close]'); await p.waitForTimeout(100);
    return shown;
  };
  await p.click('#openMenu'); await p.click('#openRules'); await p.waitForTimeout(200);
  await p.$eval('#sl-talk', el => el.scrollIntoView({ block: 'center' }));
  if (process.argv[2]) await p.screenshot({ path: process.argv[2] });
  await p.click('#rulesSheet [data-close]');
  const play = async n => {
    const before = await p.evaluate(() => window.__said);
    for (let k = 0; k < n; k++){
      await require('./page').waitBuy(p); 
      await p.evaluate(() => { __bj.hideSheets(); const S = __bj.S; if (S.bankroll < 100) S.bankroll = 1000; S.playPres = 0; S.presHigh = 0; S.bet = 25; __bj.render(); });   // stays a Guppy, at the 6-deck table (Minnow comes sooner since 2026-12-14)
      await p.click('#actions .betrow button:first-child', { timeout: 3000 }).catch(() => {});
      await p.waitForTimeout(500);
      for (let i = 0; i < 80; i++){
        await p.evaluate(() => { if ([...document.querySelectorAll('.sheet')].some(x => !x.hidden)) __bj.hideSheets(); });
        const l = await p.$$eval('#actions button:not([disabled]):not(.nobet)', bs => bs.map(x => x.textContent));
        if (l.includes('Stand')) await p.click('#actions button:text-is("Stand")', { timeout: 2000 }).catch(() => {});
        else if (l.some(x => x.startsWith('No '))) await p.click('#actions button:has-text("No ")', { timeout: 2000 }).catch(() => {});
        else if (!(await p.evaluate(() => !!__bj.S.round))) break;
        await p.waitForTimeout(60);
      }
      await p.waitForTimeout(1900);   // a person's pace: the result shows for a moment and a half before the remark
    }
    return (await p.evaluate(() => window.__said)) - before;
  };
  const out = { names: {} };
  out.names.off = await setLevel(0); out.off = await play(25);
  out.names.rarely = await setLevel(1); out.rarely = await play(60);
  out.rarelyLines = await p.evaluate(() => window.__texts.slice());
  out.names.sometimes = await setLevel(2); out.sometimes = await play(60);
  out.names.every = await setLevel(4); out.everyHand = await play(60);
  out.stored = await p.evaluate(() => __bj.S.settings.rules.talk);
  out.errors = errs; console.log(JSON.stringify(out));
  await b.close(); fs.unlinkSync(dir + '/sl-page.html');
  const ok = out.off === 0 && out.rarely < out.everyHand && out.sometimes < out.everyHand && out.names.rarely === 'Rarely' && out.names.every === 'Every hand' && out.stored === 4 && !errs.length;
  process.exit(ok ? 0 : 1);
})();
