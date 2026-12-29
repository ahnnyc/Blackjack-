// The cut card comes out of the shoe in the hand that reaches it, and lies on the shoe until the shuffle (Mike, 2026-12-29: "show the
// cutting card dealt to tell the player shuffle is happening"). Plays real hands: none before the cut point; out once, in words, during
// the hand; then "Last hand" by the shoe; gone before the riffle; never with Shuffle after every hand; not replayed on a redraw.
// Usage: node tools/cut-card-test.js [folder for pictures]
const { chromium } = require('playwright'); const shots = process.argv[2];
const url = require('./page')('cut-page.html', { cover: true, rules: { warn: false, fence: false, stay: false, host: false }, hook: 'fenceAfterHand = () => {};\nwindow.__bj = { get S(){ return S; }, get R(){ return R; }, get busy(){ return busy; }, render, applyMotion, hideSheets }; window.TABLES = TABLES;' });
const CASES = [{ n: 'phone' }, { n: 'small phone', w: 320, h: 568 }, { n: 'one deck', table: 3 }, { n: 'reached by the last card', last: true }, { n: 'animations off', still: true }, { n: 'shuffle every hand', csm: true }];
async function run(b, c){
  const bad = [], p = await (await b.newContext({ viewport: { width: c.w || 390, height: c.h || 844 }, deviceScaleFactor: shots ? 2 : 1, isMobile: true, hasTouch: true })).newPage();
  const shot = n => shots ? p.screenshot({ path: shots + '/' + c.n.replace(/ /g, '-') + '-' + n + '.png' }) : null;
  p.on('pageerror', e => bad.push(e.message)); await p.route(/fonts\./, r => r.abort()); await p.goto(url); await p.waitForTimeout(1000);
  if (await p.isVisible('#bankStart')) await p.click('#bankStart'); await p.waitForTimeout(300);
  const start = async () => { await p.waitForFunction(() => !__bj.busy && !__bj.S.round, null, { timeout: 20000 });
    await p.evaluate(() => { __bj.hideSheets(); __bj.S.bet = TABLES[__bj.S.table || 0].min; __bj.render(); });
    await p.locator('#actions button', { hasText: /^(Deal|Repeat last bet|Place your bet|Bet at least)/ }).click(); await p.waitForFunction(() => __bj.S.round, null, { timeout: 15000 }); };
  const finish = async () => { for (let i = 0; i < 400 && await p.evaluate(() => !!__bj.S.round); i++) await p.evaluate(() => { const x = [...document.querySelectorAll('#actions button:not([disabled])')].find(b => /^(Stand|No )/.test(b.textContent)); if (x) x.click(); return new Promise(r => setTimeout(r, 40)); }); };
  await p.evaluate(c => { const S = __bj.S; S.settings.rules.motion = !c.still; S.settings.rules.csm = !!c.csm; if (c.table){ S.table = c.table; S.settings.decks = TABLES[c.table].d; S.presHigh = 0; S.playPres = 300000; S.level = S.gifted = 5; S.openSeen = 4; S.upTold = 3; } __bj.applyMotion(); __bj.hideSheets(); S.bankroll = 400 * TABLES[S.table || 0].min; __bj.render(); }, c);
  await p.evaluate(() => { window.__f = []; const look = () => { const cut = document.querySelectorAll('.cut-card'), l = document.getElementById('shoeLabel').textContent; __f.push({ cut: cut.length, words: cut[0] ? cut[0].textContent : '', on: document.getElementById('shoe').classList.contains('cut'), l, riffle: document.querySelectorAll('.fly-back').length, round: !!__bj.S.round }); requestAnimationFrame(look); }; look(); });
  await start(); await finish(); await p.waitForFunction(() => !__bj.busy, null, { timeout: 15000 });
  if (await p.evaluate(() => __f.some(x => x.cut || x.on || !/deck/.test(x.l)))) bad.push('shown before the cut point');
  if (!c.csm){
    // fixed cards: 10, 9 against the dealer's 7, 10 (four cards), or a dealer who draws one more (6, 10, then 5)
    await p.evaluate(c => { const S = __bj.S, n = S.shoe.length, min = Math.max(20, n * .25), left = Math.ceil(min) + (c.last ? 4 : 1); S.pos = n - left; S.shoe.splice(S.pos, 5, 9, c.last ? 5 : 6, 8, 22, 4); __f.length = 0; }, c);
    await start(); await p.waitForFunction(() => document.querySelector('.cut-card') || !__bj.S.round, null, { timeout: 9000 }).catch(() => {});
    if (!c.last){
      await p.waitForTimeout(1500); await shot('1-out');
      const g = await p.evaluate(() => { const c = document.querySelector('.cut-card'); if (!c) return null; const r = c.getBoundingClientRect(); return { in: r.left >= 0 && r.right <= innerWidth, fit: c.scrollWidth <= c.clientWidth + 1 && c.scrollHeight <= c.clientHeight + 1, hits: [...document.querySelectorAll('#table .card, #actions button')].filter(e => { const q = e.getBoundingClientRect(); return q.left < r.right - 2 && q.right > r.left + 2 && q.top < r.bottom - 2 && q.bottom > r.top + 2; }).length }; });
      if (!g) bad.push('no cut card'); else { if (!g.in) bad.push('off the screen'); if (!g.fit) bad.push('words do not fit'); if (g.hits) bad.push('covers ' + g.hits + ' cards or buttons'); }
      await p.waitForFunction(() => !document.querySelector('.cut-card'), null, { timeout: 6000 }); await p.evaluate(() => __bj.render()); await p.waitForTimeout(100); await shot('2-on-the-shoe');
      const rest = await p.evaluate(() => ({ ...__f[__f.length - 1], wide: document.getElementById('table').scrollWidth > document.getElementById('table').clientWidth })); if (!rest.on || rest.l !== 'Last hand' || rest.cut || rest.wide) bad.push('not resting on the shoe: ' + JSON.stringify(rest));
    }
    await finish(); await p.waitForFunction(() => __f.some(x => x.riffle) || /Fresh/.test(document.getElementById('msg').textContent), null, { timeout: 20000 }).catch(() => bad.push('no shuffle')); await p.waitForFunction(() => !__bj.busy, null, { timeout: 15000 });
    const f = await p.evaluate(() => __f), times = f.filter((x, i) => x.cut && !(i && f[i - 1].cut)).length;
    if (times !== 1) bad.push('came out ' + times + ' times'); if (f.some(x => x.cut && x.words !== 'Shuffle after this hand')) bad.push('wrong words');
    if (f.some(x => x.riffle && (x.cut || x.on))) bad.push('still out during the riffle'); const e = f[f.length - 1]; if (e.on || !/deck/.test(e.l)) bad.push('left behind after the shuffle');
  }
  console.log((bad.length ? 'FAIL ' : 'PASS ') + c.n + ' ' + bad.join('; ')); await p.close(); return bad.length;
}
(async () => {
  const b = await chromium.launch(), res = [];
  for (let i = 0; i < CASES.length; i += 6) res.push(...await Promise.all(CASES.slice(i, i + 6).map(c => run(b, c).catch(e => { console.log('FAIL ' + c.n + ' ' + e.message); return 1; }))));
  await b.close(); require('fs').unlinkSync(__dirname + '/cut-page.html'); const n = res.filter(Boolean).length; console.log(n ? 'FAIL ' + n : 'PASS all'); process.exit(n ? 1 : 0);
})();
