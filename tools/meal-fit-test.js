// No meal ever scrolls (Mike, 2027-01-02: "We don't want scrolling, so reduce it to where it can fit on the screen"): all 168
// meals, with the longest opening line, both paid and with the COMPED stamp, on five phone sizes down to an iPhone SE in
// Safari (375 by 553) with its bars showing. Checks that the whole card and its OK button fit and nothing is under 16px,
// and that each line is at most 76 letters and each meal 172.
// Usage: node tools/meal-fit-test.js
const { chromium, devices } = require('playwright'), fs = require('fs');
const SIZES = [[440, 820], [390, 763], [390, 664], [375, 647], [375, 553]];
(async () => {
  const site = await require('./serve')(), pg = site.dir + '/index.html', errs = [], bad = [], out = {};
  fs.writeFileSync(pg, fs.readFileSync(pg, 'utf8').replace('/* ---------- boot ---------- */', "FIRST_DAY_HOLD.on = false; CAP.on = false; window.__m = { get S(){ return S; }, MENUS, MEAL_MOOD, LIFE, mealCard, fenceSheet, foodArt, okBtn, hideSheets, money };\n/* ---------- boot ---------- */"));
  const b = await chromium.launch();
  for (const [w, h] of SIZES){
    const c = await b.newContext({ ...devices['iPhone 13'], viewport: { width: w, height: h }, reducedMotion: 'reduce' }), p = await c.newPage(); p.on('pageerror', e => errs.push(e.message));
    await p.goto(site.url); await p.waitForTimeout(1000); if (await p.isVisible('#bankStart')) await p.click('#bankStart'); await p.waitForTimeout(5500);   // the cards' fonts are asked for 4 seconds after opening
    const r = await p.evaluate(async () => {
      const m = __m, rows = [];
      for (const pass of [0, 1]) for (const pl of new Set(m.LIFE.map(l => l.eat))){   // twice: the first pass brings in the fonts
        const L = m.LIFE.find(l => l.eat === pl); if (!pass){ m.fenceSheet('', m.foodArt(pl), m.mealCard(L, 0, pl, ['A'], 'Had it at', 'Comped', 'x'), [m.okBtn()]); await new Promise(r => setTimeout(r, 400)); await document.fonts.ready; continue; }
        for (let i = 0; i < 3; i++) for (const [raw, place] of m.MENUS[pl][i]) for (const [stamp, note] of [['', m.money(L.meals[i]) + ', taken from your chips.'], ['Comped', pl === 'the casino’s diner' || pl === 'a café' ? 'Your casino host picked up the check. That doesn’t happen often.' : 'The casino picked up the check.']]){
          if (stamp && /fast-food|food court/.test(pl)) continue;   // never comped
          const mood = m.MEAL_MOOD[pl][i].slice().sort((a, b) => b.length - a.length)[0];
          m.fenceSheet('', m.foodArt(pl), m.mealCard(L, i, place, raw, mood, stamp, note), [m.okBtn()]);
          const pn = document.querySelector('#fenceSheet .panel'), fs = Math.min(...[...document.querySelectorAll('#fenceText *')].filter(e => [...e.childNodes].some(n => n.nodeType === 3 && n.data.trim())).map(e => parseFloat(getComputedStyle(e).fontSize)));
          const ok = document.querySelector('#fenceBtns button').getBoundingClientRect(), say = document.querySelector('#fenceText .mc');
          rows.push([pl, place, i, stamp, pn.scrollHeight - pn.clientHeight, fs, ok.bottom <= innerHeight && say.scrollWidth <= say.clientWidth + 1, (document.querySelector('#fenceSheet').className.match(/m\d/g) || []).length]);
        }
      }
      return rows; });
    const miss = r.filter(x => x[4] > 1 || x[5] < 16 || !x[6]); bad.push(...miss.map(x => [w + 'x' + h, ...x]));
    const steps = {}; r.forEach(x => { const k = x[0]; steps[k] = Math.max(steps[k] || 0, x[7]); }); out[w + 'x' + h] = { cards: r.length, scroll: miss.length, tightest: steps };
    if (w === 375 && h === 553) out.long = await p.evaluate(() => Object.values(__m.MENUS).flat(2).filter(d => d[0].some(t => t.length > 76) || d[0].join('').length > 172).map(d => d[1]));
    await c.close();
  }
  await b.close(); await site.close(); out.bad = bad.slice(0, 20); out.badN = bad.length; out.errors = errs; console.log(JSON.stringify(out, null, 1));
  const good = !bad.length && !errs.length && !out.long.length; console.log(good ? 'PASS' : 'FAIL'); process.exitCode = good ? 0 : 1;
})();
