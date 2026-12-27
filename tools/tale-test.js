// The dealer's story (Mike, 2026-12-23): switched off altogether since that evening (TALE_LIVE); when on, one message at a time, in order, as often as the dealer's slider says,
// up until tapped or played past, never skipped however fast you deal, with Story so far in the menu, your place kept after a
// reload and after starting over, and all 100 messages fitting the smallest phone. Usage: node tools/tale-test.js [shotsdir]
const { chromium } = require('playwright'), fs = require('fs'), shots = process.argv[2];
const hook = 'window.__bj = { get S(){ return S; }, get R(){ return R; }, get tale(){ return tale; }, set tale(v){ tale = v; }, get TALE_LINES(){ return TALE_LINES; }, taleUp, dealerSay, dealerHush, load: t => taleSet(t), on: () => taleOn(), talk: () => talkLevel(), shuf: s => [].concat(...DEALER_LINES.shuffle.flat(2)).some(l => l === s), hideSheets, newGame, taleSave, set pend(v){ talePend = v; }, get busy(){ return busy; } };';
// The real story is scrambled and its code is not in this repository, so the check plays 100 stand-in lines, sealed the same way
// with a code of its own. TALE_CODE='the code' node tools/tale-test.js opens the real one instead, to check that every line fits.
const { webcrypto } = require('crypto'), CODE = process.env.TALE_CODE || 'plain test words here', hex = b => Buffer.from(b).toString('hex');
const seal = async () => { const e = new TextEncoder(), salt = webcrypto.getRandomValues(new Uint8Array(16)), iv = webcrypto.getRandomValues(new Uint8Array(12));
  const story = Array.from({ length: 10 }, (_, p) => ['Stand-in ' + (p + 1), Array.from({ length: 10 }, (_, m) => 'Stand-in line ' + (p * 10 + m + 1) + ', long enough to run over several rows of the bubble on a small phone.')]);
  const key = await webcrypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 600000, hash: 'SHA-256' }, await webcrypto.subtle.importKey('raw', e.encode(CODE.replace(/[^a-z]/g, '')), 'PBKDF2', false, ['deriveKey']), { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
  return hex(salt) + hex(iv) + hex(await webcrypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, e.encode(JSON.stringify(story)))); };
