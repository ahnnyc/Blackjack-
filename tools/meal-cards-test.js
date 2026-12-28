// The meal menu cards (Mike, 2026-12-11: "present the meal reports as if they were itemized off of a menu", "build it the
// one-line-item way", then "Go"). Checks, on an iPhone 13 (from the home screen) with Reduce Motion on: each of the seven places you eat gets its
// own card with the restaurant and what you had as a list (bullets below fine dining, none from there up; the big price beside the list again, a dollar sign only below fine dining (Mike, 2026-12-21: "you removed the large price")); a paid meal has no stamp (2026-12-12) and the stamp says COMPED
// or FREE in words; nothing on a card is under 16px or under 4.5:1 contrast; no card scrolls; and, through the real offline
// helper, the cards' fonts are saved while online and still used once the phone is offline.
// Usage: node tools/meal-cards-test.js [shotsdir]
const { chromium, devices } = require('playwright'); const shots = process.argv[2];
const TIERS = [['fast', 0, 1000, 'Bebas Neue', '$'], ['court', 2000, 1000, 'Bebas Neue', '$'], ['diner', 6000, 1500, 'Alfa Slab One', '$'], ['cafe', 15000, 3000, 'Caveat', '$'],   // the last field: bullets (cheaper places) or not (fine dining up), 2026-12-21
  ['fine', 50000, 5000, 'Cormorant Garamond', ''], ['chef', 2000000, 200000, 'Playfair Display', ''], ['pent', 6000000, 900000, 'Cinzel', '']];
