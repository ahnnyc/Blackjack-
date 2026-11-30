// Your story (Mike, 2026-11-30): Where you are first (the ladder with each rank's average bet, and pictures of how
// a rank lives only for ranks reached), then What you own. Checks those, one "You are here", no sideways scroll,
// opening to sell lands on what you own, no page errors, and takes pictures at Guppy, Barracuda (in debt) and Whale.
// Usage: node tools/story-test.js [outdir]
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname;
const out = process.argv[2] || dir;
const HOOK = "window.__bj = { get S(){ return S; }, get history(){ return history; }, openStuff, hideSheets, render, prestige, rankNo, LEVELS };\n";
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
      S.playPres = o.bet / 4; S.stash = o.stash || []; S.card = o.card || 0; S.shark = o.shark || 0; S.line = o.line || null; S.bankroll = o.chips; S.gifted = o.peak || 0; S.people = o.people || {};
      __bj.history.length = 0; if (o.bet) for (let k = 0; k < o.hands; k++) __bj.history.push({ s: S.session, w: o.bet / o.hands, n: k === 3 ? o.best : 0, h: [] });
      __bj.render(); __bj.openStuff(); }, o);
    const shots = [
      ['guppy', { bet: 0, hands: 0, chips: 1000 }],
      ['swordfish', { bet: 30000, hands: 900, best: 450, chips: 2400, card: 4000, shark: 1500, line: { id:'card2', name:'more casino credit', limit:25000, rate:0.015 }, peak: 3, stash: [{ id:'a', oid:'suit', item:'a tailored suit', art:'👔', paid:600, t:Date.now(), game:1 }, { id:'b', oid:'watch', item:'a gold watch', art:'⌚', paid:2500, t:Date.now(), game:1 }] }],
      ['whale', { bet: 900000, hands: 6000, best: 12000, chips: 180000, peak: 5, line: { id:'marker2', name:'a bigger casino marker', limit:1000000, rate:0.009 }, people: { candy: true }, stash: [{ id:'c', oid:'painting', item:'a painting from the art gallery', art:'🖼️', paid:120000, t:Date.now(), game:1 }] }],
    ];
    for (const [name, o] of shots) {
      await setup(o); await p.waitForTimeout(300);
      const got = await p.evaluate(() => ({ r: __bj.rankNo(), pics: [...document.querySelectorAll('#storyLadder li')].map(l => l.querySelectorAll('.life > span, .life > button').length), first: document.querySelector('#stuffSheet .gtitle').textContent, credit: document.querySelector('#storyCredit').innerText.replace(/\n+/g, ' / '), last: [...document.querySelectorAll('#stuffSheet .gtitle')].pop().textContent, own: document.querySelector('#stuffNote').innerText,
        lad: [...document.querySelectorAll('#storyLadder li')].map(l => l.innerText.replace(/\n/g, ' / ')),
        overflow: document.querySelector('#stuffSheet .panel').scrollWidth > document.querySelector('#stuffSheet .panel').clientWidth, sw: [document.querySelector('#stuffSheet .panel').scrollWidth, document.querySelector('#stuffSheet .panel').clientWidth, ...[...document.querySelectorAll('#stuffSheet .panel *')].filter(e => e.getBoundingClientRect().right > document.querySelector('#stuffSheet .panel').getBoundingClientRect().right).slice(0,4).map(e => e.tagName + '.' + e.className + ':' + Math.round(e.getBoundingClientRect().right))] }));
      check(name + ' pictures only for ranks reached', got.pics.every((n, k) => n === (6 - k <= got.r ? 3 : 0)), JSON.stringify(got.pics));
      check(name + ' where you are comes first', got.first === 'Where you are', got.first);
      check(name + ' credit comes last', got.last === 'Your credit', got.last);
      if (name === 'guppy') check(name + ' no credit yet', /^Casino credit \/ None yet\. Buy a pair of designer sunglasses/.test(got.credit) && /The juice man \/ You owe[\s/]*\$0 \/ He’ll still lend[\s/]*\$1,000/.test(got.credit), got.credit);
      if (name === 'swordfish') check(name + ' credit figures', /More casino credit \/ You owe[\s/]*\$4,000 \/ You can still borrow[\s/]*\$21,000 \/ Interest[\s/]*1\.5% a day/.test(got.credit) && /The juice man \/ You owe[\s/]*\$1,500 \/ He’ll still lend[\s/]*\$8,500/.test(got.credit), got.credit);
      check(name + ' every rank shows its average bet', got.lad.length === 7 && got.lad.every(t => /average bet: \/ \$[\d,]+/.test(t)), got.lad.join(' | '));
      check(name + ' here mark', got.lad.filter(t => /◆ You are here/.test(t)).length === 1, got.lad.join(' | '));
      check(name + ' no sideways scroll', !got.overflow, W + ' ' + JSON.stringify(got.sw));
      if (W === 390) { console.log(name, 'rank', got.r, '\n ', got.credit, '\n ', got.own, '\n  ' + got.lad.join('\n  '));
        const el = await p.$('#stuffSheet .panel'); const h = await p.evaluate(() => document.querySelector('#stuffSheet .panel').scrollHeight);
        await p.setViewportSize({ width: W, height: Math.min(h + 40, 4000) }); await p.waitForTimeout(200);
        await el.screenshot({ path: out + '/story-' + name + '.png' }); await p.setViewportSize({ width: W, height: 844 }); }
    }
    // opened to sell: starts at what you own
    await p.evaluate(() => { __bj.hideSheets(); __bj.openStuff(null, true); }); await p.waitForTimeout(200);
    const seen = await p.evaluate(() => { const r = document.querySelector('#stuffSheet .panel').getBoundingClientRect(), g = document.querySelector('#stuffGt').getBoundingClientRect(), s = document.querySelector('#stuffSell').getBoundingClientRect(); return { g: g.top - r.top, s: r.bottom - s.bottom }; });
    check('sell opens with what you own in view ' + W, seen.g >= 0 && seen.s >= 0, JSON.stringify(seen));
    await p.evaluate(() => { __bj.hideSheets(); __bj.openStuff(); }); await p.waitForTimeout(150); await p.click('#storyBorrow'); await p.waitForTimeout(250);
    check('borrow opens Loans ' + W, await p.isVisible('#cashSheet'), await p.isVisible('#cashSheet'));
    if (W === 390) {
      // a picture on your rung opens the choices; picking a cheaper one comes back to Your story, living cheaper
      await p.evaluate(() => { const S = __bj.S; __bj.hideSheets(); S.playPres = 30000 / 4; S.stash = []; S.card = 0; S.shark = 0; S.people = {}; S.choice = {}; S.bankroll = 5000; __bj.render(); __bj.hideSheets(); __bj.openStuff(); }); await p.waitForTimeout(200);
      const taps = await p.$$eval('#storyLadder li.here .life button', bs => bs.map(b => b.textContent));
      check('rung pictures tappable', taps.length >= 1, JSON.stringify(taps));
      await p.click('#storyLadder li.here .life button >> nth=0'); await p.waitForTimeout(800);
      check('choice opens', await p.isVisible('#fenceSheet') && /Your room/.test(await p.textContent('#fenceH')), await p.textContent('#fenceH'));
      await p.click('#fenceText .opt button >> nth=0'); await p.waitForTimeout(500);
      check('choice returns to story', await p.isVisible('#stuffSheet'), await p.isVisible('#stuffSheet'));
      check('living cheaper now', await p.evaluate(() => __bj.S.choice && __bj.S.choice.room != null), await p.evaluate(() => JSON.stringify(__bj.S.choice)));
      // the day's cost opens the whole bill
      await p.click('#storyDay'); await p.waitForTimeout(400);
      check('day cost opens the bill', await p.isVisible('#cashSheet') && /each day/i.test(await p.innerText('#cashSheet')), await p.isVisible('#cashSheet'));
      // eye candy: tap, send home, back to Your story, then it offers Bring back
      await p.evaluate(() => { const S = __bj.S; __bj.hideSheets(); S.playPres = 30000; S.people = { candy: true }; S.settings.rules.host = true; S.gone = {}; __bj.render(); __bj.hideSheets(); __bj.openStuff(); }); await p.waitForTimeout(200);
      await p.click('#storyPeople button'); await p.waitForTimeout(900);
      await p.click('#fenceSheet button:has-text("Send home")'); await p.waitForTimeout(500);
      check('send home returns to story', await p.isVisible('#stuffSheet'), await p.isVisible('#stuffSheet'));
      check('offers bring back', /sent home/.test(await p.innerText('#storyPeople')), await p.innerText('#storyPeople'));
    }
    check('button says Story', (await p.textContent('#openStuff')) === 'Story', await p.textContent('#openStuff'));
    check('no errors ' + W, !errs.length, errs.join('; '));
    await ctx.close();
  }
  await b.close(); fs.unlinkSync(dir + '/story-page.html');
  console.log(fails.length ? 'FAIL\n' + fails.join('\n') : 'PASS'); process.exit(fails.length ? 1 : 0);
})();
