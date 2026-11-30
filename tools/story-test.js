// Your story (Mike, 2026-11-30): the rank screen tells how far you've come, how you live now and where you're
// going, in money. Checks the bet and buy figures against the game's own prestige rule, the ladder's marks in words,
// opening to sell lands on what you own, no page errors, and takes pictures at Guppy, Swordfish (in debt) and Whale.
// Usage: node tools/story-test.js [outdir]
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname;
const out = process.argv[2] || dir;
const HOOK = "window.__bj = { get S(){ return S; }, get history(){ return history; }, openStuff, hideSheets, render, prestige, rankNo, betToReach, buyToReach, LEVELS };\n";
fs.writeFileSync(dir + '/story-page.html', '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>[hidden]{display:none!important}body{margin:0}</style></head><body>' +
  fs.readFileSync(dir + '/game.html', 'utf8').replace("function checkLevel(){", "function checkLevel(){ S.level = levelOf(prestige()); return;").replace('/* ---------- boot ---------- */', HOOK + '/* ---------- boot ---------- */') + '</body></html>');
(async () => {
  const b = await chromium.launch(); const fails = []; const check = (n, ok, got) => { if (!ok) fails.push(n + ': ' + got); };
  for (const W of [390, 320]) {
    const ctx = await b.newContext({ viewport: { width: W, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto('file://' + dir + '/story-page.html'); await p.waitForTimeout(1200);
    const setup = (o) => p.evaluate(o => { const S = __bj.S; __bj.hideSheets();
      S.playPres = o.bet / 4; S.stash = o.stash || []; S.card = o.card || 0; S.shark = 0; S.bankroll = o.chips; S.gifted = o.peak || 0; S.people = o.people || {};
      __bj.history.length = 0; if (o.bet) for (let k = 0; k < o.hands; k++) __bj.history.push({ s: S.session, w: o.bet / o.hands, n: k === 3 ? o.best : 0, h: [] });
      __bj.render(); __bj.openStuff(); }, o);
    const shots = [
      ['guppy', { bet: 0, hands: 0, chips: 1000 }],
      ['swordfish', { bet: 30000, hands: 900, best: 450, chips: 2400, card: 4000, peak: 3, stash: [{ id:'a', oid:'suit', item:'a tailored suit', art:'👔', paid:600, t:Date.now(), game:1 }, { id:'b', oid:'watch', item:'a gold watch', art:'⌚', paid:2500, t:Date.now(), game:1 }] }],
      ['whale', { bet: 900000, hands: 6000, best: 12000, chips: 180000, peak: 5, people: { candy: true }, stash: [{ id:'c', oid:'painting', item:'a painting from the art gallery', art:'🖼️', paid:120000, t:Date.now(), game:1 }] }],
    ];
    for (const [name, o] of shots) {
      await setup(o); await p.waitForTimeout(300);
      const got = await p.evaluate(() => ({ r: __bj.rankNo(), p: __bj.prestige(), next: document.querySelector('#storyNext').innerText, lad: [...document.querySelectorAll('#storyLadder li')].map(l => l.innerText.replace(/\n/g, ' / ')),
        overflow: document.querySelector('#stuffSheet .panel').scrollWidth > document.querySelector('#stuffSheet .panel').clientWidth }));
      // the figures are exact: betting what it says lands on the next rank, a dollar less doesn't
      const exact = await p.evaluate(() => { const S = __bj.S, L = __bj.LEVELS, i = __bj.rankNo(); if (!L[i + 1]) return true;
        const bet = __bj.betToReach(L[i + 1].at), buy = __bj.buyToReach(L[i + 1].at), pp = S.playPres;
        S.playPres = pp + bet / 4; const a = __bj.rankNo() === i + 1; S.playPres = pp + (bet - 1) / 4; const b2 = __bj.rankNo() === i; S.playPres = pp;
        const okBuy = __bj.prestige(buy) >= L[i + 1].at && __bj.prestige(buy - 1) < L[i + 1].at; return a && b2 && okBuy; });
      check(name + ' exact', exact, got.next);
      check(name + ' here mark', got.lad.filter(t => /◆ You are here/.test(t)).length === 1, got.lad.join(' | '));
      check(name + ' no sideways scroll', !got.overflow, W);
      if (W === 390) { console.log(name, 'rank', got.r, '\n ', got.next, '\n  ' + got.lad.join('\n  '));
        const el = await p.$('#stuffSheet .panel'); const h = await p.evaluate(() => document.querySelector('#stuffSheet .panel').scrollHeight);
        await p.setViewportSize({ width: W, height: Math.min(h + 40, 4000) }); await p.waitForTimeout(200);
        await el.screenshot({ path: out + '/story-' + name + '.png' }); await p.setViewportSize({ width: W, height: 844 }); }
    }
    // opened to sell: starts at what you own
    await p.evaluate(() => { __bj.hideSheets(); __bj.openStuff(null, true); }); await p.waitForTimeout(200);
    const top = await p.evaluate(() => { const pn = document.querySelector('#stuffSheet .panel'), g = document.querySelector('#stuffGt').getBoundingClientRect(); return g.top - pn.getBoundingClientRect().top; });
    check('sell lands on stuff ' + W, top >= 0 && top < 60, top);
    check('button says Story', (await p.textContent('#openStuff')) === 'Story', await p.textContent('#openStuff'));
    check('no errors ' + W, !errs.length, errs.join('; '));
    await ctx.close();
  }
  await b.close(); fs.unlinkSync(dir + '/story-page.html');
  console.log(fails.length ? 'FAIL\n' + fails.join('\n') : 'PASS'); process.exit(fails.length ? 1 : 0);
})();
