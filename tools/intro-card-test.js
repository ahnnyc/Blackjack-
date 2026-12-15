// The opening card (Mike, 2026-12-15): no ladder of ranks; the goal, then How to climb as five points, the tips among them.
// Checks the text, that nothing old is left, no page errors, and whether the button is on screen without scrolling.
// Usage: node tools/intro-card-test.js [shot.png]   (reads tools/game.html)
const { chromium } = require('playwright');
const url = require('./page')('intro-page.html', {});
const fails = [], out = {};
(async () => {
  const b = await chromium.launch();
  for (const [w, h] of [[390, 844], [390, 664], [375, 667]]){
    const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true });
    await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
    const p = await ctx.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto(url); await p.waitForTimeout(1500);
    const r = await p.evaluate(() => {
      const n = document.getElementById('bankNote'), btn = document.getElementById('bankStart').getBoundingClientRect();
      return { steps: [...n.querySelectorAll('.ic-steps li b')].map(x => x.textContent), ladder: !!n.querySelector('.ic-ladder, .ic-ways, .ic-tips'),
        say: n.querySelector('.ic-say').textContent, buttonVisible: btn.bottom <= innerHeight };
    });
    out[w + 'x' + h] = { ...r, errs };
    if (r.steps.length !== 5 || r.ladder || !/Guppy/.test(r.say) || !/Super Whale/.test(r.say) || errs.length) fails.push(w + 'x' + h);
    if (w === 390 && h === 844 && process.argv[2]) await p.screenshot({ path: process.argv[2] });
    await ctx.close();
  }
  await b.close(); console.log(JSON.stringify(out, null, 1)); console.log(fails.length ? 'FAIL ' + fails.join(', ') : 'PASS'); process.exit(fails.length ? 1 : 0);
})();
