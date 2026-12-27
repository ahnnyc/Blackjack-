// The advice comes from the dealer, not a pop-up (Mike, 2026-12-11: "Change the suggestions to text from dealer and
// highlight suggested button. Then let player choose. No Overlay."). Deals three set hands and stands where basic strategy
// disagrees, then checks: no pop-up opened; the dealer's bubble names the hand and the best move; exactly one button carries
// the suggestion ring and it is the best move; nothing was played; the next tap plays (Stand again in two cases, the suggested
// move in the third) with no second word of advice. Usage: node tools/warn-test.js [picture.png]
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname;
const HOOK = "window.__bj = { get S(){ return S; }, get R(){ return R; }, hideSheets, render, get busy(){ return busy; } };\n";
fs.writeFileSync(dir + '/wn-page.html', '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>[hidden]{display:none!important}body{margin:0}</style></head><body>' +
  fs.readFileSync(dir + '/game.html', 'utf8').replace('/* ---------- boot ---------- */', HOOK + '/* ---------- boot ---------- */') + '</body></html>');
(async () => {
  const b = await chromium.launch(); const p = await (await b.newContext({ viewport: { width: 390, height: 797 }, deviceScaleFactor: process.argv[2] ? 2 : 1, isMobile: true, hasTouch: true })).newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  await p.goto('file://' + dir + '/wn-page.html'); await p.waitForTimeout(1000);
  if (await p.isVisible('#bankStart')) await p.click('#bankStart');
  // the deal goes you, dealer, you, dealer; c % 13 is the rank (0 ace, 7 eight, 9 ten); last item: what to tap second
  // since 2026-12-27 the first choice is advised before any tap (tools/open-advice-test.js), so these hands hit once and then go wrong
  const cases = [['hard 16', [1, 9, 3, 6, 9], 'You have 16 against my 10. Best move: hit.', 'Hit', 'Stand', 'Stand'],
                 ['hard 13', [1, 5, 3, 9, 6], 'You have 13 against my 6. Best move: stand.', 'Stand', 'Stand', 'Hit'],
                 ['soft 18', [0, 8, 2, 7, 3], 'You have soft 18 against my 9. Best move: hit.', 'Hit', 'Stand', 'Stand']];
  const out = {};
  for (const [name, order, want, wantBtn, second, wrong] of cases){
    await p.evaluate(order => { const S = __bj.S; __bj.hideSheets(); Object.assign(S.settings.rules, { warn: true, count: false, dealerTalk: false, fence: false, stay: false, insurance: false, evenMoney: false, lateSurrender: false, earlySurrender: false });
      S.shoe = order.concat(Array(300).fill(1)); S.pos = 0; S.shoeDecks = S.settings.decks; S.bet = 25; S.round = null; __bj.render(); }, order);
    await p.click('#actions button:has-text("Deal")');
    await p.waitForFunction(() => !__bj.busy && __bj.R && __bj.R.phase === 'player', null, { timeout: 8000 });
    await p.click('#actions button:text-is("Hit")'); await p.waitForFunction(() => !__bj.busy && __bj.R.hands[0].cards.length === 3); await p.waitForTimeout(600);
    await p.click(`#actions button:text-is("${wrong}")`); await p.waitForTimeout(500);
    const seen = await p.evaluate(() => ({
      text: document.getElementById('dealerSay').hidden ? '' : document.getElementById('dealerSayT').textContent,
      ringed: [...document.querySelectorAll('#actions .btn.suggest')].map(x => x.textContent),
      aria: (document.querySelector('#actions .btn.suggest') || {}).ariaLabel || '',
      sheets: [...document.querySelectorAll('.sheet')].filter(s => !s.hidden).map(s => s.id),
      phase: __bj.R.phase, cards: __bj.R.hands[0].cards.length, done: !!__bj.R.hands[0].done }));
    if (name === 'hard 16' && process.argv[2]) await p.screenshot({ path: process.argv[2] });
    await p.click(`#actions button:text-is("${second}")`); await p.waitForTimeout(300);
    const after = await p.evaluate(() => ({ text: document.getElementById('dealerSayT').textContent, ringed: document.querySelectorAll('#actions .btn.suggest').length,
      played: __bj.R.phase !== 'player' || __bj.R.hands.length > 1 || __bj.R.hands[0].cards.length > 3 }));
    await p.waitForFunction(() => !__bj.busy && __bj.R && __bj.R.phase === 'done', null, { timeout: 15000 }).catch(() => {});
    if (!(await p.evaluate(() => __bj.R.phase === 'done'))){   // a split hand: stand on what's left
      for (let i = 0; i < 4 && !(await p.evaluate(() => __bj.R.phase === 'done')); i++){ await p.click('#actions button:text-is("Stand")').catch(() => {}); await p.waitForTimeout(900); } }
    out[name] = { seen, after,
      ok: seen.text === want && seen.ringed.join() === wantBtn && /dealer’s suggestion/.test(seen.aria) && !seen.sheets.length
        && seen.phase === 'player' && seen.cards === 3 && !seen.done && after.played && after.text === want && after.ringed === 0 };
    await p.waitForTimeout(400);
  }
  out.errors = errs; console.log(JSON.stringify(out, null, 1));
  await b.close(); fs.unlinkSync(dir + '/wn-page.html');
  process.exit(Object.entries(out).every(([k, v]) => k === 'errors' ? !v.length : v.ok) ? 0 : 1);
})();
