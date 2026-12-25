// The buttons stay at one height whatever the money's box holds (Mike, 2026-12-25: "the buttons are moving up and down on the screen
// they should remain stationary"): plain, owing, owing millions, free play, all of them at once, while betting and in a hand; and in a
// browser tab the game keeps the height it has with the browser's bar at its largest, so the bar shrinking moves nothing. A browser
// here has no such bar, so that part is checked with a stand-in height. Usage: node tools/stationary-test.js [shotsdir]
const { chromium } = require('playwright'); const fs = require('fs'), shots = process.argv[2], file = __dirname + '/stationary-page.html';
const HOOK = "window.__bj = { get S(){ return S; }, set R(v){ R = v; }, get R(){ return R; }, hideSheets, render, fitDeck };\n";
const STATES = { plain: [1000, 0, 0], owing: [1000, 5000, 0], 'owing millions': [1234567.5, 2345678, 0], 'free play': [1000, 0, 500], all: [1234567.5, 1000000.5, 500] };
(async () => {
  const src = fs.readFileSync(__dirname + '/../index.html', 'utf8').replace('<script src="lock.js"></script>', '').replace('/* ---------- boot ---------- */', () => HOOK + '/* ---------- boot ---------- */');
  if (!/html\.in-tab #app\{height:100svh\}/.test(src)) throw new Error('the browser-tab height is missing');
  fs.writeFileSync(file, src.replace('html.in-tab #app{height:100svh}', 'html.in-tab #app{height:var(--bar-largest, 100svh)}'));
  const b = await chromium.launch(), fails = [];
  await Promise.all([[320, 568], [375, 548], [375, 667], [402, 714], [402, 874], [430, 932]].map(async ([w, h]) => {
    const p = await (await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: shots ? 2 : 1, isMobile: true, hasTouch: true, serviceWorkers: 'block' })).newPage(), errs = [], seen = {}, bad = [];
    p.on('pageerror', e => errs.push(e.message)); await p.route(/fonts/, r => r.abort()); await p.goto('file://' + file); await p.waitForTimeout(1500); if (await p.isVisible('#bankStart')) await p.click('#bankStart');
    await p.evaluate(h => document.documentElement.style.setProperty('--bar-largest', h + 'px'), h);
    const look = async (tag, name) => { await p.waitForTimeout(250); const m = await p.evaluate(() => { const y = e => e ? Math.round(e.getBoundingClientRect().top * 2) / 2 : null, B = document.getElementById('bank'), sub = B.querySelector('.bank-sub'), r = B.getBoundingClientRect(), A = document.getElementById('bankAmt').getBoundingClientRect(), s = sub.getBoundingClientRect();
        const kids = [...sub.children].filter(x => !x.hidden).map(x => x.getBoundingClientRect());
        return { pos: { panel: y(document.getElementById('ctl')), rows: [...document.querySelectorAll('#actions > .row')].map(y).join(), chips: y(document.querySelector('#chips button')), count: y(document.getElementById('countBox')) },
          spill: kids.some(k => k.right > innerWidth || k.left < 0) ? 'wide ' + getComputedStyle(sub).fontSize : kids.some(k => k.top < A.bottom - 3) ? 'overlap' : r.height > 48.5 || (kids.length && s.bottom > r.bottom + 2) ? 'tall' : '' }; });
      if (m.spill) bad.push(tag + ' ' + name + ' does not fit ' + m.spill); const k = JSON.stringify(m.pos); if (!seen[tag]) seen[tag] = k; else if (seen[tag] !== k) bad.push(tag + ' ' + name + ' moved ' + seen[tag] + ' to ' + k);
      if (shots && w === 402 && h === 714) await p.screenshot({ path: shots + '/st-' + tag + '-' + name.replace(/ /g, '-') + '.png' }); };
    const set = ([cash, owe, fp]) => p.evaluate(([cash, owe, fp]) => { const S = __bj.S; __bj.hideSheets(); S.bankroll = cash; S.card = owe; S.clubCard = fp ? { t: 1, fp, up: 6 } : null; __bj.render(); }, [cash, owe, fp]);
    for (const n in STATES){ await set(STATES[n]); await look('betting', n); }
    await p.setViewportSize({ width: w, height: h + 60 }); await look('betting', 'all'); if (shots && w === 402 && h === 714) await p.screenshot({ path: shots + '/st-bar.png' }); await p.setViewportSize({ width: w, height: h });
    await set(STATES.plain); await p.evaluate(() => { const S = __bj.S; Object.assign(S.settings.rules, { sound: false, dealerTalk: false }); S.round = null; S.table = 0; S.settings.decks = S.shoeDecks = 6; S.shoe = Array(50).fill(7).concat([9, 6, 3, 9], Array(258).fill(7)); S.pos = 50; S.bet = 25; __bj.render(); });
    await p.click('#actions .btn.primary'); await p.waitForSelector('#actions button:text-is("Hit"):not([disabled])', { timeout: 15000 }).catch(async () => bad.push('no hand: ' + await p.evaluate(() => (__bj.R ? __bj.R.phase + JSON.stringify(__bj.R.hands) : 'none') + document.getElementById('actions').innerText + [...document.querySelectorAll('.sheet:not([hidden])')].map(x => x.innerText.slice(0, 80)))));
    for (const n in STATES){ await set(STATES[n]); await look('hand', n); }
    const a = JSON.parse(seen.betting), c = JSON.parse(seen.hand); if (a.panel !== c.panel || a.count !== c.count || a.rows.split(',').pop() !== c.rows.split(',').pop()) bad.push('Deal is not level with Hit ' + seen.betting + seen.hand);
    if (errs.length) bad.push(errs[0]); if (bad.length) fails.push(w + 'x' + h); console.log((bad.length ? 'FAIL ' : 'PASS ') + w + 'x' + h + ' ' + (bad.slice(0, 4).join('; ') || seen.hand)); await p.close();
  }));
  await b.close(); fs.unlinkSync(file); console.log(fails.length ? 'FAIL ' + fails.join(', ') : 'PASS all'); process.exit(fails.length ? 1 : 0);
})();
