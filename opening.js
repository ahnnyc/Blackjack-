// The key features video at the opening (Mike, 2026-12-27: "Add the key features video to the game opening").
// Plays once on each phone, the first time the game is opened, with Skip always on screen; then the table, as before.
// Phones only let a video start by itself with the sound off, so it starts silent and "Unmute" is beside Skip.
// It never holds the game up: with no connection, or if the video can't load or play, the game opens as usual and the
// video gets another try next time. Behind the password screen it waits for the password. After an update that reloads
// the game while you're playing, it waits for the next opening.
// Not shown on this computer (localhost), so the checks in tools/ open the game as before; opening-test.js uses 127.0.0.1.
(function () {
  var SRC = 'tools/tour/key-features.mp4', SEEN = 'vw-opening-seen', GIVE_UP_MS = 10000;
  if (location.hostname === 'localhost' || !/^https?:$/.test(location.protocol) || navigator.onLine === false) return;
  try { if (localStorage.getItem(SEEN) || sessionStorage.getItem('vw-updated') === '1') return; } catch (e) { return; }
  var root = document.documentElement;

  function show() {
    var css = document.createElement('style');
    css.textContent =
      'body>*:not(#vw-opening){visibility:hidden!important}' +
      '#vw-opening{position:fixed;inset:0;z-index:2147483000;display:flex;flex-direction:column;background:#07021a;color:#f6f1ff;' +
        'padding:env(safe-area-inset-top,0px) 0 calc(env(safe-area-inset-bottom,0px) + 10px);' +
        'font:700 19px/1.2 "IBM Plex Sans Condensed",system-ui,-apple-system,"Segoe UI",sans-serif}' +
      '#vw-opening .pic{position:relative;flex:1;min-height:0}' +
      '#vw-opening video{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;background:#07021a}' +
      '#vw-opening .msg{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:20px}' +
      '#vw-opening .btns{display:flex;flex:none;gap:12px;width:100%;max-width:440px;margin:0 auto;box-sizing:border-box;padding:10px 14px 0}' +
      '#vw-opening button{flex:1;min-width:0;padding:0 4px;white-space:nowrap;min-height:54px;border-radius:14px;border:2px solid #f4d070;background:#07021a;color:#f6f1ff;font:inherit;cursor:pointer;touch-action:manipulation}' +
      '#vw-opening .skip,#vw-opening .play{background:#f4d070;color:#1a0b2e}' +
      '#vw-opening .play{position:absolute;left:50%;top:50%;width:200px;margin:-32px 0 0 -100px;min-height:64px;font-size:22px}' +
      '#vw-opening button:focus-visible{outline:3px solid #fff;outline-offset:2px}';
    var box = document.createElement('div');
    box.id = 'vw-opening';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', 'How Vegas Whale works, a one-minute video');
    box.innerHTML =
      '<div class="pic"><div class="msg" role="status">Loading…</div><video playsinline muted preload="auto"></video>' +
      '<button type="button" class="play" hidden>▶ Play video</button></div>' +
      '<div class="btns"><button type="button" class="sound">Unmute</button><button type="button" class="skip">Skip</button></div>';
    document.head.appendChild(css);
    document.body.appendChild(box);
    var q = function (s) { return box.querySelector(s); };
    var v = q('video'), play = q('.play'), sound = q('.sound'), msg = q('.msg'), done = false, started = false;
    var seen = function () { try { localStorage.setItem(SEEN, '1'); } catch (e) {} };

    function close() {
      if (done) return;
      done = true;
      clearTimeout(giveUp);
      removeEventListener('keydown', key);
      document.removeEventListener('visibilitychange', vis);
      v.pause(); v.removeAttribute('src'); v.load();   // stops the rest downloading
      box.remove(); css.remove();
      dispatchEvent(new Event('resize'));
    }
    function key(e) { if (e.key === 'Escape') { seen(); close(); } }
    function vis() { if (document.visibilityState === 'hidden') v.pause(); else if (started && !v.ended) go(); }
    function go() {
      play.hidden = true;
      var r = v.play();
      if (r) r.catch(function (e) {   // a phone saving battery won't start it by itself: ask for a tap
        if (!done && e && e.name === 'NotAllowedError') { clearTimeout(giveUp); msg.hidden = true; play.hidden = false; }
      });
    }
    var giveUp = setTimeout(close, GIVE_UP_MS);
    v.muted = true;
    v.addEventListener('playing', function () { started = true; clearTimeout(giveUp); msg.hidden = true; play.hidden = true; seen(); });
    v.addEventListener('ended', close);
    v.addEventListener('error', close);
    sound.addEventListener('click', function () {
      v.muted = !v.muted;
      sound.textContent = v.muted ? 'Unmute' : 'Mute';
      if (v.paused) go();
    });
    q('.skip').addEventListener('click', function () { seen(); close(); });
    play.addEventListener('click', go);
    addEventListener('keydown', key);
    document.addEventListener('visibilitychange', vis);
    v.src = SRC;
    go();
  }

  function ready() {
    if (!root.classList.contains('vw-locked')) return show();
    var mo = new MutationObserver(function () { if (!root.classList.contains('vw-locked')) { mo.disconnect(); show(); } });
    mo.observe(root, { attributes: true, attributeFilter: ['class'] });
  }
  if (document.body) ready(); else document.addEventListener('DOMContentLoaded', ready);
})();
