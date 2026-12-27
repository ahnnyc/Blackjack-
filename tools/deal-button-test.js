// One Deal button between hands: yellow (red until 2026-12-27), saying only what to do, until a bet is down; then green, Deal and the amount (Mike,
// 2026-12-25: "change the place your bet button to deal button. Have it change colors from red to green so the player knows").
// Tapped yellow, it puts the last bet down; it keeps its place and size. Usage: node tools/deal-button-test.js
const { chromium } = require('playwright');
const url = require('./page')('dealbtn-page.html', { hook: 'window.__bj = { get S(){ return S; }, render, hideSheets };' });
const lum = c => { const v = c.match(/\d+/g).slice(0, 3).map(x => (x /= 255) <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
(async () => {
  const b = await chromium.launch(), fails = [], check = (n, ok, got) => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : ' ' + JSON.stringify(got))); if (!ok) fails.push(n); };
  for (const [w, h] of [[390, 763], [320, 568], [375, 600], [844, 390]]){
    const p = await (await b.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true })).newPage(), errs = []; p.on('pageerror', e => errs.push(e.message)); await p.route(/fonts/, r => r.abort());
    await p.goto(url); await p.waitForTimeout(1300); if (await p.isVisible('#bankStart')) await p.click('#bankStart'); await p.waitForTimeout(400);
    const look = () => p.evaluate(() => { const x = document.querySelector('.betrow button'), c = getComputedStyle(x), t = x.querySelector('small'), r = x.getBoundingClientRect(); return { t: x.textContent, bg: c.backgroundColor, fg: c.color, off: x.disabled, op: c.opacity, box: [r.x, r.y, r.width, r.height].map(Math.round).join(), fits: x.scrollWidth <= x.clientWidth && x.scrollHeight <= x.clientHeight + 1 && (!t || t.getBoundingClientRect().width <= r.width - 8), px: t ? parseFloat(getComputedStyle(t).fontSize) : 16 }; });
    const set = async (bet, last) => { await p.evaluate(([bet, last]) => { __bj.hideSheets(); __bj.S.bet = bet; __bj.S.lastBet = last; __bj.render(); }, [bet, last]); await p.waitForTimeout(150); return look(); };
    const yellow = x => { const v = x.bg.match(/\d+/g).map(Number); return v[0] > 200 && v[1] > 150 && v[2] < 100; }, green = x => { const v = x.bg.match(/\d+/g).map(Number); return v[1] > 2 * v[0]; };
    const none = await set(0, 0), low = await set(5, 0), again = await set(0, 25), big = await p.evaluate(() => { const y = document.querySelector('.betrow button'), t = y.querySelector('small:last-child'), was = t.textContent; t.textContent = '$1,000,000'; const ok = y.scrollWidth <= y.clientWidth && y.scrollHeight <= y.clientHeight + 1; t.textContent = was; return ok; }), n = w + 'x' + h + ' ';
    check(n + 'yellowNoBet', yellow(none) && none.off && none.t === 'Place your bet', none); check(n + 'yellowTooSmall', yellow(low) && low.off && low.t === 'Bet at least $25', low); check(n + 'yellowLastBet', yellow(again) && !again.off && again.t === 'Repeat last bet $25', again);
    await p.click('.betrow button'); await p.waitForTimeout(900); const ready = await look(); check(n + 'tapPutsBetDown', green(ready) && ready.t === 'Deal $25' && (await p.evaluate(() => __bj.S.bet === 25 && !__bj.S.round)), ready);
    const all = [none, low, again, ready]; check(n + 'samePlace', new Set(all.map(x => x.box)).size === 1, all.map(x => x.box)); check(n + 'fitsAndReads', big && all.every(x => x.fits && x.px >= 16 && x.op === '1' && (Math.max(lum(x.fg), lum(x.bg)) + .05) / (Math.min(lum(x.fg), lum(x.bg)) + .05) >= 4.5), all);
    await p.click('.betrow button'); check(n + 'thenDeals', await p.waitForFunction(() => !!__bj.S.round, null, { timeout: 8000 }).then(() => true, () => false), await p.evaluate(() => [document.getElementById('fenceH').textContent, document.getElementById('msg').textContent])); check(n + 'noErrors', !errs.length, errs); await p.close(); }
  console.log(fails.length ? 'FAIL ' + fails.join(', ') : 'PASS all'); await b.close(); process.exit(fails.length ? 1 : 0);
})();
