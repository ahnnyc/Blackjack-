// The dealer's remarks sit in the middle of the table, on the felt between the dealer's cards and yours (Mike,
// 2026-11-30: "Move the dealer comments to the middle of the screen between animations ... Otherwise player doesn't
// notice comments"). Checks, on a tall and a short phone: the bubble is centred on that band; a remark made while a
// card is flying waits for it to land; after a hand the result shows first, then it fades and the remark takes the middle
// (Mike, 2026-12-20: "do one after the other"), and the result comes back when the remark goes (2026-12-11: the result stays). Usage: node tools/middle-test.js [folder for pictures]
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname;
const HOOK = "window.__bj = { get S(){ return S; }, get R(){ return R; }, hideSheets, render, dealerSay, get busy(){ return busy; } };\n";
fs.writeFileSync(dir + '/mid-page.html', '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>[hidden]{display:none!important}body{margin:0}</style></head><body>' +
  fs.readFileSync(dir + '/game.html', 'utf8').replace('/* ---------- boot ---------- */', HOOK + '/* ---------- boot ---------- */') + '</body></html>');
const shots = process.argv[2];
(async () => {
  const b = await chromium.launch(); const out = {}; const errs = [];
  for (const [w, h, tag] of [[390, 797, 'tall'], [375, 667, 'short']]){
    const p = await (await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: shots ? 2 : 1, isMobile: true, hasTouch: true })).newPage();
    p.on('pageerror', e => errs.push(e.message));
    await p.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
    await p.goto('file://' + dir + '/mid-page.html'); await p.waitForTimeout(1000);
    if (await p.isVisible('#bankStart')) await p.click('#bankStart');
    // you 3+4 then a 10 (17) against the dealer's 10 and 7: a push; talk switched to Rarely so the game itself stays quiet
    await p.evaluate(() => { const S = __bj.S; __bj.hideSheets(); Object.assign(S.settings.rules, { dealerTalk: true, talk: 1, warn: false, fence: false, stay: false, insurance: false, evenMoney: false });
      S.talk = Object.assign(S.talk || {}, { restarted: true }); S.shoe = [2, 9, 3, 6, 9].concat(Array(300).fill(9)); S.pos = 0; S.shoeDecks = S.settings.decks; S.bet = 25; __bj.render(); });
    await p.click('#actions .betrow button:first-child'); await p.waitForFunction(() => !__bj.busy && __bj.R && __bj.R.phase === 'player', null, { timeout: 8000 });
    const state = () => p.evaluate(() => { const box = document.getElementById('dealerSay'), ban = document.getElementById('banner');
      const r = box.getBoundingClientRect(), d = document.getElementById('dealerCards').getBoundingClientRect(), y = document.getElementById('hands').getBoundingClientRect();
      return { shown: !box.hidden && !box.classList.contains('out'), text: document.getElementById('dealerSayT').textContent, mid: Math.round((r.top + r.bottom) / 2),
        band: [Math.round(d.bottom), Math.round(y.top)], banner: ban.hidden ? 'none' : getComputedStyle(ban).opacity,
        apart: ban.hidden || box.hidden || (() => { const a = ban.getBoundingClientRect(); return a.bottom <= r.top || a.top >= r.bottom; })() }; });
    // 1. a remark made as a card leaves the shoe waits for it to land
    await p.click('#actions button:text-is("Hit")');
    await p.evaluate(() => __bj.dealerSay('Another card? Coming right up.'));
    await p.waitForTimeout(250); const inFlight = await state();
    await p.waitForTimeout(900); const landed = await state();
    if (shots) await p.screenshot({ path: shots + '/middle-during-' + tag + '.png' });
    const centred = landed.mid > landed.band[0] && landed.mid < landed.band[1];
    await p.click('#dealerSay'); await p.waitForTimeout(500);
    // 2. after the hand: the result first, then the remark in its place, then the result again
    await p.click('#actions button:text-is("Stand")');
    await p.waitForFunction(() => !document.getElementById('banner').hidden, null, { timeout: 8000 });
    await p.evaluate(() => __bj.dealerSay('Even money. Nobody hurt.'));
    await p.waitForTimeout(700); const resultFirst = await state();
    if (shots) await p.screenshot({ path: shots + '/middle-result-' + tag + '.png' });
    // since 2026-12-20 the remark waits for the chips to finish paying (Mike: "pace them out"), so it is waited for, not timed
    await p.waitForFunction(() => { const b = document.getElementById('dealerSay'); return !b.hidden && !b.classList.contains('out'); }, null, { timeout: 6000 }).catch(() => {});
    await p.waitForTimeout(300); const remarkThen = await state();
    if (shots) await p.screenshot({ path: shots + '/middle-after-' + tag + '.png' });
    await p.waitForTimeout(4500);
    // the game may add its own remark on the tie after this one, and the result waits for that to go too (GitHub, 2026-12-22)
    await p.waitForFunction(() => { const b = document.getElementById('dealerSay'); return b.hidden || b.classList.contains('out') || document.getElementById('dealerSayT').textContent === 'Even money. Nobody hurt.'; }, null, { timeout: 9000 }).catch(() => {});
    await p.waitForTimeout(600); const resultBack = await state();
    out[tag] = { inFlight: inFlight.shown, landed: landed.shown, centred, band: landed.band, mid: landed.mid,
      resultFirst: [resultFirst.shown, resultFirst.banner], remarkThen: [remarkThen.shown, remarkThen.banner, remarkThen.apart], resultBack: [resultBack.shown, resultBack.banner, resultBack.text] };
    // "the remark fades" means this test's remark: at talk Rarely the game may still add its own remark on the tie ("Tie — the
    // deck shrugs."), which then shows after it, rightly; that made this check fail now and then (GitHub, 2026-12-12)
    out[tag].ok = !inFlight.shown && landed.shown && centred && !resultFirst.shown && resultFirst.banner === '1' &&
      remarkThen.shown && remarkThen.banner === 'none' && !(resultBack.shown && resultBack.text === 'Even money. Nobody hurt.') && resultBack.banner === '1';
    await p.context().close();
  }
  out.errors = errs; console.log(JSON.stringify(out));
  await b.close(); fs.unlinkSync(dir + '/mid-page.html');
  process.exit(out.tall.ok && out.short.ok && !errs.length ? 0 : 1);
})();
