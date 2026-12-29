// Plays real hands with animations on, then compares every sound's key moment with its animation's key moment.
const { chromium } = require('playwright'); const dir = __dirname;
// The page this test needs, rebuilt 2026-12-11 (the old builder was lost): it logs each sound (the game already does,
// into window.__soundLog) and, here, the moment each animation reaches the point its sound is meant for.
const REC = `window.__soundLog = []; window.__anim = [];
(() => { const orig = Element.prototype.animate;
  Element.prototype.animate = function (frames, o) { const a = orig.call(this, frames, o), t = performance.now(), d = (o && o.duration) || 0, delay = (o && o.delay) || 0, c = this.classList;
    const add = (kind, key) => window.__anim.push({ kind, key });
    if (c.contains('card') && frames.length === 3 && frames[1].offset === .82) add('deal', t + delay + .82 * d);   // the card lands
    else if (c.contains('fly-chip')) add('chip', t + delay + d);                                                   // a chip lands
    else if (c.contains('fly-back')) add('shuffle', t + delay + .3 * d);                                           // the riffle splits
    else if (c.contains('fly-card')) add('collect', t + delay + .2 * d);                                           // the cards start sliding away
    return a; };
  document.addEventListener('animationstart', e => { if (e.animationName === 'flipIn') window.__anim.push({ kind: 'flip', key: performance.now() + .6 * 620 }); }, true);   // the card turns flat
})();
window.__bj = { Sound };`;
require('./page')('sync-page.html', { hook: REC, rules: { fence: false, warn: false }, autoClose: true });

const isChip = l => /^(5|25|100|500|1K|5K|25K|100K)$/.test(l);
(async () => { const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const p = await (await b.newContext({ viewport: { width: 390, height: 797 }, isMobile: true, hasTouch: true })).newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.route(/fonts/, r => r.abort()); await p.goto('file://' + dir + '/sync-page.html'); await p.waitForTimeout(1500); if (await p.isVisible('#bankStart')) await p.click('#bankStart'); await p.waitForTimeout(800);
  for (let h = 0; h < 4; h++) {
    await p.click('.chip.c25'); await p.waitForTimeout(1100); await p.click('#actions .betrow button:first-child');
    for (let i = 0; i < 300; i++) { const labels = await p.$$eval('#actions button:not([disabled]):not(.nobet)', bs => bs.map(x => x.textContent));
      if (labels.some(isChip)) break; if (!labels.length) { await p.waitForTimeout(40); continue; }
      const pick = labels.includes('Stand') ? 'Stand' : (['No insurance', 'No thanks'].find(l => labels.includes(l)) || labels[0]); await p.click(`#actions button:not([disabled]):text-is("${pick}")`); if (await p.isVisible('#warnOk')) await p.click('#warnOk'); }
    await p.waitForTimeout(2600);
  }
  const r = await p.evaluate(() => {
    const out = {}, used = new Set();
    for (const s of window.__soundLog) {
      let best = null, bi = -1;
      window.__anim.forEach((a, i) => { if (a.kind !== s.name || used.has(i)) return; const d = s.at - a.key; if (best === null || Math.abs(d) < Math.abs(best)) { best = d; bi = i; } });
      if (bi >= 0) used.add(bi);
      (out[s.name] = out[s.name] || []).push(best === null ? 'no animation' : Math.round(best));
    }
    return { offsetsMs: out, loaded: Object.fromEntries(Object.entries(__bj.Sound.buffers).map(([k, v]) => [k, v.length])) };
  });
  const summary = {};
  for (const [k, v] of Object.entries(r.offsetsMs)) { const nums = v.filter(x => typeof x === 'number'); summary[k] = { sounds: v.length, worstOffMs: nums.length ? Math.max(...nums.map(Math.abs)) : null, all: v.join(' ') }; }
  console.log(JSON.stringify({ loaded: r.loaded, summary, errors: errs }, null, 1)); await b.close();
  // every kind of sound heard, each within 80ms of its animation's moment (about what the ear forgives), no page errors
  const fails = ['deal', 'flip', 'chip', 'collect'].filter(k => !summary[k] || summary[k].worstOffMs === null || summary[k].worstOffMs > 80);
  if (summary.shuffle && summary.shuffle.worstOffMs > 80) fails.push('shuffle');
  if (errs.length) fails.push('errors');
  console.log(fails.length ? 'FAIL: ' + fails.join(', ') : 'PASS'); process.exitCode = fails.length ? 1 : 0; })();
