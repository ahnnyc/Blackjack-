// After paying the juice man, the game says what you still owe him (Mike, 2026-12-13: "show what I still owe after paying").
// He paid the juice man's interest, saw the same amount owed, and thought the payment hadn't counted: paying only the interest
// doesn't lower what you owe. Owing $112,000 with $100,000 in chips: the interest choice says you'll still owe $112,000, paying
// a card on screen says so after paying it, paying $10,000 of it says $102,000 is left, and paying it all says he's paid off.
// (The table's message line says the same, but only screen readers hear it.)
// Usage: node tools/juice-still-owe-test.js [shotsdir]   (reads tools/game.html)
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname, shots = process.argv[2];
const url = require('./page')('jso-page.html', { hook: 'window.__bj = { get S(){ return S; }, hideSheets, render, applyMotion, openCashier };' });
const out = {}, fails = []; const check = (n, ok, got) => { out[n] = got; if (!ok) fails.push(n); };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  const p = await ctx.newPage(), errs = []; p.on('pageerror', e => errs.push(e.stack || e.message));
  const shot = async n => { if (shots) await p.screenshot({ path: shots + '/' + n + '.png' }); };
  await p.goto(url); await p.waitForTimeout(1500); if (await p.isVisible('#bankStart')) await p.click('#bankStart'); await p.waitForTimeout(400);
  await p.evaluate(() => { const S = __bj.S; __bj.hideSheets(); S.settings.rules.motion = false; S.settings.rules.dealerTalk = false; S.settings.rules.talk = 0; __bj.applyMotion(); S.fenceLast = 1e9;
    S.bankroll = 100000; S.shark = 112000; S.sharkNext = 5; __bj.render(); });
  // what the card on screen says after paying (and the message line screen readers hear), then OK
  const msg = async () => { const t = await p.evaluate(() => ({ h: document.getElementById('fenceSheet').hidden ? '' : document.getElementById('fenceH').textContent,
      card: document.getElementById('fenceSheet').hidden ? '' : document.getElementById('fenceText').innerText.replace(/\n+/g, ' / '), heard: document.getElementById('msg').innerText }));
    out['card' + (++cards)] = t; return t; };
  let cards = 0;
  const ok = async () => { await p.click('#fenceBtns button.take, #fenceBtns button:last-child'); await p.waitForTimeout(300); };
  const openPay = async () => { await p.evaluate(() => { __bj.hideSheets(); __bj.openCashier('sharkPay'); }); await p.waitForTimeout(400); };
  // 1. the interest choice says paying it leaves what you owe as it is
  await openPay();
  const opt = await p.locator('#sharkPayOpts button').first().innerText(); out.interestChoice = opt.replace(/\n+/g, ' / ');
  check('choiceSaysStillOwe', /You still owe him \$112,000\./.test(opt), opt);
  await p.locator('#sharkPayOpts button').first().scrollIntoViewIfNeeded(); await shot('1-choice');
  await p.locator('#sharkPayOpts button').first().click(); await p.waitForTimeout(500);
  const m1 = await msg(); await shot('2-paid-interest');
  check('interestCard', m1.h === 'Juice man' && m1.card === 'You paid his $22,400 interest. That doesn’t lower what you owe. / You still owe him $112,000. He won’t collect again for 10 hands.' && (await p.evaluate(() => __bj.S.shark)) === 112000, m1);
  check('interestHeard', /^Paid the juice man his \$22,400 interest early\. You still owe him \$112,000\./.test(m1.heard), m1.heard);
  await ok();
  // 2. paying part of it: what's left
  await openPay();
  await p.fill('#sharkPayIn', '10000'); await p.dispatchEvent('#sharkPayIn', 'input'); await p.locator('#sharkPay').scrollIntoViewIfNeeded(); await p.click('#sharkPay'); await p.waitForTimeout(500);
  const m2 = await msg(); await shot('3-paid-part');
  check('partCard', /^You paid back \$10,000, plus his \$400 interest\. \/ You still owe him \$102,000\.$/.test(m2.card) && (await p.evaluate(() => __bj.S.shark)) === 102000, m2);
  check('partHeard', /^Paid back \$10,000, plus his \$400 interest\. You still owe him \$102,000\.$/.test(m2.heard), m2.heard);
  await ok();
  // 3. paying it all: paid off, no "still owe"
  await p.evaluate(() => { __bj.S.bankroll = 500000; __bj.render(); }); await openPay();
  await p.locator('#sharkPayOpts button').nth(1).click(); await p.waitForTimeout(500);
  const m3 = await msg(); await shot('4-paid-off');
  check('allCardPaidOff', /You owe him nothing\. He’s paid off\.$/.test(m3.card) && !/still owe/.test(m3.card + m3.heard) && /The juice man is paid off\.$/.test(m3.heard) && (await p.evaluate(() => __bj.S.shark)) === 0, m3);
  await ok(); check('okCloses', await p.evaluate(() => document.getElementById('fenceSheet').hidden), 0);
  out.errors = errs; out.fails = fails; console.log(JSON.stringify(out, null, 1)); await b.close(); fs.unlinkSync(dir + '/jso-page.html');
  process.exit(fails.length || errs.length ? 1 : 0);
})();
