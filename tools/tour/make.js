// Part 2 of the feature video: puts the captions, the circle and the taps over the recorded scenes, opens with the whale and
// title from tools/opening, adds the game's own sounds, and joins it all. Waits between captions play half as fast again.
// Usage: node tools/tour/record.js <work>; node tools/tour/make.js <work> pictures <0..n> (any number at once); node tools/tour/make.js <work> join
//        add the word short at the end of each for the short version (scenes s_...), in its own work folder
//        node tools/tour/make.js <work> check   one picture per caption, for looking over
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const work = path.resolve(process.argv[2]), SHORT = process.argv.includes('short'), mode = process.argv[3], part = +process.argv[4] || 0, PARTS = 4, FPS = 30, FAST = 1.5;
const ORDER = SHORT ? ['s_goal', 's_bar', 's_count', 's_whale'] : ['bet', 'advice', 'insurance', 'count', 'rank', 'tables', 'card', 'offer', 'day', 'people', 'credit', 'broke', 'menu'];
const LOW = ['Rules', 'Record', 'Your history', 'Settings', 'Five tables', 'Casino credit', 'Seven prestige levels', 'Your goal: become a Whale', 'Game over'];   // these captions sit at the bottom, clear of what they explain
const INTRO = { from: 6.1, len: 5.1, still: 3.3 }, OUT = 3.4;
const SC = ORDER.map(n => JSON.parse(fs.readFileSync(work + '/' + n + '.json')));
// each scene's clock: real time inside a caption or a tap, faster in between
for (const s of SC){ const slow = [...s.cues.map(c => [c.a, c.b]), ...s.taps.map(t => [t.t - .4, t.t + .3])]; s.map = [[0, 0]]; let v = 0;
  for (let t = 0; t < s.len; t += .02){ v += .02 / (slow.some(([a, b]) => t >= a && t <= b) ? 1 : FAST); s.map.push([t + .02, v]); } s.dur = v;
  s.toV = t => s.map[Math.max(0, Math.min(s.map.length - 1, Math.round(t / .02)))][1]; s.toT = x => { let a = 0, b = s.map.length - 1; while (a < b){ const m = (a + b) >> 1; s.map[m][1] < x ? a = m + 1 : b = m; } return s.map[a][0]; }; }
