// Plays real hands with animations on, then compares every sound's key moment with its animation's key moment.
// The page notes each sound as it is scheduled (window.__soundLog, which the game's Sound fills when it exists) and each
// animation's key moment as it starts (window.__anim, filled by the hook below). Key moments, as the game's own comments
// name them: a dealt card lands at 82% of its flight; a chip lands at the end of its flight; a turned card is flat at the
// 60% keyframe of its turn; the shoe's riffle starts when the cards split (the 30% keyframe); the swept cards start sliding
// away (taken as the moment the first card has covered a tenth of its path, from its easing curve).
// Checks: every kind of sound was heard and has an animation to go with it, and each sound lands no more than 45 ms before
// or 125 ms after its animation's key moment (the ITU-R BT.1359 limits at which people notice sound and picture apart).
// Usage: node tools/sync-test.js
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const testPage = require('./test-page');
const PAGE = 'sync-test-page.html';
const EARLY = 45, LATE = 125;
const HOOK = `window.__bj = { get S(){ return S; }, Sound };
window.__soundLog = []; window.__anim = [];
(() => {
  const KEY = { deal: 0.82, chip: 1, shuffle: 0.3 };
  // the time (0..1) at which an easing curve reaches progress p
  const timeAt = (easing, p) => { const m = /cubic-bezier\\(([^)]*)\\)/.exec(easing || ''); if (!m) return p;
    const [x1, y1, x2, y2] = m[1].split(',').map(Number), bz = (s, a, b) => 3 * (1 - s) * (1 - s) * s * a + 3 * (1 - s) * s * s * b + s * s * s;
    let lo = 0, hi = 1; for (let i = 0; i < 60; i++){ const s = (lo + hi) / 2; if (bz(s, y1, y2) < p) lo = s; else hi = s; } return bz((lo + hi) / 2, x1, x2); };
  const kindOf = el => el.classList.contains('fly-chip') ? 'chip' : el.classList.contains('fly-back') ? 'shuffle' : el.classList.contains('fly-card') ? 'collect'
    : el.classList.contains('card') && el.classList.contains('flying') ? 'deal' : null;
  const orig = Element.prototype.animate;
  Element.prototype.animate = function(kf, opts){
    const a = orig.call(this, kf, opts), kind = kindOf(this);
    if (kind){ const t = a.effect.getTiming(), frac = kind === 'collect' ? timeAt(t.easing, 0.1) : KEY[kind];
      a.ready.then(() => window.__anim.push({ kind, key: a.startTime + t.delay + frac * t.duration }), () => {}); }
    return a;
  };
  document.addEventListener('animationstart', e => { if (e.animationName !== 'flipIn') return;
    const a = e.target.getAnimations().find(x => x.animationName === 'flipIn'); if (!a) return;
    window.__anim.push({ kind: 'flip', key: a.startTime + 0.6 * a.effect.getTiming().duration }); }, true);
})();
`;
const isChip = l => /^(5|25|100|500|1K|5K|25K|100K)$/.test(l);
(async () => { const url = testPage(PAGE, HOOK);
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const p = await (await b.newContext({ viewport: { width: 390, height: 797 }, isMobile: true, hasTouch: true })).newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.route(/fonts/, r => r.abort()); await p.goto(url); await p.waitForTimeout(1500); await p.click('#bankStart'); await p.waitForTimeout(800);
  for (let h = 0; h < 4; h++) {
    await p.click('.chip.c25'); await p.waitForTimeout(1100); await p.click('#actions button:has-text("Deal")');
    for (let i = 0; i < 300; i++) { const labels = await p.$$eval('#actions button:not([disabled])', bs => bs.map(x => x.textContent));
      if (labels.some(isChip)) break; if (!labels.length) { await p.waitForTimeout(40); continue; }
      const pick = labels.includes('Stand') ? 'Stand' : (['No insurance', 'No thanks'].find(l => labels.includes(l)) || labels[0]); await p.click(`#actions button:not([disabled]):text-is("${pick}")`); }
    await p.waitForTimeout(2600);
  }
  await p.click('.chip.c25'); await p.waitForTimeout(1500);   // sweeps the last hand's cards
  const r = await p.evaluate(() => {
    const out = {}, used = new Set();
    for (const s of window.__soundLog) {
      let best = null, bi = -1;
      window.__anim.forEach((a, i) => { if (a.kind !== s.name || used.has(i)) return; const d = s.at - a.key; if (best === null || Math.abs(d) < Math.abs(best)) { best = d; bi = i; } });
      if (bi >= 0) used.add(bi);
      (out[s.name] = out[s.name] || []).push(best === null ? 'no animation' : Math.round(best));
    }
    return { offsetsMs: out, loaded: Object.fromEntries(Object.entries(__bj.Sound.buffers).map(([k, v]) => [k, v.length])), state: __bj.Sound.state };
  });
  const summary = {};
  for (const [k, v] of Object.entries(r.offsetsMs)) { const nums = v.filter(x => typeof x === 'number'); summary[k] = { sounds: v.length, earliestMs: nums.length ? Math.min(...nums) : null, latestMs: nums.length ? Math.max(...nums) : null, all: v.join(' ') }; }
  const checks = [['soundRunning', r.state === 'running', r.state]];
  for (const k of ['deal', 'flip', 'chip', 'shuffle', 'collect']) {
    const v = r.offsetsMs[k] || [];
    checks.push([k + 'Heard', v.length > 0, v.length]);
    checks.push([k + 'HasAnimation', v.length > 0 && v.every(x => typeof x === 'number'), v.join(' ')]);
    checks.push([k + 'InSync', v.length > 0 && v.every(x => typeof x === 'number' && x >= -EARLY && x <= LATE), v.join(' ')]);
  }
  checks.push(['noPageErrors', !errs.length, errs]);
  console.log(JSON.stringify({ loaded: r.loaded, summary, errors: errs }, null, 1));
  for (const [n, ok, got] of checks) console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : '  got: ' + JSON.stringify(got)));
  await b.close(); fs.unlinkSync(path.join(__dirname, PAGE));
  process.exitCode = checks.every(c => c[1]) ? 0 : 1;
})().catch(e => { console.error(e); try { fs.unlinkSync(path.join(__dirname, PAGE)); } catch (_) {} process.exitCode = 1; });
