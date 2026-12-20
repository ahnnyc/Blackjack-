// Messages shown at once never overlap or cancel each other (Mike, 2026-12-11: "When displaying various messages at once
// make sure player can see them all and they don't overlap or cancel each other"). Since 2026-12-20 the result box steps aside
// while the dealer speaks after a hand (Mike: "do one after the other"). Checks, on a tall and a short phone:
// 1. the result box, the dealer's remark, the rank reveal and the HIT/STAND word all up together: no two overlapping, all
//    on the table; where there isn't room for all (the small phone) the result and then the remark wait, and come back
//    once the reveal has gone; 2. a second remark waits for the first to be read instead of replacing it;
// 3. the advice goes up at once, and the remark it pushed aside comes back after it; 4. tapping the bubble shows the next.
// Usage: node tools/stack-test.js [folder for pictures]
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname;
const HOOK = "window.__bj = { get S(){ return S; }, get R(){ return R; }, hideSheets, render, dealerSay, showReveal, placeMiddle, get busy(){ return busy; } };\n";
fs.writeFileSync(dir + '/stack-page.html', '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>[hidden]{display:none!important}body{margin:0}</style></head><body>' +
  fs.readFileSync(dir + '/game.html', 'utf8').replace('/* ---------- boot ---------- */', HOOK + '/* ---------- boot ---------- */') + '</body></html>');