let at = INTRO.len; for (const s of SC){ s.at = at; at += s.dur; } const TOTAL = at + OUT, N = Math.round(TOTAL * FPS);
const page = `<!doctype html><meta charset="utf8"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bodoni+Moda:opsz,wght@6..96,700&family=IBM+Plex+Sans+Condensed:wght@600;700&display=swap"><style>
body{margin:0;background:#07021a;overflow:hidden;font-family:"IBM Plex Sans Condensed",sans-serif} #im{position:absolute;inset:0;width:780px;height:1688px}
#ring{position:absolute;box-sizing:border-box;border:6px solid #fff;border-radius:30px;box-shadow:0 0 0 5px #111,0 0 0 3000px rgba(0,0,0,.58)}
#cap{position:absolute;left:36px;width:708px;box-sizing:border-box;padding:24px 34px 28px;background:#fffaf0;color:#1a1410;border:5px solid #d9b45a;border-radius:30px;box-shadow:0 14px 40px rgba(0,0,0,.65)}
#cap b{display:block;font-size:52px;line-height:1.15} #cap span{display:block;font-weight:600;font-size:43px;line-height:1.24;margin-top:6px}
#tap{position:absolute;width:100px;height:100px;margin:-50px;border-radius:50%;background:rgba(255,255,255,.55);border:6px solid #fff;outline:4px solid #111;box-sizing:border-box}
#say{position:absolute;left:0;right:0;top:1395px;text-align:center;color:#fff;font-weight:700;font-size:56px;line-height:1.3;text-shadow:0 2px 8px #000}
#dark{position:absolute;inset:0;background:#07021a}</style><img id="im"><div id="ring"></div><div id="cap"><b></b><span></span></div><div id="tap"></div><div id="say"></div><div id="dark"></div><script>
const $ = i => document.getElementById(i); let src = '';
window.draw = async o => { if (o.src !== src){ src = o.src; $('im').src = src; await $('im').decode(); }
  for (const i of ['ring', 'cap', 'tap']) $(i).style.display = o[i] ? '' : 'none'; $('say').innerHTML = o.say || ''; $('say').style.opacity = o.sayO ?? 1; $('dark').style.opacity = o.dark || 0;
  if (o.ring){ const [x, y, w, h] = o.ring.r, g = 7, L = Math.max(5, x * 2 - g), T = Math.max(5, y * 2 - g), R = Math.min(775, (x + w) * 2 + g), B = Math.min(1683, (y + h) * 2 + g); Object.assign($('ring').style, { left: L + 'px', top: T + 'px', width: R - L + 'px', height: B - T + 'px', opacity: o.ring.o }); }
  if (o.cap){ $('cap').children[0].textContent = o.cap.title; $('cap').children[1].textContent = o.cap.text; const H = $('cap').offsetHeight; let y = 36; if (o.cap.low) y = 1688 - H - 36; else if (o.cap.r){ const [, a, , h] = o.cap.r; y = a * 2 + h > 844 ? Math.max(20, a * 2 - H - 34) : (a + h) * 2 + 34; } $('cap').style.top = y + (1 - o.cap.o) * 24 + 'px'; $('cap').style.opacity = o.cap.o; }
  if (o.tap){ $('tap').style.left = o.tap.x * 2 + 'px'; $('tap').style.top = o.tap.y * 2 + 'px'; $('tap').style.transform = 'scale(' + o.tap.s + ')'; $('tap').style.opacity = o.tap.o; } };
</script>`;
const r2 = x => Math.round(x * 100) / 100, cl = x => Math.max(0, Math.min(1, x));
function at_(v){   // what is on screen at second v of the finished video
  if (v < INTRO.len) return { src: 'file://' + work + '/intro/' + String(Math.min(Math.floor(v * FPS) + 1, Math.round(INTRO.still * FPS))).padStart(3, '0') + '.jpg', say: SHORT ? 'Can you become a Whale?' : 'How to play', sayO: r2(cl((v - 2.2) / .4)), dark: r2(Math.max(cl(1 - v / .3), cl((v - INTRO.len + .25) / .25))) };
  if (v >= at) return { src: 'file://' + work + '/intro/' + String(Math.round(INTRO.still * FPS)).padStart(3, '0') + '.jpg', say: 'Start as a Guppy.<br>Become a ' + (SHORT ? '' : 'Super ') + 'Whale.', dark: r2(Math.max(cl(1 - (v - at) / .25), cl((v - TOTAL + .4) / .4))) };
  const s = SC.filter(x => x.at <= v).pop(), x = v - s.at, t = s.toT(x), o = { dark: r2(Math.max(cl(1 - x / .2), cl((x - s.dur + .2) / .2))) };
  const f = s.frames.filter(q => q[0] <= t).pop() || s.frames[0]; o.src = 'file://' + work + '/' + s.name + '/' + f[1];
  const c = s.cues.find(q => t >= q.a && t <= q.b); if (c){ const k = r2(cl(Math.min((t - c.a) / .2, (c.b - t) / .15))); o.cap = { title: c.title, text: c.text, r: c.r, low: LOW.includes(c.title), o: k }; if (c.r) o.ring = { r: c.r, o: k }; }
  const p = s.taps.find(q => t > q.t - .35 && t < q.t + .25); if (p) o.tap = { x: p.x, y: p.y, s: r2(t < p.t ? 1.5 - .7 * cl((t - p.t + .35) / .35) : .8 + (t - p.t) * 1.6), o: r2(t < p.t ? cl((t - p.t + .35) / .12) : 1 - (t - p.t) / .25) };
  return o;
}
async function open(b){ const p = await b.newPage({ viewport: { width: 780, height: 1688 } }); fs.writeFileSync(work + '/compose-' + mode + part + '.html', page); await p.goto('file://' + work + '/compose-' + mode + part + '.html'); await p.evaluate(() => Promise.all(['600 40px "IBM Plex Sans Condensed"', '700 40px "IBM Plex Sans Condensed"'].map(f => document.fonts.load(f)))); return p; }
(async () => {
  fs.mkdirSync(work + '/intro', { recursive: true }); fs.mkdirSync(work + '/out', { recursive: true });
  if (mode === 'intro') return execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', INTRO.from, '-i', __dirname + '/../opening/opening.mp4', '-r', FPS, '-t', INTRO.still + .1, '-q:v', 2, work + '/intro/%03d.jpg'], { stdio: 'inherit' });
  if (mode === 'join'){
    for (let i = 0; i < N; i++) if (!fs.existsSync(work + '/out/' + String(i).padStart(5, '0') + '.jpg')) throw new Error('picture ' + i + ' of ' + N + ' is missing');
    const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), g = await b.newPage(); await g.goto('file://' + work + '/tour-game.html'); await g.waitForTimeout(1000); await g.mouse.click(200, 300); await g.evaluate('window.__snd = __bj.Sound'); await g.waitForFunction(() => ['cheer', 'aww', 'deal', 'flip', 'collect', 'shuffle'].every(k => (__snd.buffers[k] || []).length));
    const cues = [['fly', .1], ['win', .8], ...[.9, 1.02, 1.15, 1.3, 1.48, 1.7].map(t => ['chip', t]), ['grow', 1.3], ...SC.flatMap(s => s.sounds.filter(q => q[1] < s.len).map(([n, t]) => [n, s.at + s.toV(t)])), ['win', at + .2]];
    const b64 = await g.evaluate(async ([cues, len]) => { const c = new OfflineAudioContext(1, Math.ceil(len * 48000), 48000), v = c.createGain(); v.gain.value = .8; v.connect(c.destination); for (const [n, t] of cues) __snd.sound(c, v, n, t); const u = new Uint8Array((await c.startRendering()).getChannelData(0).buffer); let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); }, [cues, TOTAL]);
    fs.writeFileSync(work + '/sound.f32', Buffer.from(b64, 'base64')); await b.close();
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', FPS, '-i', work + '/out/%05d.jpg', '-f', 'f32le', '-ar', '48000', '-ac', '1', '-i', work + '/sound.f32', '-c:v', 'libx264', '-crf', '22', '-preset', 'fast', '-vf', 'scale=out_range=tv', '-color_range', 'tv', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', __dirname + (SHORT ? '/key-features.mp4' : '/how-to-play.mp4')], { stdio: 'inherit' });
    return console.log('made', SHORT ? 'key-features.mp4,' : 'how-to-play.mp4,', Math.floor(TOTAL / 60) + ':' + String(Math.round(TOTAL % 60)).padStart(2, '0'), cues.length, 'sounds');
  }
  const b = await chromium.launch(), p = await open(b);
  if (mode === 'check'){ fs.mkdirSync(work + '/check', { recursive: true }); let i = 0; for (const v of [3.5, ...SC.flatMap(s => s.cues.map(c => s.at + s.toV((c.a + c.b) / 2))), at + 1.5]){ await p.evaluate(o => draw(o), at_(v)); await p.screenshot({ path: work + '/check/' + String(i++).padStart(2, '0') + '.jpg', type: 'jpeg', quality: 85 }); } console.log(i, 'pictures, video is', TOTAL.toFixed(0), 'seconds'); }
  else { let last = '', prev; const a = Math.floor(N * part / PARTS), z = Math.floor(N * (part + 1) / PARTS); for (let i = a; i < z; i++){ const o = at_(i / FPS), key = JSON.stringify(o), file = work + '/out/' + String(i).padStart(5, '0') + '.jpg'; if (key === last) fs.copyFileSync(prev, file); else { await p.evaluate(o => draw(o), o); await p.screenshot({ path: file, type: 'jpeg', quality: 92 }); } last = key; prev = file; } console.log('part', part, 'done,', z - a, 'pictures'); }
  await b.close();
})();
