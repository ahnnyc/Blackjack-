// The juice man always lends up to his limit; only his rescues stop after two (Mike, 2026-12-11: "He always lends,
// keep two rescues"). A casino marker backed by your things says so in words when you own nothing to borrow against
// (Mike, same day: "It should tell me that I don't have anything to borrow against"), also when it has bounced.
// Usage: node tools/always-lends-test.js
const { chromium } = require('playwright'); const fs = require('fs'); const dir = __dirname;
const HOOK = "window.__bj = { get S(){ return S; }, hideSheets, render, rankNo, sharkMax, sharkLeft, sharkCutOff, openCashier, OFFERS };\n";
fs.writeFileSync(dir + '/al-page.html', '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1"><style>[hidden]{display:none!important}body{margin:0}</style></head><body>' +
  fs.readFileSync(dir + '/game.html', 'utf8').replace('/* ---------- boot ---------- */', HOOK + '/* ---------- boot ---------- */') + '</body></html>');
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.stack || e.message));
  await p.goto('file://' + dir + '/al-page.html'); await p.waitForTimeout(1200); if (await p.isVisible('#bankStart')) await p.click('#bankStart'); await p.waitForTimeout(300);
  const out = {}, fails = []; const check = (n, ok, got) => { out[n] = { ok, got }; if (!ok) fails.push(n); };
  const open = async () => { await p.evaluate(() => { __bj.hideSheets(); __bj.render(); __bj.openCashier('sharkH'); }); await p.waitForTimeout(300); };
  // a Whale who has used both rescues
  await p.evaluate(() => { const S = __bj.S; S.presHigh = 0, S.playPres = 250000; S.buyBonus = 0; S.shark = 0; S.sharkRescues = 2; S.bankroll = 5000; S.line = null; S.card = 0; S.stash = []; });
  const st = await p.evaluate(() => ({ rank: __bj.rankNo(), cutOff: __bj.sharkCutOff(), max: __bj.sharkMax(), left: __bj.sharkLeft() }));
  check('stillLendsAfterTwoRescues', st.rank === 5 && st.cutOff && st.max === 400000 && st.left === 400000, st);
  await open();
  const sum = await p.innerText('#sharkSum'), note = await p.innerText('#sharkWarn');
  check('screenShowsRoom', /\$400,000/.test(sum) && !/Cut off/.test(sum), sum);
  check('warnOnlyTerms', /^\d+% interest every 5 hands\. Limit: \$400,000\.\n?⚠️ Miss his interest and he hurts you\.$/.test(note), note);   // the screen no longer mentions rescues (Mike, 2026-12-11)
  await p.fill('#sharkInput', '1000'); await p.evaluate(() => __bj.render()); await p.evaluate(() => document.getElementById('sharkBorrow').click()); await p.waitForTimeout(400);
  check('borrowWorks', await p.evaluate(() => __bj.S.shark) === 1000, await p.evaluate(() => __bj.S.shark));
  // at his limit, the screen says so
  await p.evaluate(() => { const S = __bj.S; S.shark = 400000; }); await open();
  const full = await p.innerText('#sharkSum');
  check('limitReachedSaid', /You’ve reached his limit/.test(full), full);
  // the Whale's marker with nothing to borrow against
  await p.evaluate(() => { const S = __bj.S; S.shark = 0; const o = __bj.OFFERS.find(x => x.id === 'marker2'); S.line = { id: o.id, name: o.name, limit: o.limit, rate: o.rate }; S.card = 0; S.mStop = false; S.mLate = null; S.mDue = null; S.stash = []; });
  await open();
  const c1 = await p.innerText('#cardSum'), h1 = await p.innerText('#borrowH');
  // owning nothing no longer stops it: your savings and house back it, $305,000 in all (Mike, 2026-12-16, no things to buy)
  check('nothingToBorrowAgainst', /\$305,000/.test(c1) && !/\$1,000,000/.test(c1) && !/Nothing to borrow against/.test(c1) && /Your savings[\s\S]*\$5,000/.test(c1) && /Your house[\s\S]*\$300,000/.test(c1), c1);
  check('summarySaysWhy', !/won’t lend/.test(h1), h1);
  // bounced and nothing owned: both reasons
  await p.evaluate(() => { const S = __bj.S; S.card = 50000; S.mStop = true; S.mLate = 99; S.mDue = 98; }); await open();
  const c2 = await p.innerText('#cardSum');
  check('bouncedAndNothing', /Stopped/.test(c2) && /Pay it all back to borrow again\./.test(c2) && !/then your savings and your house|casino takes/.test(c2) && /\$45,000 of what you owe is on it\./.test(c2), c2);
  // own something: the limit comes back as a number
  await p.evaluate(() => { const S = __bj.S; S.card = 0; S.mStop = false; S.mLate = null; S.mDue = null; S.stash = [{ id: 'w', oid: 'watch', item: 'a gold watch', art: '⌚', paid: 200000 }]; }); await open();
  const c3 = await p.innerText('#cardSum');
  check('ownedThingsShowLimit', /\$405,000/.test(c3) && !/Nothing to borrow against/.test(c3), c3);   // $100,000 from the watch, savings and house the rest
  out.errors = errs; if (errs.length) fails.push('errors');
  console.log(JSON.stringify(out, null, 1)); console.log(fails.length ? 'FAIL: ' + fails.join(', ') : 'PASS');
  await b.close(); fs.unlinkSync(dir + '/al-page.html'); process.exit(fails.length ? 1 : 0);
})();
