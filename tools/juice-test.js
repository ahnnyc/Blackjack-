// Paying the juice man back before his cut is due still costs his cut for the hands you've had the money (at least one).
// Usage: node tools/juice-test.js [shotsdir]
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname, shots = process.argv[2];
const HOOK = "window.__bj = { get S(){ return S; }, get history(){ return history; }, hideSheets, render, applyMotion, borrow, payBack, openCashier, handsThisGame, sharkSeize, showDead, brokeAfterHand, noteMove, setR(x){ R = x; } };\n";
fs.writeFileSync(dir + '/juice-page.html', '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>[hidden]{display:none!important}body{margin:0}</style></head><body>' +
  fs.readFileSync(dir + '/game.html', 'utf8').replace('/* ---------- boot ---------- */', HOOK + '/* ---------- boot ---------- */') + '</body></html>');
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.stack || e.message));
  await p.goto('file://' + dir + '/juice-page.html'); await p.waitForTimeout(1500);
  const out = {}, fails = []; const check = (n, ok, got) => { out[n] = got; if (!ok) fails.push(n); };
  const rows = () => p.$$eval('#tablesList .trow', rs => rs.map(r => r.innerText.replace(/\n+/g, ' / ')));
  const sheet = async () => (await p.isVisible('#fenceSheet')) ? (await p.innerText('#fenceH')) + ' | ' + (await p.innerText('#fenceText')).replace(/\n+/g, ' / ') : null;
  // play one hand with a given bet (stand on everything), answering any pop-ups
  const isChip = l => /^(5|25|100|250|500|1K|5K|25K|100K)$/.test(l);
  const playHand = async (bet) => {
    await p.evaluate(b => { __bj.hideSheets(); const S = __bj.S; S.bet = b; __bj.render(); }, bet);
    await p.click('#actions .betrow button:first-child');
    for (let i = 0; i < 300; i++) {
      const labels = await p.$$eval('#actions button:not([disabled]):not(.nobet)', bs => bs.map(x => x.textContent));
      if (labels.some(isChip) || labels.includes('Borrow')) break;
      if (!labels.length) { await p.waitForTimeout(40); continue; }
      const pick = ['No insurance', 'No thanks'].find(l => labels.includes(l)) || (labels.includes('Stand') ? 'Stand' : labels[0]);
      await p.click(`#actions button:not([disabled]):text-is("${pick}")`);
      if (await p.isVisible('#warnOk')) await p.click('#warnOk');
    }
    await p.waitForTimeout(500);
  };
  if (await p.isVisible('#bankStart')) await p.click('#bankStart'); await p.waitForTimeout(400);
  await p.evaluate(() => { const S = __bj.S; S.settings.rules.motion = false; __bj.applyMotion(); S.fenceLast = 1e9; S.settings.rules.fence = false; S.settings.rules.stay = false; __bj.hideSheets(); });
  const START = await p.evaluate(() => __bj.S.bankroll);   // what a new game gives (it was written in as $1,000, and went wrong when that became $3,000)
  // borrow $1,000 from the juice man (no credit yet, so he lends)
  await p.evaluate(() => { __bj.openCashier(); document.getElementById('sharkInput').value = 1000; __bj.borrow('shark'); });
  const b0 = await p.evaluate(() => ({ bank: __bj.S.bankroll, owe: __bj.S.shark, next: __bj.S.sharkNext, n: __bj.handsThisGame() }));
  check('borrowed', b0.bank === START + 1000 && b0.owe === 1000 && b0.next === b0.n + 5, b0);
  // two hands later, pay it all back: his cut for 2 of 5 hands is 20% x 2/5 = 8% of $1,000 = $80
  await playHand(25); await playHand(25);
  await p.evaluate(() => { __bj.hideSheets(); __bj.openCashier(); __bj.S.bankroll = 2000; document.getElementById('sharkPayIn').value = 1000; document.getElementById('sharkPayIn').dispatchEvent(new Event('input', { bubbles: true })); });
  await p.waitForTimeout(200);
  const ui = await p.evaluate(() => ({ btn: document.getElementById('sharkPay').textContent, note: document.getElementById('sharkWarn').textContent }));
  check('payButtonShowsCut', ui.btn === 'Pay back $1,000 + $80 interest' && ui.note === '20% interest every 5 hands. Limit: $1,000.⚠️ Miss his interest and he hurts you.', ui);
  if (shots) { await p.evaluate(() => document.getElementById('sharkWarn').scrollIntoView({ block:'start' })); await p.waitForTimeout(200); await p.screenshot({ path: shots + '/juice-pay.png' }); }
  await p.evaluate(() => __bj.payBack('shark'));
  const a = await p.evaluate(() => ({ bank: __bj.S.bankroll, owe: __bj.S.shark }));
  check('earlyPayCosts', a.bank === 920 && a.owe === 0, a);
  // borrow and pay straight back: still one hand's cut (4%)
  await p.evaluate(() => { __bj.openCashier(); document.getElementById('sharkInput').value = 500; __bj.borrow('shark'); __bj.openCashier(); document.getElementById('sharkPayIn').value = 500; __bj.payBack('shark'); });
  const c = await p.evaluate(() => ({ bank: __bj.S.bankroll, owe: __bj.S.shark }));
  check('instantPayCostsOneHand', c.bank === 900 && c.owe === 0, c);
  // he lends at any time, even with room left on casino credit
  await p.evaluate(() => { __bj.S.line = { id:'card', name:'casino credit', limit:10000, rate:0.05 }; __bj.S.card = 0; __bj.openCashier(); document.getElementById('sharkInput').value = 300; document.getElementById('sharkInput').dispatchEvent(new Event('input', { bubbles: true })); });
  await p.waitForTimeout(200);
  const any = await p.evaluate(() => ({ shown: !document.getElementById('sharkCtl').hidden, enabled: !document.getElementById('sharkBorrow').disabled, note: document.getElementById('sharkNote').textContent }));
  await p.evaluate(() => __bj.borrow('shark'));
  any.owe = await p.evaluate(() => __bj.S.shark);
  check('lendsAnyTime', any.shown && any.enabled && any.owe === 300 && !/only lends/.test(any.note), any);
  // out of chips while owing him: he comes for his cut at once and offers a rescue loan
  await p.evaluate(() => { const S = __bj.S; __bj.hideSheets(); S.dead = null; S.stash = []; S.sharkRescues = 0; S.sharkOffer = null; S.shark = 800; S.bankroll = 2; S.bet = 0; __bj.brokeAfterHand(); });
  await p.waitForTimeout(900);
  const comes = await p.evaluate(() => ({ head: document.getElementById('fenceH').textContent, text: document.getElementById('fenceText').innerText, btns: [...document.querySelectorAll('#fenceBtns button')].map(b => b.textContent) }));
  if (shots) await p.locator('#fenceSheet .panel').screenshot({ path: shots + '/juice-comes.png' });
  check('brokeBringsHim', comes.head === 'A bridge loan' && /You’re out of chips\. He wants his \$160 interest now\./.test(comes.text) && comes.btns.includes('His interest plus $1,000 to play with'), comes);
  await p.click('#fenceBtns button:has-text("to play with")'); await p.waitForTimeout(900);
  const after = await p.evaluate(() => ({ bank: __bj.S.bankroll, owe: __bj.S.shark, n: __bj.S.sharkRescues, sheet: document.getElementById('fenceSheet').hidden ? null : document.getElementById('fenceH').textContent }));
  check('rescueGivesChips', after.bank === 1002 && after.owe === 1960 && after.n === 1 && after.sheet === null, after);
  // cut off and out of chips with nothing to take: the game ends, by what he's owed
  await p.evaluate(() => { const S = __bj.S; __bj.hideSheets(); S.sharkRescues = 3; S.shark = 5000; S.bankroll = 2; S.bet = 0; __bj.brokeAfterHand(); });
  await p.waitForTimeout(2500);
  const end = await p.evaluate(() => ({ dead: !!__bj.S.dead, word: document.getElementById('deadArt').textContent }));
  check('cutOffBrokeEnds', end.dead && end.word === 'Your hands were broken', end);
  await p.evaluate(() => { __bj.S.dead = null; document.getElementById('deadSheet').hidden = true; });
  // going broke owing him: what he does depends on how much you owe
  const fates = [];
  for (const owed of [500, 5000, 50000, 500000]) {
    const f = await p.evaluate(o => { const S = __bj.S; S.dead = null; S.stash = []; S.shark = o; S.bankroll = 0; __bj.sharkSeize(200, __bj.handsThisGame()); __bj.showDead(); return { fate: S.dead && S.dead.fate, word: document.getElementById('deadArt').textContent, text: document.getElementById('deadText').textContent }; }, owed);
    if (shots) await p.locator('#deadSheet .panel').screenshot({ path: shots + '/fate-' + owed + '.png' });
    fates.push(f);
  }
  check('fates', fates.map(f => f.fate).join() === '0,1,2,3' && /beat you up/.test(fates[0].text) && /breaks both your hands/.test(fates[1].text) && /breaks both your knees/.test(fates[2].text) && /shallow grave/.test(fates[3].text) && fates.map(f => f.word).join('|') === 'You were roughed up|Your hands were broken|Your kneecaps were shattered|You were buried in the desert', fates);
  // the game-over page: the game's numbers, no tips on how to play (Mike, 2026-12-04)
  const rev = await p.evaluate(() => {
    const S = __bj.S; S.play = { right:1, all:4, miss:{ 'stand|hit|hard 16|6': 2 }, bets:10, big:4 };
    S.dead = null; S.stash = []; S.shark = 500; S.bankroll = 0; __bj.sharkSeize(200, __bj.handsThisGame()); __bj.showDead();
    return { text: document.getElementById('deadText').textContent, rows: [...document.querySelectorAll('#deadStats .er .what')].map(x => x.textContent) };
  });
  if (shots) await p.locator('#deadSheet .panel').screenshot({ path: shots + '/review.png' });
  check('gameOverStats', rev.rows.join('|') === 'Hands played|Time played|Total bet|Biggest bet|Biggest win|Net result|Blackjacks|Highest prestige' && !/right move|mistake|quarter|How you played|best play/.test(rev.text), rev);
  console.log(JSON.stringify({ fails, errors: errs, ...out }, null, 1)); await b.close(); process.exit(fails.length || errs.length ? 1 : 0);   // it used to pass whatever it found (2026-12-26)
})();