(async () => {
  const site = await require('./serve')(), fs = require('fs'), page = site.dir + '/index.html';   // the served copy gets a handle on the game for the test
  fs.writeFileSync(page, fs.readFileSync(page, 'utf8').replace('/* ---------- boot ---------- */', 'FIRST_DAY_HOLD.on = false; CAP.on = false;   // the test jumps straight to each rank\nwindow.__bj = { get S(){ return S; }, MEAL_LUCK, hideSheets, render, stayBill };\n/* ---------- boot ---------- */'));
  const b = await chromium.launch();
  // an iPhone 13 from the home screen: 844 points tall, less the clock bar and home bar (47 and 34), which the test browser doesn't leave
  const ctx = await b.newContext({ ...devices['iPhone 13'], viewport: { width: 390, height: 763 }, reducedMotion: 'reduce' });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  const fails = [], out = {}; const check = (n, ok, got) => { out[n] = got; if (!ok) fails.push(n); };
  await p.goto(site.url); await p.evaluate(() => navigator.serviceWorker.ready); await p.reload();
  if (await p.isVisible('#bankStart')) await p.click('#bankStart'); await p.waitForTimeout(6000);   // the game asks for the cards' fonts 4 seconds after opening
  await ctx.setOffline(true); await p.reload(); await p.waitForTimeout(1500);
  if (await p.isVisible('#fenceSheet')) { await p.click('#fenceBtns button.take, #fenceBtns button:last-child'); await p.waitForTimeout(300); }
  check('offline', await p.evaluate(() => !navigator.onLine && !!navigator.serviceWorker.controller), '');
  const meal = (pres, chips, i, roll, set) => p.evaluate(([pres, chips, i, roll, set]) => {
    const { S, MEAL_LUCK, hideSheets, render, stayBill } = __bj; MEAL_LUCK.roll = () => roll; hideSheets(); S.settings.rules.motion = false; S.settings.rules.stay = true; S.fenceLast = 1e9; S.presHigh = 0, S.playPres = pres; S.bankroll = chips;
    S.card = 0; S.shark = 0; S.deals = {}; S.stash = []; S.level = 0; S.dishLast = {}; S.usedPaid = 0; S.rankBonus = 0; S.people = {}; S.choice = {}; S.gifted = 0; S.mealW = 0; S.mealN = 0; Object.assign(S, set || {}); render(); hideSheets(); S.day = { ok:0, all:0, bills:0 };
    document.getElementById('fenceText').textContent = ''; const b0 = S.bankroll; stayBill(i, 1); return b0;   // emptied first, so the card read is this meal's
  }, [pres, chips, i, roll, set]);
  const read = async () => { await p.waitForSelector('#fenceText .mc'); return p.evaluate(async () => {
    await document.fonts.ready;
    const lum = c => { const m = c.match(/[\d.]+/g).map(Number); const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }; return .2126 * f(m[0]) + .7152 * f(m[1]) + .0722 * f(m[2]); };
    let minF = 99, minC = 99;
    document.querySelectorAll('#fenceText *').forEach(el => { if (![...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) return;
      const cs = getComputedStyle(el); minF = Math.min(minF, parseFloat(cs.fontSize));
      let a = el, bg; while (a){ const c = getComputedStyle(a).backgroundColor; if (!/rgba\(.*, 0\)$/.test(c)){ bg = c; break; } a = a.parentElement; }
      const l1 = lum(cs.color), l2 = lum(bg); minC = Math.min(minC, (Math.max(l1, l2) + .05) / (Math.min(l1, l2) + .05)); });
    const card = document.querySelector('#fenceText .mc'), pn = document.querySelector('#fenceSheet .panel'), q = s => (card.querySelector(s) || {}).textContent || '';
    const pcs = getComputedStyle(card.querySelector('.mc-place') || card.querySelector('.mc-top')), fam = pcs.fontFamily.split(',')[0].replace(/"/g, '');
    const face = pcs.fontStyle + ' ' + pcs.fontWeight + ' 24px "' + fam + '"';   // the very face the restaurant's name is set in
    return { kind: card.className, mood: q('.mc-mood'), top: q('.mc-top'), mealTag: !!card.querySelector('.mc-meal'), place: q('.mc-place') || q('.mc-top'), price: q('.mc-price'), items: card.querySelectorAll('.mc-list li').length, bullets: getComputedStyle(card.querySelector('.mc-list')).listStyleType, stamp: q('.mc-stamp'), note: q('.mc-note'), minF, minC: Math.round(minC * 10) / 10,
      scrolls: pn.scrollHeight > pn.clientHeight + 1, font: fam, fontLoaded: document.fonts.check(face) && [...document.fonts].some(f => f.family.replace(/"/g, '') === fam && f.status === 'loaded'),
      money: __bj.S.bankroll };
  }); };
  for (const [k, pres, chips, font, cur] of TIERS){
    const b0 = await meal(pres, chips, 2, k === 'pent' ? 0.5 : 0.99), r = await read(), spent = b0 - r.money;
    const paid = k !== 'pent';
    check(k, r.kind === 'mc c-' + k && r.place.length > 2 && (cur ? /^\$[\d,]+$/ : /^[\d,]+$/).test(r.price) && (!paid || r.price.replace('$', '') === spent.toLocaleString('en-US')) && r.items >= 2 && (cur ? r.bullets === 'disc' : r.bullets === 'none') && r.minF >= 16 && r.minC >= 4.5 && !r.scrolls
      && r.font === font && r.fontLoaded && (paid ? r.stamp === '' && spent > 0 && r.note === '$' + spent.toLocaleString('en-US') + ', taken from your chips.'
        : /^comped$/i.test(r.stamp) && spent === 0 && r.note === 'On the house, as always.'), [r, spent]);
    // the meal is named in the sentence and nowhere up top (Mike, 2026-12-15)
    check(k + 'MealInSentence', /\b(dinner|supper)\b/i.test(r.mood) && !/dinner|supper/i.test(r.top) && !r.mealTag, [r.mood, r.top]);
    if (shots) await p.screenshot({ path: shots + '/meal-card-' + k + '.png' });
  }
  // comped by luck, and the hired chef's free meal
  await meal(50000, 5000, 1, 0.2); const c = await read();
  check('compedByLuck', /lunch|midday meal/i.test(c.mood) && /^comped$/i.test(c.stamp) && c.note === 'The casino picked up the check.', c);
  await meal(1000000, 50000, 2, 0.5, { deals: { chefhire: 1e9 } }); const f = await read();
  check('chefFree', /dinner|supper/i.test(f.mood) && /^free$/i.test(f.stamp) && f.note === 'Nothing taken from your chips.', f);
  out.errors = errs; out.fails = fails; console.log(JSON.stringify(out, null, 1));
  await b.close(); await site.close();
  const ok = !fails.length && !errs.length; console.log(ok ? 'PASS' : 'FAIL'); process.exitCode = ok ? 0 : 1;
})();
