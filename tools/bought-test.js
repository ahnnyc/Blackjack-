// The dealer says nothing about any purchase (Mike, 2026-12-20: "Get rid of the dealer comments that display after a purchase
// it's unnecessary slow the game"; before, he remarked on Vegas experiences). Opens four real offers and taps the buy button on
// each: a thing to keep (a shirt), a deal (the food court pass), a treat (a cigar) and a tip. For each the dealer must stay
// silent; for the treat the rank roll-up must still show and the money must still move, and betting must not be held up after
// the roll-up. Usage: node tools/bought-test.js
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname;
const HOOK = "window.__bj = { get S(){ return S; }, hideSheets, render, fenceOffer, offer: id => OFFERS.find(o => o.id === id), held: () => buyTalkUntil, tipId: () => (OFFERS.find(o => isTip(o)) || {}).id };\n";
fs.writeFileSync(dir + '/bt-page.html', '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>[hidden]{display:none!important}body{margin:0}</style></head><body>' +
  fs.readFileSync(dir + '/game.html', 'utf8').replace('/* ---------- boot ---------- */', HOOK + '/* ---------- boot ---------- */') + '</body></html>');
(async () => {
  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 390, height: 797 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true })).newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  await p.goto('file://' + dir + '/bt-page.html'); await p.waitForTimeout(1200);
  if (await p.isVisible('#bankStart')) await p.click('#bankStart');
  await p.evaluate(() => { __bj.hideSheets(); __bj.S.settings.rules.motion = false; __bj.S.bankroll = 50000; __bj.render(); });
  const ids = await p.evaluate(() => ['shirt', 'mealdeal', 'cigar', __bj.tipId()].filter(Boolean));
  const out = {}; let ok = ids.length === 4;
  for (const id of ids){
    await p.evaluate(() => { __bj.hideSheets(); document.getElementById('dealerSayT').textContent = ''; });
    await p.evaluate(id => __bj.fenceOffer(__bj.offer(id)), id);
    await p.waitForTimeout(900);   // offers ignore taps for a moment after they appear
    const bank0 = await p.textContent('#bankAmt');
    await p.click('#fenceBtns button.primary');
    let reveal = false, spoke = '';
    for (let i = 0; i < 40; i++){
      const st = await p.evaluate(() => ({ rv: !document.getElementById('reveal').hidden, t: !document.getElementById('dealerSay').hidden ? document.getElementById('dealerSayT').textContent : '' }));
      if (st.rv) reveal = true; if (st.t) spoke = st.t; await p.waitForTimeout(250);
    }
    const r = { silent: !spoke, said: spoke, moneyMoved: (await p.textContent('#bankAmt')) !== bank0, held: await p.evaluate(() => __bj.held()) };
    if (id === 'cigar') r.rollUp = reveal;
    out[id] = r;
    ok = ok && r.silent && r.moneyMoved && !r.held && (id !== 'cigar' || reveal);
  }
  console.log(JSON.stringify(out, null, 1), errs.length ? errs : 'no page errors');
  await b.close(); fs.unlinkSync(dir + '/bt-page.html');
  process.exit(ok && !errs.length ? 0 : 1);
})();
