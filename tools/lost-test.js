// The end screen says what you lost, and only that (Mike, 2026-12-19: "For the end game modals, if they lost tell the player
// what they lost - their house, parent's house, buried in desert etc. If they didn't borrow from juice man tell the player what
// he lost of house, parents, etc.", then "don't say what's kept in juice man ending or any ending. just what's lost").
// Checks every losing ending: the juice man's four (his harm, plus savings and house only if the casino took them earlier in
// the game), the parents' house taken for an old-style marker (savings, house, parents' house), and a game that ended before
// this (no list, just its ending). Fails on the old game, which had no list. Usage: node tools/lost-test.js [shotsdir]
const { chromium } = require('playwright'); const fs = require('fs'); const shots = process.argv[2];
const HOOK = "window.__bj = { get S(){ return S; }, sharkSeize, markerCollect, showDead, hideSheets, render, applyMotion, giveRankLine, get queue(){ return sheetQueue; } };\n";
const url = require('./test-page')('lost-page.html', HOOK);
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.stack || e.message));
  await p.goto(url); await p.waitForTimeout(1200); if (await p.isVisible('#bankStart')) await p.click('#bankStart'); await p.waitForTimeout(400);
  const reset = () => p.evaluate(() => { const S = __bj.S; S.dead = null; S.settings.rules.motion = false; __bj.applyMotion(); S.fenceLast = 1e9; S.savings = undefined; S.home = undefined; S.folks = undefined; S.pmLine = undefined;
    S.card = 0; S.pm = 0; S.shark = 0; S.mStop = false; S.line = null; S.stash = []; S.cash = (S.cash || []).filter(c => c.s !== S.session); S.bankroll = 0; __bj.queue.length = 0; __bj.hideSheets(); document.getElementById('deadSheet').hidden = true; });
  const end = async () => { await p.waitForTimeout(1500); await p.evaluate(() => __bj.showDead()); await p.waitForTimeout(200);
    return { all: (await p.innerText('#deadSheet')).replace(/\n+/g, ' / '), lost: await p.isVisible('#deadLost') ? await p.innerText('#deadLost') : null }; };
  const cases = [
    ['desert, after the casino took savings and the house', { savings: 0, home: 0, shark: 200000 }, 'What you lost: your life · savings $5,000 · house $300,000', 'juice-desert'],
    ['kneecaps, nothing else taken', { shark: 50000 }, 'What you lost: your kneecaps', 'juice-knees'],
    ['hands, part of the house taken', { savings: 0, home: 256000, shark: 5000 }, 'What you lost: your hands · savings $5,000 · house $44,000', 'juice-hands'],
    ['roughed up', { shark: 500 }, 'What you lost: your pride', 'juice-rough'],
  ];
  for (const [name, set, want, shot] of cases){
    await reset();
    await p.evaluate(set => { const S = __bj.S; Object.assign(S, set); __bj.sharkSeize(Math.round(S.shark * 0.2), 300); }, set);
    const e = await end();
    ok(e.lost === want, 'juice man, ' + name + ': ' + e.lost);
    ok(!/kept|still have|parents/i.test(e.all.split('What you lost')[0] + (e.lost || '').replace(want, '')), '  nothing kept is mentioned');
    if (shots && shot === 'juice-desert') await p.locator('#deadSheet .panel').screenshot({ path: shots + '/' + shot + '-end.png' });
  }
  // an unpaid casino debt at a juice-man ending takes what backed it, one thing at a time and each whole, until it is covered
  // (Mike, 2026-12-21: "assume that if any debt can't be paid the collateral is taken. Even if it's not for the full value",
  // then on owing $1,000: "They'd have taken his savings"); he had ended at Swordfish with kneecaps only
  const debts = [
    ['marker owed $1,000: the savings cover it', () => { const S = __bj.S; __bj.giveRankLine(3); S.card = 1000; S.shark = 50000; }, 'What you lost: your kneecaps · savings $5,000', /You still owed the casino \$1,000, so it took your savings\./],
    ['marker owed $20,000: savings, then the house', () => { const S = __bj.S; __bj.giveRankLine(3); S.card = 20000; S.shark = 50000; }, 'What you lost: your kneecaps · savings $5,000 · house $300,000', /You still owed the casino \$20,000, so it took your savings and your house\./],
    ['marker owed beyond the house, parents’ house in the old way', () => { const S = __bj.S; __bj.giveRankLine(3); S.folks = 300000; S.pmLine = false; S.card = 400000; S.shark = 50000; }, 'What you lost: your kneecaps · savings $5,000 · house $300,000 · parents’ house $300,000', /so it took your savings, your house and your parents’ house\./],
    ['marker owed $1,000, parents’ house in the old way: only the savings', () => { const S = __bj.S; __bj.giveRankLine(3); S.folks = 300000; S.pmLine = false; S.card = 1000; S.shark = 50000; }, 'What you lost: your kneecaps · savings $5,000', /so it took your savings\./],
    ['marker on the parents’ house owed', () => { const S = __bj.S; __bj.giveRankLine(3); S.folks = 300000; S.pmLine = true; S.pm = 2000; S.shark = 50000; }, 'What you lost: your kneecaps · parents’ house $300,000', /You still owed the casino \$2,000, so it took your parents’ house\./],
    ['nothing owed to the casino: nothing taken', () => { const S = __bj.S; __bj.giveRankLine(3); S.card = 0; S.shark = 50000; }, 'What you lost: your kneecaps', null],
  ];
  for (const [name, set, want, says] of debts){
    await reset(); await p.evaluate(set); await p.evaluate(() => __bj.sharkSeize(Math.round(__bj.S.shark * 0.2), 300));
    const e = await end();
    ok(e.lost === want, 'juice man, ' + name + ': ' + e.lost);
    if (says) ok(says.test(e.all), '  the ending says what the casino took: ' + e.all.split('What you lost')[0]);
    else ok(!/still owed the casino/.test(e.all), '  no casino line when nothing was owed');
  }
  // the parents' house, put up the old way at Whale: the casino collects chips, savings, the house, then the parents' house
  await reset();
  await p.evaluate(() => { const S = __bj.S; __bj.giveRankLine(5); S.folks = 300000; S.card = 700000; S.mStop = true; S.bankroll = 1000; __bj.markerCollect(4); });   // since 2026-12-20 only what is owed comes off the parents' house: owe more than all of it
  const h = await end();
  ok(h.lost === 'What you lost: savings $5,000 · house $300,000 · parents’ house $300,000', 'parents’ house, no juice man: ' + h.lost);
  ok(/Your parents lost their house/i.test(h.all), '  with its own ending');
  // a game that ended before the list: just its ending
  await reset();
  await p.evaluate(() => { const S = __bj.S; S.dead = { t: Date.now(), cut: 100, chips: 0, owed: 500, sharkOwed: 500, fate: 0, hands: 40, stuff: 0, game: S.session }; });
  const old = await end();
  ok(old.lost === null && /roughed up/i.test(old.all), 'an old saved ending shows no list, only its ending');
  // the list's text is readable: 16px or more, and 4.5:1 against the panel
  await reset(); await p.evaluate(() => { const S = __bj.S; S.shark = 200000; __bj.sharkSeize(40000, 300); }); await end();
  const look = await p.evaluate(() => { const el = document.getElementById('deadLost'), cs = getComputedStyle(el); let bg = null, n = el;
    while (n && !bg){ const c = getComputedStyle(n).backgroundColor; if (c && c !== 'rgba(0, 0, 0, 0)' && c !== 'transparent') bg = c; n = n.parentElement; }
    return { size: parseFloat(cs.fontSize), color: cs.color, bg }; });
  const lum = c => { const [r, g, bl] = c.match(/[\d.]+/g).map(Number).slice(0, 3).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * bl; };
  const ratio = look.bg ? (Math.max(lum(look.color), lum(look.bg)) + 0.05) / (Math.min(lum(look.color), lum(look.bg)) + 0.05) : 0;
  ok(look.size >= 16 && ratio >= 4.5, 'readable: ' + look.size + 'px, contrast ' + ratio.toFixed(1) + ':1 (' + look.color + ' on ' + look.bg + ')');
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close(); fs.unlinkSync(__dirname + '/lost-page.html');
  console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0);
})();