const page = require('./page'), url = page('tale-page.html', { hook, autoClose: true });
const out = {}, fails = []; const check = (n, ok, got) => { out[n] = got; if (!ok) fails.push(n); };
(async () => {
  // as it ships: off, even on a phone that had it on
  { const b0 = await chromium.launch(), p = await (await b0.newContext({ viewport: { width: 390, height: 797 }, isMobile: true, hasTouch: true })).newPage(); await p.route(/fonts/, r => r.abort()); await p.goto(url); await p.waitForTimeout(900);
    const r = await p.evaluate(async () => { __bj.S.settings.rules.tale = true; __bj.S.settings.rules.talk = 4; __bj.load([['x', Array(100).fill('A line of the story.')]]); __bj.hideSheets(); document.getElementById('openMenu').click(); const menu = !document.getElementById('openTale').hidden; document.getElementById('openSettings').click(); const sw = !!document.getElementById('sw-tale'); __bj.hideSheets(); return { menu, sw, on: __bj.on(), talk: __bj.talk(), label: document.getElementById('dealerLabel').textContent }; });
    check('offForEveryone', !r.menu && !r.sw && !r.on && r.talk === 4 && r.label === 'Dealer', r); await b0.close(); }
  { const f = __dirname + '/tale-page.html', t = fs.readFileSync(f, 'utf8'); if (!t.includes('const TALE_LIVE = false;')) throw new Error('TALE_LIVE not found'); fs.writeFileSync(f, t.replace('const TALE_LIVE = false;', 'const TALE_LIVE = true;')); }   // the rest checks the dormant story
  if (!process.env.TALE_CODE){ const f = __dirname + '/tale-page.html', s = await seal(); fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace(/const TALE_BOX = '[0-9a-f]+'/, () => "const TALE_BOX = '" + s + "'")); }
  const b = await chromium.launch(), errs = [];
  const open = async (w, h, still) => { const c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }), p = await c.newPage();
    p.on('pageerror', e => errs.push(e.message)); await p.route(/fonts/, r => r.abort()); await p.goto(url); await p.waitForTimeout(1000); if (still) await p.evaluate(() => { __bj.S.settings.rules.motion = false; }); await p.evaluate(() => { const s = document.getElementById('bankStart'); if (s.offsetParent) s.click(); }); await p.waitForTimeout(600); return p; };
  const chatty = p => p.evaluate(() => { __bj.S.settings.rules.talk = 4; });   // the dealer set to talk every hand
  const level = (p, v) => p.evaluate(v => { document.getElementById('openMenu').click(); document.getElementById('openSettings').click(); const e = document.getElementById('sl-talk'); e.value = String(v); e.dispatchEvent(new Event('input')); e.dispatchEvent(new Event('change')); __bj.hideSheets(); }, v);   // the dealer's slider
  const turnOn = async p => { await p.evaluate(() => { document.getElementById('openMenu').click(); document.getElementById('openSettings').click(); document.getElementById('sw-tale').scrollIntoView({ block: 'center' }); }); await p.tap('#sw-tale');
    if (await p.$('#taleWord')){ await p.fill('#taleWord', CODE); await p.tap('#taleCode button'); await p.waitForFunction(() => __bj.S.settings.rules.tale === true, null, { timeout: 30000 }); } };
  // plays by pressing the game's own buttons; log holds each story message as it showed and for how long
  const play = (p, hands, tapIt, ms, linger = 0) => p.evaluate(async ({ hands, tapIt, ms, linger }) => {
    const log = [], other = new Set(), box = document.getElementById('dealerSay'), t0 = Date.now(), h0 = __bj.S.play ? __bj.S.play.bets : 0, vis = e => !e.disabled && e.offsetParent && getComputedStyle(e).visibility !== 'hidden'; let cur = null, idle = 0;   // linger: how long to leave a finished hand before betting again, so a remark on it can be seen
    while (Date.now() - t0 < ms){
      if (!__bj.S.round && !__bj.busy && __bj.S.bankroll < 500) __bj.S.bankroll = 1000;   // a run of bad cards mustn't end the check
      if (!__bj.S.round && !__bj.busy) __bj.S.playPres = __bj.S.presHigh = 0;   // stays a Guppy: with big bets climbing faster (2026-12-27) it reached Minnow, went broke, and the refilled chips never showed at the $100 minimum
      const n = (__bj.S.play ? __bj.S.play.bets : 0) - h0; if (n >= hands && !__bj.S.round && !__bj.busy && !cur) break;
      const up = __bj.taleUp() ? document.getElementById('dealerSayT').textContent : null;
      if (!up && !box.hidden && !box.classList.contains('out')){ const s = document.getElementById('dealerSayT').textContent; if (s && !__bj.TALE_LINES.includes(s) && !__bj.shuf(s) && !/^Odds say (hit|stand|double|split|surrender|(take|decline) (insurance|even money))\.$/.test(s)) other.add(s); }
      if (cur && up !== cur.t){ cur.ms = Date.now() - cur.at; log.push(cur); cur = null; }
      if (up && !cur) cur = { t: up, i: __bj.TALE_LINES.indexOf(up), at: Date.now(), n };
      if (cur && tapIt && Date.now() - cur.at > 700) box.click();
      const a = [...document.querySelectorAll('#actions button')].filter(vis), f = s => a.find(z => z.textContent.trim().startsWith(s));
      if (__bj.S.round || __bj.busy) idle = Date.now();
      const x = f('No insurance') || f('No thanks') || f('Stand') || ((cur && tapIt) || Date.now() - idle < linger ? null : f('Deal') || f('Repeat last bet') || f('Place your bet'));
      if (x) x.click(); else if (!__bj.S.round && !cur && !__bj.busy){ const c = document.querySelector('.chip:not([disabled])'); if (c) c.click(); }
      await new Promise(r => setTimeout(r, 60)); }
    return { other: [...other], log: log.map(x => ({ i: x.i, ms: x.ms, n: x.n })), hands: (__bj.S.play ? __bj.S.play.bets : 0) - h0, tale: __bj.tale }; }, { hands, tapIt, ms, linger });

  await Promise.all([
    (async () => {   // off, then on, played at a reader's pace
      const p = await open(390, 797, true);
      await chatty(p); let r = await play(p, 6, true, 80000, 1800); check('remarksWhenOff', r.other.length > 1, r.other); check('offByDefault', !r.log.length && r.tale.n === 0 && r.hands >= 6, r);
      await p.waitForFunction(() => !__bj.S.round && !__bj.busy); await p.evaluate(() => __bj.hideSheets());
      check('offLooksTheSame', await p.evaluate(() => { document.getElementById('openMenu').click(); const h = document.getElementById('openTale').hidden; __bj.hideSheets(); return h && document.getElementById('dealerLabel').textContent.startsWith('Dealer'); }), '');
      await turnOn(p); await p.waitForTimeout(500); if (shots) await p.screenshot({ path: shots + '/settings.png' }); check('switchedOn', await p.evaluate(() => __bj.S.settings.rules.tale === true && document.getElementById('sw-tale').getAttribute('aria-checked') === 'true'), '');
      await p.evaluate(() => __bj.hideSheets());
      await level(p, 2); r = await play(p, 13, true, 200000, 1200); check('onlyTheStory', !r.other.length, r.other); check('inOrder', r.log.length >= 3 && r.log.every((x, k) => x.i === k), r);
      check('everyFive', r.log.slice(1).every((x, k) => x.n - r.log[k].n === 5), r.log.map(x => x.n));
      const n = r.tale.n; await p.reload(); await p.waitForTimeout(1200); check('placeKeptAfterReload', await p.evaluate(n => __bj.tale.n === n && __bj.S.settings.rules.tale === true, n), n);
      const s = await p.evaluate(() => { __bj.hideSheets(); document.getElementById('openMenu').click(); document.getElementById('openTale').click(); return { ps: document.querySelectorAll('#taleBody p').length, note: document.getElementById('taleNote').textContent }; });
      check('storySoFar', s.ps === n, s); if (shots) await p.screenshot({ path: shots + '/sofar.png' });
      await p.evaluate(() => { __bj.hideSheets(); __bj.newGame(true); }); await p.waitForTimeout(600); check('placeKeptAfterStartingOver', await p.evaluate(n => __bj.tale.n === n, n), '');
    })(),
    (async () => {   // never stops to read: every message still gets its reading time, none skipped or said twice; 
      const p = await open(375, 667); await turnOn(p); await p.evaluate(() => { __bj.hideSheets(); });
      const r = await play(p, 13, false, 170000); check('fastNoneSkipped', r.log.length >= 3 && r.log.every((x, k) => x.i === k), r); check('fastReadingTime', r.log.every(x => x.ms > 1500), r.log);
    })(),
    (async () => {   // all of them on the smallest phone, the end, and switching off
      const p = await open(320, 568); await turnOn(p); await p.evaluate(() => __bj.hideSheets()); await play(p, 1, true, 30000); await p.waitForTimeout(1500);
      const bad = await p.evaluate(async () => { const bad = []; for (const t of __bj.TALE_LINES){ __bj.dealerHush(); __bj.pend = t; __bj.dealerSay(t, true); await new Promise(r => setTimeout(r, 330));
        const e = document.getElementById('dealerSay'), r = e.getBoundingClientRect(), c = document.getElementById('ctl').getBoundingClientRect(), x = document.getElementById('dealerSayT');
        if (e.hidden || x.textContent !== t || r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > c.top + 1 || x.scrollHeight > x.clientHeight + 2 || parseFloat(getComputedStyle(x).fontSize) < 16) bad.push([__bj.TALE_LINES.indexOf(t), r.top, r.bottom, c.top, getComputedStyle(x).fontSize]); } return bad; });
      check('allFit', !bad.length, bad.slice(0, 5)); if (shots) await p.screenshot({ path: shots + '/small.png' });
    })(),
    (async () => {   // the slider: every hand, every second hand, every tenth, none; and Off says so on the story page
      const p = await open(390, 797, true); await turnOn(p); await p.evaluate(() => { __bj.hideSheets(); __bj.tale = { n: 1, hands: 0 }; });
      const gaps = r => r.log.slice(1).map((x, k) => x.n - r.log[k].n), at = async (v, hands, ms) => { await level(p, v); await p.evaluate(() => { __bj.tale = { n: __bj.tale.n, hands: 0 }; }); return play(p, hands, true, ms, 1200); };
      let r = await at(4, 6, 60000); check('everyHand', r.log.length >= 5 && gaps(r).every(g => g === 1), r); r = await at(3, 6, 60000); check('oftenEveryTwo', r.log.length >= 2 && gaps(r).every(g => g === 2), r);
      r = await at(1, 11, 90000); check('rarelyEveryTen', r.log.length === 1 && r.log[0].n === 10, r); r = await at(0, 6, 60000); check('offIsSilent', !r.log.length && !r.other.length, r);
      check('offSaysSo', await p.evaluate(() => { __bj.hideSheets(); document.getElementById('openMenu').click(); document.getElementById('openTale').click(); return /Off in Settings/.test(document.getElementById('taleNote').textContent); }), '');
    })(),
    (async () => {   // the end, and switching it off again
      const p = await open(390, 797, true); await turnOn(p); await chatty(p); await p.evaluate(() => __bj.hideSheets());
      await p.evaluate(() => { __bj.tale = { n: 99, hands: 4 }; }); let r = await play(p, 7, true, 80000, 1800); check('endsCleanly', r.log.length === 1 && r.log[0].i === 99 && r.tale.n === 100, r); check('remarksBackAfterTheEnd', r.other.length > 0, r.other);
      await p.evaluate(() => { __bj.tale = { n: 3, hands: 4 }; }); await turnOn(p); await p.evaluate(() => __bj.hideSheets()); r = await play(p, 6, true, 90000); check('offAgainIsSilent', !r.log.length && r.tale.n === 3, r);
    })()]);
  {   // the code: wrong refused, right accepted with capitals and extra spaces, asked once, and the switch works in the middle of a hand
    const p = await open(320, 568, true), on = () => p.evaluate(() => __bj.S.settings.rules.tale === true && document.getElementById('sw-tale').getAttribute('aria-checked') === 'true');
    const settings = () => p.evaluate(() => { __bj.hideSheets(); document.getElementById('openMenu').click(); document.getElementById('openSettings').click(); document.getElementById('sw-tale').scrollIntoView({ block: 'center' }); });
    for (let i = 0; i < 60 && !(await p.evaluate(() => !!__bj.S.round && !__bj.busy)); i++){ await p.evaluate(() => { const vis = e => !e.disabled && e.offsetParent && getComputedStyle(e).visibility !== 'hidden', a = [...document.querySelectorAll('#actions button')].filter(vis).find(x => /^(Deal|Repeat last bet|Place your bet|Bet at least)/.test(x.textContent.trim())) || document.querySelector('.chip:not([disabled])'); if (!__bj.S.round && !__bj.busy && a) a.click(); }); await p.waitForTimeout(250); }
    check('inAHand', await p.evaluate(() => !!__bj.S.round), ''); await settings(); await p.tap('#sw-tale'); check('asksForTheCode', !!(await p.$('#taleWord')) && !(await on()), '');
    if (shots){ await p.evaluate(() => document.getElementById('taleCode').scrollIntoView({ block: 'center' })); await p.screenshot({ path: shots + '/code.png' }); }
    await p.fill('#taleWord', 'not the code'); await p.tap('#taleCode button'); await p.waitForFunction(() => /isn’t the code/.test(document.getElementById('taleCode').textContent), null, { timeout: 30000 }); check('wrongCodeRefused', !(await on()), '');
    await p.fill('#taleWord', '  ' + CODE.toUpperCase().replace(/ /g, '  ') + ' '); await p.press('#taleWord', 'Enter'); await p.waitForFunction(() => !document.getElementById('taleWord'), null, { timeout: 30000 }); check('rightCodeInAHand', await on(), '');
    await settings(); await p.tap('#sw-tale'); const off = !(await on()); await p.reload(); await p.waitForTimeout(1200); await settings(); await p.tap('#sw-tale'); check('askedOnlyOnce', off && await on() && !(await p.$('#taleWord')), '');
  }
  await b.close(); fs.rmSync(__dirname + '/tale-page.html', { force: true });
  check('noErrors', !errs.length, errs); console.log(JSON.stringify(out, null, 1)); console.log(fails.length ? 'FAIL: ' + fails.join(', ') : 'PASS'); process.exit(fails.length ? 1 : 0);
})();
