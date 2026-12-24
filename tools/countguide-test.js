// The Count panel is a bar and nothing else (Mike, 2026-12-03: "instead of showing a number, give me a bar across the
// screen", then "You don't need the text bar below it"). 6-deck table (ends at +-8): the marker at 50% for 0, 68.75%
// for +3, 25% for -4 and pinned to the end beyond +8; the 4-deck table's ends are +-10 (+6 there sits at 80%); a coaching line under the bar (2026-12-15); small numbers under the bar (-8 -4 0 +4 +8, and -10 -5 0 +5 +10 at 4 decks); a bet
// made on a raised count is left out of your usual bet.
// Usage: node tools/countguide-test.js [picture.png]
const { chromium } = require('playwright');
// the bet under the 0 (Mike, 2026-12-16: a short code on screen, in plain words since 2026-12-24; the full sentence only for screen readers) (Mike, 2026-12-15): usual bet $50 ($100 at the 4-deck table, its minimum since 2026-12-19); 0 or below the table minimum, +3 four times, beyond +8 capped at the table maximum
const tipsOk = (zero, high, low, pinned, four) => [zero, high, low, pinned, four].every(x => x.betUnder0 && x.scaleAbove && !x.oldLine) &&
  zero.bet === 'Bet the smallest amount' && high.bet === 'Bet 4 times your usual' && low.bet === 'Bet the smallest amount' && pinned.bet === 'Bet the maximum' && four.bet === 'Bet 8 times your usual' && /^Bet the table minimum \$\d+$/.test(zero.tip) && high.tip === 'Bet 4× your usual $200' &&
  /^Bet the table minimum/.test(low.tip) && pinned.tip === 'Bet the table maximum $250' && four.tip === 'Bet 8× your usual $800'; const fs = require('fs'); const dir = __dirname;
const HOOK = "window.__bj = { get S(){ return S; }, hideSheets, render };\n";
fs.writeFileSync(dir + '/cg2-page.html', '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>[hidden]{display:none!important}body{margin:0}</style></head><body>' +
  fs.readFileSync(dir + '/game.html', 'utf8').replace('/* ---------- boot ---------- */', HOOK + '/* ---------- boot ---------- */') + '</body></html>');
(async () => {
  const b = await chromium.launch(); const p = await (await b.newContext({ viewport: { width: 390, height: 797 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })).newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  await p.goto('file://' + dir + '/cg2-page.html'); await p.waitForTimeout(1000);
  if (await p.isVisible('#bankStart')) await p.click('#bankStart');
  // c % 13: 1 is a 2 (+1), 9 is a ten (-1), 7 is an 8 (0); 4 decks left after 104 cards of a 6-deck shoe
  const at = (pre, table = 0) => p.evaluate(([pre, table]) => { const S = __bj.S; __bj.hideSheets(); S.settings.rules.dealerTalk = false; S.round = null;
    const d = [6, 4][table]; S.table = table; S.settings.decks = d; S.bankroll = 10000; S.bet = 0; S.recent = [50, 50, 50];
    S.shoe = pre.concat(Array(d * 52 - pre.length).fill(7)); S.pos = 104; S.shoeDecks = d; __bj.render();
    return { knob: document.getElementById('cbarKnob').style.left, label: document.getElementById('cbar').getAttribute('aria-label'), scale: [...document.querySelectorAll('#cbarScale span')].map(x => x.textContent).join(' '),
      tip: document.getElementById('cbarTip').textContent, bet: document.getElementById('cbarBet').textContent,
      betUnder0: (() => { const r = document.getElementById('cbarBet').getBoundingClientRect(), m = document.querySelector('#cbar .cbar-mid').getBoundingClientRect(), k = document.getElementById('cbarKnob').getBoundingClientRect(); return Math.abs((r.left + r.right) / 2 - (m.left + m.right) / 2) < 1.5 && r.top > k.bottom; })(),
      scaleAbove: [...document.querySelectorAll('#cbarScale span')].every(x => x.getBoundingClientRect().bottom <= document.getElementById('cbarKnob').getBoundingClientRect().top + 1),
      oldLine: !!document.querySelector('.cbar-tip') }; }, [pre, table]);
  await p.waitForSelector('#countBox:not([hidden])');   // the count bar is on by default (no Count button since 2026-12-04)
  const zero = await at([]), high = await at(Array(12).fill(1)), low = await at(Array(16).fill(9)), pinned = await at(Array(60).fill(1)), four = await at(Array(12).fill(1), 1);
  await p.waitForTimeout(500);
  await at(Array(12).fill(1));
  if (process.argv[2]) await p.screenshot({ path: process.argv[2] });
  await p.evaluate(() => { __bj.S.bet = 200; __bj.S.bankroll = 9800; __bj.render(); document.querySelector('#actions .btn.primary').click(); });
  await p.waitForTimeout(2500);
  const usualKept = await p.evaluate(() => __bj.S.recent.join(','));
  // a table-minimum bet on a count of 0 or below (the line's own advice) is left out too, so following it can't sink your usual
  // each on a fresh phone (a new browser), so the $200 hand above isn't restored from its save
  const closeCards = async p => { for (let i = 0; i < 8; i++){ await p.waitForTimeout(600);   // close the "Welcome back" card (and anything queued behind it) the way a player would
    const b = await p.$('.sheet:not([hidden]) button'); if (!b) break; await b.click(); } };
  const dealAt = async (pre, amt) => { const p = await (await b.newContext({ viewport: { width: 390, height: 797 }, isMobile: true, hasTouch: true })).newPage();
    p.on('pageerror', e => errs.push(e.message)); await p.route(/fonts\.(googleapis|gstatic)/, r => r.abort()); await p.goto('file://' + dir + '/cg2-page.html'); await p.waitForTimeout(1000);
    if (await p.isVisible('#bankStart')) await p.click('#bankStart');
    await closeCards(p);
    await p.evaluate(([pre, amt]) => { const S = __bj.S; S.settings.rules.dealerTalk = false; S.round = null; S.table = 0; S.settings.decks = 6; S.shoeDecks = 6;
      S.recent = [50, 50, 50]; S.shoe = pre.concat(Array(312 - pre.length).fill(7)); S.pos = 104; S.bankroll = 10000 - amt; S.bet = amt; __bj.render(); }, [pre, amt]);
    await closeCards(p);
    await p.click('#actions .btn.primary');
    await p.waitForFunction(a => __bj.S.lastBet === a, amt, { timeout: 15000 });
    return p.evaluate(() => __bj.S.recent.join(',')); };
  const minLeftOut = await dealAt([], 25), ownKept = await dealAt([], 100);
  const out = { zero, high, low, pinned, four, usualKept, minLeftOut, ownKept, errors: errs };
  console.log(JSON.stringify(out, null, 1));
  await b.close(); fs.unlinkSync(dir + '/cg2-page.html');
  const ok = zero.knob === '50%' && zero.label === 'Count 0' && high.knob === '68.75%' && high.label === 'Count +3' && low.knob === '25%' &&
    pinned.knob === '100%' && four.knob === '80%' && tipsOk(zero, high, low, pinned, four) && zero.scale === '−8 −4 0 +4 +8' && four.scale === '−10 −5 0 +5 +10' && usualKept === '50,50,50' && minLeftOut === '50,50,50' && ownKept === '50,50,50,100' && !errs.length;
  console.log(ok ? 'PASS' : 'FAIL'); process.exit(ok ? 0 : 1);
})();
