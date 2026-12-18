// The dealer remarks only on Vegas experiences (Mike, 2026-12-13; before that on everything, 2026-11-29). Opens three real
// offers and taps the buy button on each: a thing to keep (designer sunglasses) and a deal (the weekly food court pass), where
// the dealer must say nothing, and a treat (a cigar), where the remark must come from the treats list. Usage: node tools/bought-test.js [picture.png]
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname;
const HOOK = "window.__bj = { get S(){ return S; }, hideSheets, render, fenceOffer, offer: id => OFFERS.find(o => o.id === id), lines: k => DEALER_LINES[k] };\n";
fs.writeFileSync(dir + '/bt-page.html', '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>[hidden]{display:none!important}body{margin:0}</style></head><body>' +
  fs.readFileSync(dir + '/game.html', 'utf8').replace('/* ---------- boot ---------- */', HOOK + '/* ---------- boot ---------- */') + '</body></html>');
(async () => {
  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 390, height: 797 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })).newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  await p.goto('file://' + dir + '/bt-page.html'); await p.waitForTimeout(1200);
  if (await p.isVisible('#bankStart')) await p.click('#bankStart');
  await p.evaluate(() => { __bj.hideSheets(); __bj.S.settings.rules.motion = false; __bj.render(); });
  const out = {};
  for (const [id, key] of [['shirt', ''], ['mealdeal', ''], ['cigar', 'buyTreat']]){
    await p.evaluate(id => { __bj.hideSheets(); document.getElementById('dealerSayT').textContent = ''; __bj.fenceOffer(__bj.offer(id)); }, id);
    await p.waitForTimeout(900);   // offers ignore taps for a moment after they appear
    await p.click('#fenceBtns button.primary');
    // a treat: the remark is up first and the rank reveal has not appeared yet (Mike, 2026-12-16: comment before the roll-up)
    let early = '';
    const bank0 = key ? await p.textContent('#bankAmt') : '';
    if (key){ await p.waitForTimeout(400); out.money = { held: (await p.textContent('#bankAmt')) === bank0 }; out.order = await p.evaluate(() => ({ remark: !document.getElementById('dealerSay').hidden && !!document.getElementById('dealerSayT').textContent, reveal: !document.getElementById('reveal').hidden }));
      early = await p.textContent('#dealerSayT');
      for (let i = 0; i < 20 && !(await p.evaluate(() => !document.getElementById('reveal').hidden)); i++) await p.waitForTimeout(250);
      out.order.revealLater = await p.evaluate(() => !document.getElementById('reveal').hidden);
      // and the remark has gone by then, so the two are never up together (Mike, 2026-12-18)
      await p.waitForTimeout(1800); out.money.paid = (await p.textContent('#bankAmt')) !== bank0;   // and counts down with the roll-up (Mike, 2026-12-18)
      out.order.remarkGone = await p.evaluate(() => { const d = document.getElementById('dealerSay'); return d.hidden || d.classList.contains('out'); }); }
    // wait for the remark (a treat's comes at once, before the rank reveal, 2026-12-16)
    for (let i = 0; i < (key ? 0 : 16) && !(await p.evaluate(() => !!document.getElementById('dealerSayT').textContent && !document.getElementById('dealerSay').hidden)); i++){
      await p.evaluate(() => { if ([...document.querySelectorAll('.sheet')].some(x => !x.hidden)) __bj.hideSheets(); }); await p.waitForTimeout(250); }
    const said = key ? early : await p.textContent('#dealerSayT');
    const shown = key ? out.order.remark : await p.evaluate(() => !document.getElementById('dealerSay').hidden && !!document.getElementById('dealerSayT').textContent);
    out[id] = key ? { said, right: await p.evaluate(([t, k]) => __bj.lines(k).flat().includes(t), [said, key]), shown } : { said, right: !shown, shown: !shown };
    if (id === 'shirt' && process.argv[2]) await p.screenshot({ path: process.argv[2] });
  }
  out.errors = errs; console.log(JSON.stringify(out));
  await b.close(); fs.unlinkSync(dir + '/bt-page.html');
  process.exit(['shirt', 'mealdeal', 'cigar'].every(k => out[k].right && out[k].shown) && out.order && out.order.remark && !out.order.reveal && out.order.revealLater && out.order.remarkGone && out.money && out.money.held && out.money.paid && !errs.length ? 0 : 1);
})();
