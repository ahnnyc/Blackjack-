// The opening animation, as a preview (Mike, 2026-12-26: "Can you create an opening animation using game assets? Show me the
// animation when you're done with it."). NOT in the game: it is drawn from the game's own parts (tools/game.html's table and card
// styles, chips and sounds; tools/icon.js's neon whale and coins), so it always matches them.
// A blackjack is dealt at the first table, the same hand climbs through the seven ranks as each richer table sweeps up, then the
// cards sink, the whale surfaces and the title lights. 9.4 seconds, a 390 x 844 phone screen. No blur, no flashing.
// Usage: node tools/opening/make.js            makes opening.mp4 (needs ffmpeg)
//        node tools/opening/make.js 1.2 4.6    pictures at those seconds only, in $SHOTS (default: this folder)
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path'), { spawn } = require('child_process');
const dir = __dirname, tools = path.join(dir, '..'), work = fs.mkdtempSync(require('os').tmpdir() + '/opening-'), LEN = 9.4, FPS = 60;
const game = fs.readFileSync(tools + '/game.html', 'utf8');
const fonts = game.match(/<link rel="stylesheet" href="([^"]+)"/)[1];
// the game's styles, with each table's look (:root.t0 ...) scoped to a panel so all five can be on screen at once
const css = game.slice(game.indexOf('<style>') + 7, game.indexOf('</style>'))
  .replace(/:root\.t(\d) body/g, '.t$1 .felt').replace(/:root\.t(\d)/g, '.t$1').replace(/\) fixed/g, ')').replace(/\/\*[\s\S]*?\*\//g, '');
const icon = fs.readFileSync(tools + '/icon.js', 'utf8').match(/<svg[\s\S]*?<\/svg>/)[0];
const defs = icon.match(/<defs>[\s\S]*?<\/defs>/)[0];
const coins = [...icon.matchAll(/<g transform="translate\(([\d.]+) ([\d.]+)\) rotate\(([-\d.]+)\) scale\(([\d.]+) ([\d.]+)\)">([\s\S]*?)<\/g>/g)].map(m => ({ x:+m[1], y:+m[2], r:+m[3], sx:+m[4], sy:+m[5], body:m[6] }));
const hump = [...icon.matchAll(/<path d="M 84 336[^>]*>/g)].map(m => m[0]).join('');
const ripples = [...icon.matchAll(/<path d="M 1\d\d (?:362|392|420)[^>]*>/g)].map(m => m[0]);
if (coins.length < 8 || !hump || ripples.length !== 3) throw new Error('the icon has changed: ' + [coins.length, hump.length, ripples.length]);
const RANKS = [...game.slice(game.indexOf('const LEVELS = [')).split('];')[0].matchAll(/name:'([^']+)'/g)].map(m => m[1]);
if (RANKS.length !== 7) throw new Error('expected seven ranks');
const TABLE = ['t0', 't1', 't1', 't2', 't2', 't3', 't3 t4'];
const BET = [[25], [100, 100], [500, 500, 100], [5000, 1000, 1000], [25000, 5000, 5000, 5000], [100000, 100000, 25000, 25000], [1000000, 1000000, 1000000, 1000000, 1000000]];
const lab = v => v >= 1e6 ? v / 1e6 + 'M' : v >= 1000 ? v / 1000 + 'K' : v;
const face = (r, s, red) => `<div class="card${red ? ' red' : ''}"><div class="ix">${r}<i>${s}</i></div><div class="pip">${s}</div></div>`;
const hand = k => `<div class="hnd"><div class="slot s0"><div class="card back"></div>${face('A', '♠')}</div><div class="slot s1"><div class="card back"></div>${face('K', '♦', 1)}</div></div>
  <div class="bet"><span class="stack">${BET[k].map(v => `<i class="c${v}">${lab(v)}</i>`).join('')}</span></div>`;
const panel = (name, k) => `<div class="opn ${TABLE[k]}" data-k="${k}"><div class="felt"></div><div id="table"></div>
  <div id="print"><svg viewBox="0 0 380 64"><text text-anchor="middle"><textPath href="#arc" startOffset="50%">BLACKJACK PAYS 3 TO 2</textPath></text></svg></div>
  <div id="ctl"></div>${hand(k)}<div class="rank"><b>${name}</b><span>${RANKS.map((_, i) => `<i class="${i <= k ? 'on' : ''}"></i>`).join('')}</span></div></div>`;
const S = .82, WY = 610, WX = 195 - 262 * S;   // the icon's drawing on the phone: its waterline (336) sits at WY
const html = `<!doctype html><html><head><meta charset="utf8"><link rel="stylesheet" href="${fonts}"><style>${css}
html,body{margin:0;background:#07021a;overflow:hidden}
#stage{position:relative;width:390px;height:844px;overflow:hidden;--cw:128px;font-family:var(--f-ui)}
#stage *{box-sizing:border-box} #stage .card,#stage .card *{box-sizing:content-box}
.opn,.felt,.lay{position:absolute;inset:0}
.opn{overflow:hidden}
.opn #table{position:absolute;display:block;inset:-62px 10px 170px;padding:0;margin:0;height:auto;min-height:0;max-width:none}
.opn #print{position:absolute;left:14px;width:362px;max-width:none;transform:none;top:62px;margin:0;padding:0;display:block;height:auto}
.opn #print svg{width:100%;max-width:none;height:auto;display:block;animation:none!important;overflow:visible}
.opn #ctl{position:absolute;display:block;left:0;right:0;top:690px;bottom:0;margin:0;padding:0;isolation:isolate;max-width:none}
.hnd{position:absolute;left:92px;top:196px;width:206px;height:180px}
.slot{position:absolute;top:0;width:128px;height:180px} .s1{left:78px}
.slot .card{position:absolute;left:0;top:0;margin:0;animation:none}
.slot .card.back{width:122px;height:173px}
.bet{position:absolute;left:0;right:0;top:446px;height:80px;display:flex;justify-content:center;align-items:center}
.bet .stack{transform:scale(2)}
.rank{position:absolute;left:0;right:0;top:712px;text-align:center;color:var(--gold)}
.rank b{display:block;font:700 46px/1.1 var(--f-display);text-shadow:0 2px 3px rgba(0,0,0,.6)}
.rank span{display:flex;justify-content:center;gap:6px;margin-top:14px}
.rank span i{width:34px;height:9px;border-radius:5px;border:1.5px solid var(--gold)} .rank span i.on{background:var(--gold)}
.edge{position:absolute;left:0;right:0;height:4px;background:linear-gradient(90deg,#8a6a2e,#fbe7a4 50%,#8a6a2e)}
.star{position:absolute;width:30px;height:30px;left:-15px;top:-15px;background:#fff3c4;clip-path:polygon(50% 0,58% 42%,100% 50%,58% 58%,50% 100%,42% 58%,0 50%,42% 42%)}
#sky{background:linear-gradient(#07021a,#22074a 62%)}
#sea{background:linear-gradient(#1a0a4a,#0a0424 60%)}
#title{position:absolute;left:0;right:0;top:196px;text-align:center;font:400 71px/1.15 Lobster;color:#fff;text-shadow:0 0 6px #ff8fd0,0 0 16px #ff2fa0,0 0 34px #ff2fa0,0 0 60px rgba(200,60,255,.7)}
</style></head><body><div id="stage">
${RANKS.map(panel).join('')}<div class="edge" id="edge"></div><div id="stars" class="lay"></div>
<div id="sky" class="lay"></div><div class="t3 t4 lay" id="sink">${hand(6)}</div>
<svg class="lay" id="whale" width="390" height="844"><defs><clipPath id="above"><rect width="390" height="${WY}"/></clipPath></defs><g clip-path="url(#above)"><g id="hump"><g transform="translate(${WX} ${WY - 336 * S}) scale(${S})">${hump}</g></g></g></svg>
<div id="sea" class="lay"></div>
<svg class="lay" id="top" width="390" height="844">${defs}<defs><path id="arc" d="M 14 58 Q 190 -6 366 58"/><linearGradient id="foil" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff3c4"/><stop offset=".45" stop-color="#f4d070"/><stop offset=".55" stop-color="#b8862e"/><stop offset="1" stop-color="#f8de8c"/></linearGradient></defs>
 <g transform="translate(${WX} ${WY - 336 * S}) scale(${S})">${ripples.map(r => `<g class="rip">${r}</g>`).join('')}<g id="line"><path d="M -80 336 L 600 336" stroke="#1fe3ff" stroke-width="22" opacity=".5" filter="url(#bigglow)"/><path d="M -80 336 L 600 336" stroke="#1fe3ff" stroke-width="9" filter="url(#glow)"/><path d="M -80 336 L 600 336" stroke="#fff4fb" stroke-width="3"/></g>
 ${coins.map(c => `<g class="coin">${c.body}</g>`).join('')}${Array.from({ length: 14 }, (_, i) => `<g class="spill">${coins[i % coins.length].body}</g>`).join('')}</g></svg>
<div id="title">Vegas Whale</div></div>
<script>
const COINS = ${JSON.stringify(coins.map(({ body, ...c }) => c))}, WY = ${WY}, $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const p = (t, a, b) => Math.max(0, Math.min(1, (t - a) / (b - a))), out = x => 1 - (1 - x) ** 3, io = x => x < .5 ? 4 * x ** 3 : 1 - (2 - 2 * x) ** 3 / 2, back = x => 1 + 2.2 * (x - 1) ** 3 + 1.2 * (x - 1) ** 2;
const T0 = [0, 2.05, 2.5, 2.95, 3.4, 3.85, 4.3], WIPE = .34, same = [0, 0, 1, 0, 1, 0, 0];
const stars = Array.from({ length: 12 }, (_, i) => { const d = document.createElement('div'); d.className = 'star'; $('#stars').append(d); return d; });
function slot(el, t, fly, turn){   // a card flies from the shoe (top right), then turns over
  const f = out(p(t, fly, fly + .42)), q = p(t, turn, turn + .32), show = q >= .5, w = Math.abs(Math.cos(q * Math.PI));
  el.style.transform = 'translate(' + (1 - f) * 260 + 'px,' + (1 - f) * -330 + 'px) rotate(' + (1 - f) * 130 + 'deg) scaleX(' + Math.max(.02, w) + ')';
  el.children[0].style.visibility = show ? 'hidden' : ''; el.children[1].style.visibility = show ? '' : 'hidden';
}
window.seek = t => {
  $$('.opn').forEach((el, k) => {
    const w = k ? io(p(t, T0[k], T0[k] + WIPE)) : 1; el.style.visibility = w > 0 && t < 6.2 && (k > 5 || t < T0[k + 1] + WIPE) ? 'visible' : 'hidden';
    el.style.clipPath = same[k] ? (w > .5 ? 'none' : 'inset(100% 0 0 0)') : 'inset(' + (1 - w) * 100 + '% 0 0 0)';
    const s = el.querySelectorAll('.slot'); slot(s[0], t, .3, 1.0); slot(s[1], t, .55, 1.2);
    let lift = Math.sin(Math.PI * p(t, 1.5, 1.95)) * 16; T0.slice(1).forEach(a => lift += Math.sin(Math.PI * p(t, a, a + .4)) * 7);
    el.querySelector('.hnd').style.transform = 'translateY(' + -lift + 'px)';
    el.querySelector('.hnd').style.visibility = el.querySelector('.bet').style.visibility = k === 6 && t > 4.95 ? 'hidden' : '';   // from here the sinking copy stands in
    const b = p(t, k ? T0[k] : .02, (k ? T0[k] : .02) + .32); el.querySelector('.bet').style.transform = k ? 'scale(' + (1 + .18 * Math.sin(Math.PI * b)) + ')' : 'translateY(' + (1 - out(b)) * 420 + 'px)';
    el.querySelector('.rank b').style.transform = k ? 'scale(' + (1 + .14 * Math.sin(Math.PI * p(t, T0[k] + .05, T0[k] + .4))) + ')' : '';
  });
  let e = null; T0.forEach((a, k) => { if (k && !same[k] && t > a && t < a + WIPE) e = 1 - io(p(t, a, a + WIPE)); });
  $('#edge').style.display = e === null ? 'none' : ''; if (e !== null) $('#edge').style.top = e * 844 - 2 + 'px';
  stars.forEach((s, i) => { const a = i / 12 * 6.283 + .3, d = (i * 7 % 5) * .03, q = p(t, 1.48 + d, 2.05 + d), r = 1 + .35 * out(q);
    s.style.transform = 'translate(' + (195 + Math.cos(a) * 112 * r) + 'px,' + (280 + Math.sin(a) * 106 * r) + 'px) scale(' + Math.sin(Math.PI * q) * (1 + i % 3 * .35) + ')'; s.style.visibility = q > 0 && q < 1 ? '' : 'hidden'; });
  // the sea comes up, the felt gives way to night, the winning hand sinks
  const up = io(p(t, 4.95, 5.6)), y = 870 + (WY - 870) * up;
  $('#sky').style.opacity = p(t, 5.35, 5.95);
  const sink = $('#sink'); sink.style.visibility = t > 4.95 && t < 6.4 ? 'visible' : 'hidden';
  sink.querySelectorAll('.card.back').forEach(b => b.style.visibility = 'hidden');
  const q = p(t, 5.55, 6.25) ** 2; sink.querySelector('.hnd').style.transform = 'translateY(' + q * 460 + 'px) rotate(' + q * 14 + 'deg)'; sink.querySelector('.bet').style.transform = 'translateY(' + p(t, 5.5, 5.9) ** 2 * 240 + 'px)';
  $('#sea').style.clipPath = 'inset(' + y + 'px 0 0 0)'; $('#sea').style.visibility = $('#line').style.visibility = up > 0 ? 'visible' : 'hidden';
  $('#line').setAttribute('transform', 'translate(0 ' + (y - WY) / ${S} + ')');
  // the whale surfaces, breathing slowly after
  const r = back(p(t, 6.2, 7.0)), idle = Math.sin((t - 7) * 1.9) * 2.5 * p(t, 7, 7.6);
  $('#hump').setAttribute('transform', 'translate(0 ' + ((1 - r) * 130 + idle) + ')'); $('#whale').style.visibility = t > 6.2 ? 'visible' : 'hidden';
  $$('.rip').forEach((g, i) => { const o = out(p(t, 6.35 + i * .14, 6.9 + i * .14)); g.setAttribute('opacity', o); g.setAttribute('transform', 'translate(' + Math.sin(t * 1.6 + i * 1.7) * 7 + ' 0)'); });
  // its spout: the icon's own coins climb to their places, a few more spill over and fall back into the sea
  const bx = 186, by = 262;
  $$('.coin').forEach((g, i) => { const c = COINS[i], a = 6.85 + i * .035, f = out(p(t, a, a + .6)), bob = Math.sin(t * 2.4 + i * .9) * 3 * p(t, a + .6, a + 1.1);
    g.setAttribute('opacity', p(t, a, a + .08)); g.setAttribute('transform', 'translate(' + (bx + (c.x - bx) * f) + ' ' + (by + (c.y - by) * f + bob) + ') rotate(' + (c.r + (1 - f) * 300) + ') scale(' + c.sx + ' ' + c.sy + ')'); });
  $$('.spill').forEach((g, i) => { const a = 6.88 + i * .045, d = t - a, dir = i % 2 ? 1 : -1, vx = dir * (55 + i * 37 % 110), vy = -(470 + i * 53 % 130), x = bx + vx * d, yy = by + vy * d + 620 * d * d, on = d > 0 && yy < 336;
    g.setAttribute('visibility', on ? 'visible' : 'hidden'); if (on) g.setAttribute('transform', 'translate(' + x + ' ' + yy + ') rotate(' + dir * d * 260 + ') scale(.6 ' + (.12 + .45 * Math.abs(Math.cos(d * 7 + i))) + ')'); });
  // the sign warms up once: no strobing
  const lit = p(t, 7.35, 7.95), o = lit < .35 ? lit * 1.6 : lit < .5 ? .56 - (lit - .35) * 1.6 : .32 + (lit - .5) * 1.36;
  $('#title').style.opacity = lit ? Math.min(1, o) : 0; $('#title').style.transform = 'scale(' + (.94 + .06 * out(lit)) + ')';
};
seek(0);
</script></body></html>`;
fs.writeFileSync(work + '/opening-page.html', html);

// the sound: the game's own sounds, played on cue into a file
const CUES = [['chip', .3], ['deal', .62], ['deal', .87], ['flip', 1.16], ['flip', 1.36], ['bj', 1.5], ...[2.05, 2.5, 2.95, 3.4, 3.85, 4.3].flatMap((t, i) => [['tick', t + .08, 1 + i * 2], ['chip', t + .16]]),
  ['fly', 4.95], ['collect', 5.75], ['fly', 6.05], ['win', 6.9], ...[7.0, 7.12, 7.25, 7.4, 7.58, 7.8].map(t => ['chip', t]), ['grow', 7.4], ['cheer', 7.55]];
async function audio(b){
  const url = require('../page')(path.relative(tools, work) + '/audio-page.html', { hook: 'window.__snd = Sound;' });
  const pg = await b.newPage(); await pg.route(/fonts\./, r => r.abort()); await pg.goto(url); await pg.waitForTimeout(800); await pg.mouse.click(200, 300);
  await pg.waitForFunction(() => ['cheer', 'deal', 'flip', 'collect'].every(k => (__snd.buffers[k] || []).length), null, { timeout: 15000 });
  const b64 = await pg.evaluate(async ([cues, len]) => { const c = new OfflineAudioContext(1, len * 48000, 48000), g = c.createGain(); g.gain.setValueAtTime(.8, 0); g.gain.setValueAtTime(.8, len - .5); g.gain.linearRampToValueAtTime(0, len); g.connect(c.destination);
    for (const [n, t, step] of cues){ if (step) __snd.tickStep = step; __snd.sound(c, g, n, t); }
    const u = new Uint8Array((await c.startRendering()).getChannelData(0).buffer); let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); }, [CUES, LEN]);
  fs.writeFileSync(work + '/sound.f32', Buffer.from(b64, 'base64')); await pg.close();
}
(async () => {
  const b = await chromium.launch(), at = process.argv.slice(2).map(Number), open = async () => { const pg = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
    pg.on('pageerror', e => { console.error('page error', e.message); process.exitCode = 1; }); await pg.goto('file://' + work + '/opening-page.html');
    const ok = await pg.evaluate(async () => { await document.fonts.ready; await Promise.all(['71px Lobster', '700 20px Cinzel', '19px "Alfa Slab One"'].map(f => document.fonts.load(f))); return document.fonts.check('71px Lobster') && [...document.fonts].some(f => f.family.includes('Lobster') && f.status === 'loaded'); });
    if (!ok) throw new Error('the title lettering did not load'); return pg; };
  if (at.length){ const pg = await open(); for (const t of at){ await pg.evaluate(t => seek(t), t); await pg.screenshot({ path: (process.env.SHOTS || dir) + '/at-' + t.toFixed(2) + '.png' }); } }
  else {
    await audio(b); const N = Math.round(LEN * FPS), W = 4, tmp = work;
    await Promise.all(Array.from({ length: W }, async (_, w) => { const pg = await open(); for (let i = w; i < N; i += W){ await pg.evaluate(t => seek(t), i / FPS); await pg.screenshot({ path: tmp + '/' + String(i).padStart(4, '0') + '.jpg', type: 'jpeg', quality: 95 }); } }));
    await new Promise((ok, no) => spawn('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', FPS, '-i', tmp + '/%04d.jpg', '-f', 'f32le', '-ar', '48000', '-ac', '1', '-i', work + '/sound.f32', '-c:v', 'libx264', '-crf', '20', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', dir + '/opening.mp4'], { stdio: 'inherit' }).on('exit', c => c ? no(new Error('ffmpeg ' + c)) : ok()));
    console.log('made', dir + '/opening.mp4');
  }
  await b.close();
})();
