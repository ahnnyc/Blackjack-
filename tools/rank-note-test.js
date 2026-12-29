// The note after each hand on what it did for your prestige (Mike, 2026-12-19: "Add the note after each hand"). Plays real hands
// at Guppy on a phone-size screen, standing on everything, and checks the message line after each: "+N prestige toward Minnow."
// that matches the points the hand actually added (since 2026-12-19, Mike: rank "from percentage to some other unit"; it was
// "+N.N% toward Minnow"), shown on screen under the result as "+N prestige toward Minnow", or "No prestige this hand: wrong move." when a wrong move was made.
// One hand is played with a deliberate wrong move (hitting a hard 20). Usage: node tools/rank-note-test.js
const { chromium } = require('playwright');
const url = require('./page')('rn-page.html', { rules: { fence: false, warn: false },
  hook: 'window.__bj = { get S(){ return S; }, get R(){ return R; }, prestige, LEVELS, render, hideSheets };' });
(async () => {
  const b = await chromium.launch();
  const fails = []; const check = (n, ok, got) => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : ' ' + JSON.stringify(got))); if (!ok) fails.push(n); };
  const p = await (await b.newContext({ viewport: { width: 375, height: 667 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' })).newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message)); await p.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  await p.goto(url); await p.waitForTimeout(1000); if (await p.isVisible('#bankStart')) await p.click('#bankStart'); await p.waitForTimeout(300);
  const notes = [], wrongNotes = [];
  for (let k = 0; k < 30; k++){
    await p.evaluate(() => { __bj.hideSheets(); const S = __bj.S; if (S.bankroll < 100) S.bankroll = 1000; S.bet = 25; __bj.render(); });
    await require('./page').waitBuy(p);
    const p0 = await p.evaluate(() => { window.__R0 = __bj.R; return __bj.prestige(); });
    await p.click('#actions .betrow button:first-child', { timeout: 5000 }).catch(() => {});
    let wrong = false;
    for (let i = 0; i < 200; i++){
      const st = await p.evaluate(() => ({ round: !!__bj.S.round, labels: [...document.querySelectorAll('#actions button:not([disabled])')].map(x => x.textContent), tot: __bj.R && __bj.R.hands && __bj.R.hands[__bj.R.active] ? __bj.R.hands[__bj.R.active].cards.map(c => Math.min(10, (c.c % 13) + 1)).reduce((a, x) => a + x, 0) : 0 }));
      if (!st.round && !st.labels.includes('Stand')) break;
      if (st.labels.includes('Stand')){
        const pick = k === 5 && st.labels.includes('Hit') && st.tot >= 12 && st.tot <= 20 ? (wrong = true, 'Hit') : 'Stand';   // hitting 17+ is wrong; hitting 12-16 may be right, so only k===5 tries
        await p.click(`#actions button:not([disabled]):text-is("${pick}")`).catch(() => {});
      } else { const l = ['No insurance', 'No thanks'].find(x => st.labels.includes(x)); if (l) await p.click(`#actions button:text-is("${l}")`).catch(() => {}); }
      if (await p.isVisible('#warnOk')) await p.click('#warnOk');
      await p.waitForTimeout(120);
    }
    await p.waitForTimeout(600);
    // the result box steps aside while the dealer's remark needs the room (placeMiddle); wait for it to come back
    await p.waitForFunction(() => { const b = document.getElementById('banner'); return b.hidden || !b.classList.contains('wait'); }, null, { timeout: 8000 }).catch(() => {});
    const r = await p.evaluate(p0 => { const R = __bj.R, L = __bj.LEVELS; const rk = document.getElementById('bannerRank'), bb = rk.getBoundingClientRect(); return { fresh: R && R !== window.__R0, msg: document.getElementById('msg').textContent, seen: rk.hidden ? '' : rk.textContent, inView: (() => { const t = document.getElementById('table').getBoundingClientRect(); return bb.width > 20 && bb.left >= t.left - 0.5 && bb.right <= t.right + 0.5 && getComputedStyle(document.getElementById('banner')).visibility !== 'hidden'; })(), wrongFlag: !!(R && R.wrong), want: __bj.prestige() - p0 }; }, p0);
    if (r.fresh && /^(You won|You lost|Even this hand)/.test(r.msg)) (r.wrongFlag ? wrongNotes : notes).push(r);   // a hand was played
  }
  check('notesShown', notes.length >= 5 && wrongNotes.length >= 1 && notes.every(n => /[+][\d,]+ prestige toward Minnow\./.test(n.msg) && /^[+][\d,]+ prestige toward Minnow$/.test(n.seen) && n.inView), notes.map(n => [n.seen, n.inView]));
  check('notesMatchGain', notes.every(n => { const m = n.msg.match(/[+]([\d,]+) prestige/); return m && +m[1].replace(/,/g, '') === Math.round(n.want); }), notes.map(n => [n.msg, n.want]));
  check('wrongMoveSaid', wrongNotes.every(n => /No prestige this hand: wrong move\./.test(n.msg) && n.seen === 'Wrong move: no prestige' && n.inView), wrongNotes.map(n => [n.seen, n.inView]));
  console.log('  e.g. ' + (notes[0] && notes[0].msg) + (wrongNotes[0] ? ' | ' + wrongNotes[0].msg : ' | (no wrong move dealt this run)'));
  check('noErrors', !errs.length, errs);
  console.log(fails.length ? 'FAIL ' + fails.join(', ') : 'PASS all'); await b.close(); require('fs').unlinkSync(__dirname + '/rn-page.html'); process.exit(fails.length ? 1 : 0);
})();
