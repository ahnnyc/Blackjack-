// Every hand opens with the dealer's advice (Mike, 2026-12-27: "For every hand at the beginning, suggest to the player what
// they should do, just as you do later, and use the same effects"). Deals set hands and checks, before any tap: the bubble
// names the hand and the best move, and that button alone has the ring and star; the next tap plays, right or wrong, and the
// advice leaves the table; insurance is advised, then the hand itself; a blackjack gets none; the count changes the advice
// and says so; with the Settings switch off there is none. Usage: node tools/open-advice-test.js [picture.png]
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname;
const HOOK = "window.__bj = { get S(){ return S; }, get R(){ return R; }, hideSheets, render, get busy(){ return busy; } };\n";
fs.writeFileSync(dir + '/oa-page.html', '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>[hidden]{display:none!important}body{margin:0}</style></head><body>' +
  fs.readFileSync(dir + '/game.html', 'utf8').replace('/* ---------- boot ---------- */', HOOK + '/* ---------- boot ---------- */') + '</body></html>');
(async () => {
  const b = await chromium.launch(); const p = await (await b.newContext({ viewport: { width: 390, height: 797 }, deviceScaleFactor: process.argv[2] ? 2 : 1, isMobile: true, hasTouch: true })).newPage();
  const errs = [], fails = []; p.on('pageerror', e => errs.push(e.message));
  const check = (n, ok, got) => { console.log((ok ? 'ok   ' : 'FAIL ') + n, ok ? '' : JSON.stringify(got)); if (!ok) fails.push(n); };
  await p.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  await p.goto('file://' + dir + '/oa-page.html'); await p.waitForTimeout(1000);
  if (await p.isVisible('#bankStart')) await p.click('#bankStart');
  const look = () => p.evaluate(() => { const s = document.getElementById('dealerSay');
    return { text: s.hidden || s.classList.contains('out') ? '' : document.getElementById('dealerSayT').textContent,
      ring: [...document.querySelectorAll('#actions .btn.suggest')].map(x => x.textContent).join(), aria: (document.querySelector('#actions .btn.suggest') || {}).ariaLabel || '',
      phase: __bj.R.phase, cards: __bj.R.hands[0].cards.length }; });
  const ready = () => p.waitForFunction(() => !__bj.busy && __bj.R && ['player', 'insurance', 'done'].includes(__bj.R.phase), null, { timeout: 15000 });
  // the deal goes you, dealer, you, dealer; c % 13 is the rank (0 ace, 7 eight, 9 ten)
  const deal = async (order, rules = {}, seen = 0) => {
    await p.evaluate(([order, rules, seen]) => { const S = __bj.S; __bj.hideSheets();
      Object.assign(S.settings.rules, { dealerTalk: true, talk: 4, count: false, fence: false, stay: false, insurance: true, evenMoney: true, lateSurrender: false, earlySurrender: false }, rules);
      S.shoe = Array(seen).fill(1).concat(order, Array(300).fill(1)); S.pos = seen; S.shoeDecks = S.settings.decks; S.bankroll = 3000; S.bet = 25; S.round = null; __bj.render(); }, [order, rules, seen]);
    await p.click('#actions button:has-text("Deal")'); await p.waitForTimeout(100); await ready(); await p.waitForTimeout(450); };
  const tap = async t => { await p.click(`#actions button:text-matches("^${t}")`); };
  const finish = async () => { for (let i = 0; i < 8; i++){ await ready(); if ((await look()).phase === 'done') break; await tap((await look()).phase === 'insurance' ? 'No' : 'Stand'); await p.waitForTimeout(500); } await p.waitForTimeout(300); };

  for (const [name, order, text, ring, then] of [
    ['hard 16', [9, 9, 5, 6], 'You have 16 against my 10. Best move: hit.', 'Hit', 'Stand'],
    ['pair of 8s', [7, 9, 7, 6], 'You have a pair of 8s against my 10. Best move: split.', 'Split', 'Split'],
    ['pair of aces', [0, 5, 0, 6], 'You have a pair of aces against my 6. Best move: split.', 'Split', 'Hit'],
    ['eleven', [5, 5, 4, 6], 'You have 11 against my 6. Best move: double.', 'Double', 'Double'],
    ['hard 20', [9, 5, 9, 6], 'You have a pair of 10s against my 6. Best move: stand.', 'Stand', 'Stand']]){
    await deal(order); const a = await look();
    if (name === 'pair of 8s' && process.argv[2]) await p.screenshot({ path: process.argv[2] });
    check(name + ': advised before any tap', a.text === text && a.ring === ring && /dealer’s suggestion/.test(a.aria) && a.phase === 'player' && a.cards === 2, a);
    await tap(then); await p.waitForTimeout(150); const c = await look();
    check(name + ': the first tap plays (' + then + '), advice gone', (c.phase !== 'player' || await p.evaluate(() => __bj.busy || __bj.R.hands.length > 1 || __bj.R.hands[0].cards.length > 2)) && c.text !== text && !c.ring, c);
    await finish(); }

  await deal([9, 0, 5, 6]); let a = await look();
  check('insurance: advised', a.phase === 'insurance' && a.text === 'You have 16 against my ace. Best move: no insurance.' && a.ring === 'No insurance', a);
  await tap('No insurance'); await p.waitForTimeout(200); await ready(); await p.waitForTimeout(450); a = await look();
  check('insurance: then the hand', a.phase === 'player' && a.text === 'You have 16 against my ace. Best move: hit.' && a.ring === 'Hit', a);
  await finish();
  await deal([0, 0, 9, 6]); a = await look();
  check('even money: advised', a.text === 'You have blackjack against my ace. Best move: turn down even money.' && a.ring === 'No thanks', a); await finish();
  await deal([0, 5, 9, 6]); a = await look();
  check('blackjack: none', a.phase === 'done' && !/Best move/.test(a.text) && !a.ring, a); await finish();
  await deal([9, 9, 5, 6], { count: true }, 60); a = await look();   // 60 low cards gone: a high count, so 16 against a 10 stands
  check('the count: says so', a.text === 'You have 16 against my 10. Best move with this count: stand.' && a.ring === 'Stand', a); await finish();
  await deal([9, 0, 5, 6], { count: true }, 60); a = await look();
  check('the count: take insurance', /Best move with this count: take insurance\.$/.test(a.text) && /^Insure/.test(a.ring), a);
  await finish();
  await deal([9, 9, 5, 6], Object.fromEntries(['Hit', 'Stand', 'Double', 'Split', 'Surrender', 'Take', 'Em', 'No'].map(k => ['warn' + k, false]))); a = await look();
  check('switched off: none', !/Best move/.test(a.text) && !a.ring, a); await finish();
  check('no errors', !errs.length, errs);
  await b.close(); fs.unlinkSync(dir + '/oa-page.html'); process.exit(fails.length ? 1 : 0);
})();
