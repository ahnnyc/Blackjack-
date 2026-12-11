// The "How often the dealer talks" slider (Mike, 2026-11-29). Moves the real slider on the Settings screen (it moved there
// from Rules on 2026-12-03) and checks the setting and its name in words, then plays the same steady game (a $5 bet, stand
// on everything) at Rarely, Sometimes and Every hand and counts the dealer's remarks: each level must talk more than the
// one before, and Off not at all. The shuffle call is not a remark: it shows even with talk Off (Mike, 2026-12-07), so it
// is left out of every count (it carries the 'shuf' style).
// Usage: node tools/slider-test.js [picture.png]
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const testPage = require('./test-page');
const PAGE = 'slider-test-page.html';
const HOOK = "window.__bj = { get S(){ return S; }, hideSheets, render };\n";
(async () => {
  const url = testPage(PAGE, HOOK);
  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 390, height: 797 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })).newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  await p.goto(url); await p.waitForTimeout(1200);
  if (await p.isVisible('#bankStart')) await p.click('#bankStart');
  await p.evaluate(() => { __bj.hideSheets(); Object.assign(__bj.S.settings.rules, { motion:false, warn:false, fence:false, stay:false, host:false, sound:false }); __bj.render();
    window.__said = 0; window.__shuf = 0; window.__texts = [];
    const box = document.getElementById('dealerSay');
    new MutationObserver(() => { if (box.classList.contains('shuf')){ window.__shuf++; return; } window.__said++; window.__texts.push(document.getElementById('dealerSayT').textContent); })
      .observe(document.getElementById('dealerSayT'), { childList: true, characterData: true, subtree: true }); });
  const openSettings = async () => { await p.evaluate(() => __bj.hideSheets()); await p.click('#openMenu'); await p.click('#openSettings'); await p.waitForTimeout(200); };
  // move the slider on the Settings screen
  const setLevel = async v => {
    await openSettings();
    await p.$eval('#sl-talk', (el, v) => { el.value = String(v); el.dispatchEvent(new Event('input')); el.dispatchEvent(new Event('change')); }, v);
    const shown = await p.textContent('#sv-talk');
    await p.click('#settingsSheet [data-close]'); await p.waitForTimeout(100);
    return shown;
  };
  await openSettings();
  await p.$eval('#sl-talk', el => el.scrollIntoView({ block: 'center' }));
  if (process.argv[2]) await p.screenshot({ path: process.argv[2] });
  await p.click('#settingsSheet [data-close]');
  const play = async n => {
    const before = await p.evaluate(() => window.__said);
    for (let k = 0; k < n; k++){
      await p.evaluate(() => { __bj.hideSheets(); const S = __bj.S; if (S.bankroll < 100) S.bankroll = 1000; S.bet = 5; __bj.render(); });
      await p.click('#actions button:has-text("Deal")', { timeout: 3000 }).catch(() => {});
      await p.waitForTimeout(500);
      for (let i = 0; i < 80; i++){
        await p.evaluate(() => { if ([...document.querySelectorAll('.sheet')].some(x => !x.hidden)) __bj.hideSheets(); });
        const l = await p.$$eval('#actions button:not([disabled])', bs => bs.map(x => x.textContent));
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
  out.offLines = await p.evaluate(() => window.__texts.slice());
  out.names.rarely = await setLevel(1); out.rarely = await play(60);
  out.names.sometimes = await setLevel(2); out.sometimes = await play(60);
  out.names.every = await setLevel(4); out.everyHand = await play(60);
  out.stored = await p.evaluate(() => __bj.S.settings.rules.talk);
  out.shuffleCalls = await p.evaluate(() => window.__shuf);
  out.errors = errs;
  const checks = [
    ['offSaysNothing', out.off === 0, out.off],
    ['rarelyTalksLessThanSometimes', out.rarely < out.sometimes, [out.rarely, out.sometimes]],
    ['sometimesTalksLessThanEveryHand', out.sometimes < out.everyHand, [out.sometimes, out.everyHand]],
    ['rarelyStillTalks', out.rarely > 0, out.rarely],
    ['namesInWords', out.names.off === 'Off' && out.names.rarely === 'Rarely' && out.names.sometimes === 'Sometimes' && out.names.every === 'Every hand', out.names],
    ['settingStored', out.stored === 4, out.stored],
    ['noPageErrors', !errs.length, errs],
  ];
  console.log(JSON.stringify(out));
  for (const [n, ok, got] of checks) console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : '  got: ' + JSON.stringify(got)));
  await b.close(); fs.unlinkSync(path.join(__dirname, PAGE));
  process.exitCode = checks.every(c => c[1]) ? 0 : 1;
})().catch(e => { console.error(e); try { fs.unlinkSync(path.join(__dirname, PAGE)); } catch (_) {} process.exitCode = 1; });
