// The juice man's sequence (Mike, 2026-11-30): miss his cut once and he gives you a bridge loan; again and a steeper loan,
// taking everything you own (counted at a quarter of what you paid off what you owe); again, or turn a loan down, and he
// hurts you, matched to what you owe, and the game is over. While you owe him you can't leave town or start over; with
// no chips, nothing to sell and no credit he comes for his cut at once. Usage: node tools/juice-seq-test.js
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname;
const HOOK = "window.__bj = { get S(){ return S; }, get history(){ return history; }, hideSheets, render, applyMotion, sharkRescue, debtsAfterHand, brokeAfterHand, openBank, sharkCut, handsThisGame, pumpSheets };\n";
fs.writeFileSync(dir + '/js-page.html', '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1"><style>[hidden]{display:none!important}body{margin:0}</style></head><body>' +
  fs.readFileSync(dir + '/game.html', 'utf8').replace('/* ---------- boot ---------- */', HOOK + '/* ---------- boot ---------- */') + '</body></html>');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 390, height: 844 } });
  await p.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  const errs = []; p.on('pageerror', e => errs.push(e.stack || e.message));
  await p.goto('file://' + dir + '/js-page.html'); await p.waitForTimeout(1200); await p.click('#bankStart'); await p.waitForTimeout(300);
  const out = {}, fails = []; const check = (n, ok, got) => { out[n] = got; if (!ok) fails.push(n); };
  const sheet = async () => (await p.isVisible('#fenceSheet')) ? (await p.innerText('#fenceH')) + ' | ' + (await p.innerText('#fenceText')).replace(/\n+/g, ' / ') : null;
  const btns = () => p.$$eval('#fenceBtns button', bs => bs.map(x => x.innerText));
  const shots = process.argv[2]; const shot = async n => { if (shots && await p.isVisible('#fenceSheet')) await p.locator('#fenceSheet .panel').screenshot({ path: shots + '/js-' + n + '.png' }); };
  const start = async extra => p.evaluate(extra => { const S = __bj.S, H = __bj.history; S.settings.rules.motion = false; __bj.applyMotion(); S.settings.rules.fence = false; S.settings.rules.stay = false;
    S.dead = null; S.buyBonus = 8000; S.openSeen = 4; S.playPres = 40000; S.level = 4; S.gifted = 5; S.line = null; S.card = 0; S.shark = 10000; S.sharkRescues = 0; S.bankroll = 0; S.sharkOffer = null;
    S.stash = [{ id:'w', oid:'watch', item:'a gold watch', art:'⌚', paid:8000 }, { id:'c', oid:'carlease', item:'a luxury car', art:'🚗', paid:40000 }];
    const last = H[H.length - 1] || { s: S.session, t: Date.now(), n: 0 }; while (H.filter(r => r.s === S.session).length < 20) H.push({ ...last, s: S.session, t: Date.now(), n: 0 });
    Object.assign(S, extra || {}); __bj.hideSheets(); __bj.render(); __bj.hideSheets(); }, extra);
  const comeFor = async () => { await p.evaluate(() => { __bj.hideSheets(); __bj.S.sharkOffer = { cut: __bj.sharkCut(), broke: true }; __bj.sharkRescue(); }); await p.waitForTimeout(700); };

  // 1. first default: a bridge loan
  await start();
  await comeFor(); const s1 = await sheet(); await shot('1-bridge');
  check('bridgeLoan', /^A bridge loan \| You’re out of chips, so he’s come for his \$2,000 cut now\. He’ll give you a bridge loan, at 6% a hand on everything you owe him\. Miss his cut again and the next loan is steeper\. Turn it down and he hurts you now\.$/.test(s1 || ''), s1);
  await p.click('#fenceBtns button:nth-child(2)'); await p.waitForTimeout(600);
  const a1 = await p.evaluate(() => ({ owe: __bj.S.shark, chips: __bj.S.bankroll, n: __bj.S.sharkRescues, stash: __bj.S.stash.length }));
  check('bridgeTaken', a1.owe === 112000 && a1.chips === 100000 && a1.n === 1 && a1.stash === 2, a1);

  // 2. owing him: no leaving town, no starting over
  await p.evaluate(() => { __bj.hideSheets(); __bj.openBank(false, true); }); await p.waitForTimeout(500);
  const leave = await sheet(); await shot('2-noleave');
  check('noLeaveTown', /^The juice man \| You owe the juice man \$112,000\. Nobody leaves town owing him\. Pay him back first\.$/.test(leave || '') && !(await p.isVisible('#bankSheet')), leave);
  await p.evaluate(() => __bj.hideSheets()); await p.waitForTimeout(300);
  await p.evaluate(() => { __bj.hideSheets(); }); await p.click('#newBankBtn', { force: true }).catch(() => {}); await p.waitForTimeout(500);
  check('noStartOver', !(await p.isVisible('#bankSheet')), await sheet());
  await p.evaluate(() => { __bj.hideSheets(); __bj.S.bankroll = 0; __bj.render(); }); await p.waitForTimeout(300);
  const row = await p.$$eval('#actions button', bs => bs.map(x => x.innerText));
  check('noLeaveButton', !row.includes('Leave town') && row.includes('Borrow'), row);

  // 3. second default: a steeper loan, and he takes everything you own at a quarter of what you paid ($12,000 off)
  await comeFor(); const s3 = await sheet(); await shot('3-steeper');
  check('steeperLoan', /^A steeper loan \| You’re out of chips, so he’s come for his \$33,600 cut now\. He’ll lend you one more time, steeper: 8% a hand on everything you owe him, and he takes everything you own: a gold watch and a luxury car, counted at a quarter of what you paid \(\$12,000\) off what you owe\. Miss his cut again and he hurts you\. The game is over\. Turn it down and he hurts you now\.$/.test(s3 || ''), s3);
  await p.click('#fenceBtns button:nth-child(2)'); await p.waitForTimeout(600);
  const a3 = await p.evaluate(() => ({ owe: __bj.S.shark, n: __bj.S.sharkRescues, stash: __bj.S.stash.length }));
  check('stuffTaken', a3.owe === 112000 + 33600 + 100000 - 12000   // your things count in full even in debt (2026-12-03), so he's still a Shark: $100,000 to play with
      && a3.n === 2 && a3.stash === 0, a3);

  // 4. third default: he hurts you, matched to what you owe, and the game is over
  await p.evaluate(() => { const S = __bj.S; __bj.hideSheets(); S.bankroll = 0; S.sharkNext = __bj.handsThisGame(); S.debtSeen = -1; __bj.debtsAfterHand(); }); await p.waitForTimeout(1800);
  const dead = (await p.isVisible('#deadSheet')) ? (await p.innerText('#deadSheet')).replace(/\s+/g, ' ') : null;
  check('hurtsYou', !!dead && /You owed him \$233,600\. You end up in a shallow grave in the desert\./.test(dead) && /GONE/.test(dead), dead);
  if (process.argv[2]) await p.locator('#deadSheet').screenshot({ path: process.argv[2] + '/js-4-dead.png' }).catch(() => {});

  // 5. turning his loan down is defaulting: straight to the end
  await start();
  await comeFor(); await p.click('#fenceBtns button:has-text("No thanks")'); await p.waitForTimeout(1800);
  check('noThanksHurts', await p.isVisible('#deadSheet') && !!(await p.evaluate(() => __bj.S.dead)), await p.evaluate(() => __bj.S.dead && __bj.S.dead.fate));

  // 6. out of chips owing him, with nothing to sell and no credit: he comes for his cut now
  await start({ stash: [], playPres: 0, level: 0, gifted: 0, shark: 1000 });
  await p.evaluate(() => { __bj.hideSheets(); __bj.brokeAfterHand(true); __bj.pumpSheets(0); }); await p.waitForTimeout(900);
  const s6 = await sheet();
  check('comesNow', /^A bridge loan \| You’re out of chips, so he’s come for his \$200 cut now\./.test(s6 || ''), s6);
  // with things to sell, the out-of-chips choices: no leaving town
  await start({ shark: 1000, sharkOffer: null });
  await p.evaluate(() => { __bj.hideSheets(); __bj.brokeAfterHand(true); __bj.pumpSheets(0); }); await p.waitForTimeout(900);
  const s6b = await sheet(), b6 = await btns();
  check('outOfChipsOwing', /^Out of chips \| You owe the juice man \$1,000, so you can’t leave town\.$/.test(s6b || '') && !b6.includes('Leave town') && b6.includes('Sell stuff'), [s6b, b6]);

  // 7. paid off: leaving town is allowed again
  await p.evaluate(() => { const S = __bj.S; __bj.hideSheets(); S.shark = 0; __bj.render(); __bj.openBank(false, true); }); await p.waitForTimeout(500);
  check('leaveWhenPaid', await p.isVisible('#bankSheet') && (await p.innerText('#bankH')) === 'Leave town?', await p.innerText('#bankH'));

  out.errors = errs; out.fails = fails; console.log(JSON.stringify(out, null, 1)); await b.close(); fs.unlinkSync(dir + '/js-page.html');
  process.exit(fails.length || errs.length ? 1 : 0);
})();
