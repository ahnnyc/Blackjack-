// Chips, what you owe and net worth roll as one (Mike, 2026-12-22: "After a hand is played total up the owed and net worth
// like you do with the bankroll. All three should roll up and down together"). Reads the panel on every frame through a won
// hand, borrowing, paying back, a charge right as you deal, and with Animations off. Usage: node tools/money-roll-test.js [shotsdir]
const { chromium } = require('playwright'); const shots = process.argv[2];
const url = require('./page')('mroll-page.html', { hook: 'window.__bj = { get S(){ return S; }, get R(){ return R; }, render, hideSheets, moneyMove, showMove, applyMotion };', rules: { fence: false, warn: false }, autoClose: true });
const fails = []; const check = (n, ok, got) => { console.log((ok ? 'ok   ' : 'FAIL ') + n + (ok ? '' : ' ' + JSON.stringify(got))); if (!ok) fails.push(n); };
(async () => {
  const b = await chromium.launch();
  await Promise.all([[390, 844], [320, 568]].map(async ([w, h]) => {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await ctx.route(/^https?:/, r => r.abort());
    const p = await ctx.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto(url + '?deal=win'); await p.waitForTimeout(1200);
    if (await p.isVisible('#bankStart')) await p.click('#bankStart');
    await p.evaluate(() => {
      const n = id => { const e = document.getElementById(id), t = e.textContent; return (/minus/.test(t) ? -1 : 1) * Number(t.replace(/[^0-9.]/g, '') || 0); };
      window.__log = [];
      const f = () => { const l = window.__log, ctl = document.getElementById('ctl').getBoundingClientRect(), x = { c: n('bankAmt'), o: n('oweV'), n: n('netV'), hid: document.getElementById('netV').hidden, paid: !!(__bj.R && __bj.R.paid), done: !!(__bj.R && __bj.R.phase === 'done'), top: Math.round(ctl.top) };
        const y = l[l.length - 1]; if (!y || JSON.stringify(x) !== JSON.stringify(y)) l.push(x); requestAnimationFrame(f); };
      requestAnimationFrame(f);
    });
    const tag = w + ': ', clear = () => p.evaluate(() => { window.__log.length = 0; }), log = () => p.evaluate(() => window.__log.slice());
    const together = l => l.filter(x => !x.hid && Math.abs(x.c - x.o - x.n) > 0.011);
    // the panel may settle to a new height once in a roll (a line wraps, or the debt line goes), never back and forth
    const steady = l => { const t = l.map(x => x.top).filter((v, i, a) => !i || v !== a[i - 1]); return new Set(t).size === t.length && t.length <= 2; };
    const mids = (l, k, lo, hi) => new Set(l.map(x => x[k]).filter(v => v > lo && v < hi)).size;
    const set = (card, chips) => p.evaluate(([card, chips]) => { const S = __bj.S; S.line = { id: 'gold', name: 'credit', limit: 50000, rate: 0 }; S.card = card; S.bankroll = chips; S.debtSeen = null; __bj.render(); }, [card, chips]);

    await set(3000, 2000); await p.waitForTimeout(1700);
    await p.click('.chip.c100:not([disabled])'); await p.waitForTimeout(150); await clear();
    await p.click('#actions .betrow button:first-child:not([disabled])');
    await p.waitForSelector('#actions button:text-is("Stand"):not([disabled])', { timeout: 20000 }); await p.click('#actions button:text-is("Stand")');
    await p.waitForFunction(() => __bj.R && __bj.R.paid, null, { timeout: 30000 }); await p.waitForTimeout(500);
    let l = await log(), last = l[l.length - 1];
    check(tag + 'a won hand: net worth is always chips minus debt', !together(l).length, together(l).slice(0, 3));
    check(tag + 'a won hand: chips and net worth both roll up', mids(l, 'c', 1900, 2100) > 5 && mids(l, 'n', -1100, -900) > 5, [mids(l, 'c', 1900, 2100), mids(l, 'n', -1100, -900)]);
    check(tag + 'a won hand: ends right', last.c === 2100 && last.o === 3000 && last.n === -900, last);

    await p.waitForTimeout(3000); await clear();
    await p.evaluate(() => { const S = __bj.S; S.card += 1000; const x = __bj.moneyMove(1000, 'card'); __bj.render(); __bj.showMove(x, document.getElementById('openCredit'), document.getElementById('bankAmt')); });
    await p.waitForTimeout(600); if (shots) await p.screenshot({ path: shots + '/roll-' + w + '.png' }); await p.waitForTimeout(1200);
    l = await log(); last = l[l.length - 1];
    check(tag + 'borrowing: chips and debt roll up in step', !together(l).length && mids(l, 'c', 2100, 3100) > 5 && l.every(x => Math.abs((x.c - 2100) - (x.o - 3000)) < 0.011) && last.o === 4000 && last.c === 3100, last);
    check(tag + 'borrowing: the panel holds steady, no cents flicker', steady(l) && l.every(x => Number.isInteger(x.c) && Number.isInteger(x.o)), l.map(x => x.top));

    await clear();
    await p.evaluate(() => { const S = __bj.S, x = __bj.moneyMove(-300, 'vig'); S.card += 500; __bj.render(); __bj.showMove(x, document.getElementById('bankAmt'), document.getElementById('openCredit')); });
    await p.waitForTimeout(1800); l = await log(); last = l[l.length - 1];
    check(tag + 'a charge: chips down, debt up, net worth down together', !together(l).length && mids(l, 'c', 2800, 3100) > 5 && mids(l, 'o', 4000, 4500) > 5 && last.c === 2800 && last.o === 4500 && last.n === -1700, last);
    check(tag + 'a charge: the panel holds steady', steady(l), l.map(x => x.top));

    await set(500, 2800); await p.waitForTimeout(1700); await clear();
    await p.evaluate(() => { const S = __bj.S; S.card = 0; const x = __bj.moneyMove(-500, 'cardpay'); __bj.render(); __bj.showMove(x, document.getElementById('bankAmt'), document.getElementById('openCredit')); });
    await p.waitForTimeout(1800); l = await log(); last = l[l.length - 1];
    check(tag + 'paid off: rolls to nothing, then goes', !together(l).length && mids(l, 'o', 0, 500) > 5 && last.hid && last.c === 2300, last);

    // a debt that grows as you deal: the bet still comes off, and nothing is left on an old number
    await p.click('.chip.c100:not([disabled])', { timeout: 15000 }); await p.waitForSelector('#actions .betrow button:first-child:not([disabled])');
    await p.evaluate(() => { __bj.S.card = 700; __bj.render(); [...document.querySelectorAll('#actions button:not([disabled])')].find(x => /^(Deal|Repeat last bet|Place your bet|Bet at least)/.test(x.textContent)).click(); });
    await p.waitForSelector('#actions button:text-is("Stand"):not([disabled])', { timeout: 20000 }); await p.waitForTimeout(1500);
    l = await log(); last = l[l.length - 1];
    check(tag + 'dealing mid-roll ends on the right numbers', last.c === 2200 && last.o === 700 && last.n === 1500, last);

    await p.evaluate(() => { __bj.S.settings.rules.motion = false; __bj.applyMotion(); __bj.render(); window.__log.length = 0; __bj.S.card = 900; __bj.render(); }); await p.waitForTimeout(300);
    l = await log(); check(tag + 'Animations off: changes at once', l.every(x => x.o === 900) && l[0].n === 1300, l.slice(0, 3));
    check(tag + 'no errors', !errs.length, errs);
  }));
  await b.close(); console.log(fails.length ? 'FAILED ' + fails.length : 'ALL PASS'); process.exit(fails.length ? 1 : 0);
})();