const shots = process.argv[2];
(async () => {
  const b = await chromium.launch(); const out = {}; const errs = [];
  for (const [w, h, tag] of [[390, 797, 'tall'], [375, 667, 'short'], [320, 568, 'small']]){
    const p = await (await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: shots ? 2 : 1, isMobile: true, hasTouch: true })).newPage();
    p.on('pageerror', e => errs.push(e.message));
    await p.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
    await p.goto('file://' + dir + '/stack-page.html'); await p.waitForTimeout(1000);
    if (await p.isVisible('#bankStart')) await p.click('#bankStart');
    // play one hand to a result so the result box is up. The dealer's own talk is OFF for the hand: even on Rarely it
    // sometimes comments on the result ("Not to worry — losing is part of the fun."), and the remarks below then queue
    // behind it, so the tap in step 1 dismissed the game's remark and part 2 read the long one (CI, 2026-12-15). It goes
    // back on once the hand is over, before the test's own remarks.
    await p.evaluate(() => { const S = __bj.S; __bj.hideSheets(); Object.assign(S.settings.rules, { dealerTalk: false, talk: 1, warn: false, fence: false, stay: false, insurance: false, evenMoney: false });
      S.talk = Object.assign(S.talk || {}, { restarted: true }); S.shoe = [2, 9, 3, 6, 9].concat(Array(300).fill(9)); S.pos = 0; S.shoeDecks = S.settings.decks; S.bet = 25; __bj.render(); });
    await p.click('#actions button:has-text("Deal")'); await p.waitForFunction(() => !__bj.busy && __bj.R && __bj.R.phase === 'player', null, { timeout: 8000 });
    await p.click('#actions button:text-is("Stand")');
    await p.waitForFunction(() => !document.getElementById('banner').hidden && !__bj.busy, null, { timeout: 8000 });
    await p.waitForTimeout(1700);
    const quiet = await p.evaluate(() => { __bj.S.settings.rules.dealerTalk = true; return document.getElementById('dealerSay').hidden; });   // nothing of the game's own in the bubble
    // 1. all four together
    await p.evaluate(() => { __bj.dealerSay('A long remark from the dealer that runs onto a second line of the bubble.');
      __bj.showReveal(4, 'Minnow', 'Could have been 9 to 36 pts', 21); const f = document.getElementById('signal'); f.textContent = 'STAND'; f.hidden = false; f.classList.add('on'); __bj.placeMiddle(); });
    await p.waitForTimeout(700);
    const all = await p.evaluate(() => { const t = document.getElementById('table').getBoundingClientRect();
      const ids = ['reveal', 'dealerSay', 'banner', 'signal'], rs = ids.map(id => { const e = document.getElementById(id); const r = e.getBoundingClientRect();
        return { id, shown: !e.hidden && getComputedStyle(e).opacity !== '0' && getComputedStyle(e).visibility !== 'hidden', top: Math.round(r.top), bottom: Math.round(r.bottom) }; });
      const vis = rs.filter(r => r.shown), clash = []; for (let i = 0; i < vis.length; i++) for (let j = i + 1; j < vis.length; j++) if (vis[i].top < vis[j].bottom - 1 && vis[j].top < vis[i].bottom - 1) clash.push(vis[i].id + '/' + vis[j].id);
      return { rs, clash, inside: vis.every(r => r.top >= t.top - 1 && r.bottom <= t.bottom + 1) }; });
    if (shots) await p.screenshot({ path: shots + '/stack-all-' + tag + '.png' });
    // the reveal goes: whatever was waiting comes back
    await p.evaluate(() => { document.getElementById('signal').hidden = true; document.getElementById('reveal').click(); });
    await p.waitForTimeout(600);
    const back = await p.evaluate(() => ['dealerSay'].every(id => { const e = document.getElementById(id); return !e.hidden && getComputedStyle(e).visibility !== 'hidden'; }));
    if (shots) await p.screenshot({ path: shots + '/stack-back-' + tag + '.png' });
    await p.evaluate(() => document.getElementById('dealerSay').click());
    await p.waitForTimeout(800);
    const say = () => p.evaluate(() => { const box = document.getElementById('dealerSay'); return !box.hidden && !box.classList.contains('out') ? document.getElementById('dealerSayT').textContent : ''; });
    // 2. two remarks in a row: the first stays to be read, then the second
    await p.evaluate(() => { __bj.dealerSay('First remark.'); __bj.dealerSay('Second remark.'); });
    await p.waitForTimeout(900); const q1 = await say();   // 0.9 s, not 0.4: the result box fades first (2026-12-20)
    await p.waitForTimeout(2200); const q2 = await say();
    await p.click('#dealerSay'); await p.waitForTimeout(700);
    // 3. the advice can't wait; the remark it pushed aside comes back after it
    await p.evaluate(() => __bj.dealerSay('Chatter about the hand.'));
    await p.waitForTimeout(300);
    await p.evaluate(() => __bj.dealerSay('You have 16 against my 10. Best move: hit.', true));
    await p.waitForTimeout(100); const a1 = await say();
    await p.waitForTimeout(3600); const a2 = await say();
    // 4. a tap shows the next in line at once (the chatter is up, two wait behind it: a tap brings the first of them)
    await p.evaluate(() => { __bj.dealerSay('Third remark.'); __bj.dealerSay('Fourth remark.'); });
    await p.waitForTimeout(200); await p.click('#dealerSay'); await p.waitForTimeout(600); const t1 = await say();
    out[tag] = { quiet, clash: all.clash, inside: all.inside, shown: all.rs.filter(r => r.shown).map(r => r.id).join(' '), back, q: [q1, q2], advice: [a1, a2], tap: t1 };
    out[tag].ok = quiet && !all.clash.length && all.inside && back && (tag !== 'tall' || all.rs.every(r => r.shown || r.id === 'banner')) && !all.rs.find(r => r.id === 'banner').shown && all.rs.find(r => r.id === 'reveal').shown && q1 === 'First remark.' && q2 === 'Second remark.' &&
      a1.startsWith('You have 16') && a2 === 'Chatter about the hand.' && t1 === 'Third remark.';
    await p.context().close();
  }
  out.errors = errs; console.log(JSON.stringify(out));
  await b.close(); fs.unlinkSync(dir + '/stack-page.html');
  process.exit(['tall', 'short', 'small'].every(k => out[k].ok) && !errs.length ? 0 : 1);
})();
