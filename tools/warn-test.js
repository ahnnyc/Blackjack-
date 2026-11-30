// The "Are you sure?" warning covers the cards, so it names your hand and the dealer's card (Mike, 2026-11-30).
// Deals three set hands, makes a move basic strategy disagrees with, and reads the warning. Usage: node tools/warn-test.js [picture.png]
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
  // the deal goes you, dealer, you, dealer; c % 13 is the rank (0 ace, 7 eight, 9 ten)
  const cases = [['hard 16', [9, 9, 5, 6], 'You have 16 against the dealer’s 10.'],
                 ['pair of 8s', [7, 9, 7, 6], 'You have a pair of 8s against the dealer’s 10.'],
                 ['soft 18', [0, 8, 6, 7], 'You have soft 18 against the dealer’s 9.']];
  const out = {};
  for (const [name, order, want] of cases){
    await p.evaluate(order => { const S = __bj.S; __bj.hideSheets(); Object.assign(S.settings.rules, { warn: true, dealerTalk: false, fence: false, stay: false, insurance: false, evenMoney: false, surrender: false });
      S.shoe = order.concat(Array(300).fill(1)); S.pos = 0; S.shoeDecks = S.settings.decks; S.bet = 10; S.round = null; __bj.render(); }, order);
    await p.click('#actions button:has-text("Deal")');
    await p.waitForFunction(() => !__bj.busy && __bj.R && __bj.R.phase === 'player', null, { timeout: 8000 });
    await p.click('#actions button:text-is("Stand")'); await p.waitForTimeout(300);
    const text = await p.textContent('#warnText');
    if (name === 'pair of 8s' && process.argv[2]) await p.screenshot({ path: process.argv[2] });
    out[name] = { text, ok: text.startsWith(want) };
    await p.click('#warnGo'); await p.waitForFunction(() => !__bj.busy && __bj.R && __bj.R.phase === 'done', null, { timeout: 15000 }).catch(() => {});
    await p.waitForTimeout(400);
  }
  out.errors = errs; console.log(JSON.stringify(out, null, 1));
  await b.close(); fs.unlinkSync(dir + '/wn-page.html');
  process.exit(Object.entries(out).every(([k, v]) => k === 'errors' ? !v.length : v.ok) ? 0 : 1);
})();
