// Draws the home-screen icon at the three sizes iPhone and browsers ask for:
// Las Vegas neon: a hot-pink neon whale's back, low in the water with its head forward (Mike, 2026-12-11), over an electric-blue neon waterline on a midnight sky,
// with a sky-filling fountain of big gold coins (Mike, 2026-12-11: "Make the coin spray bigger to fill the sky"), some tumbling, shooting out of its spout.
const { chromium } = require('playwright');
const path = require('path');
const root = path.resolve(__dirname, '..');
const svg = `<svg width="512" height="512" viewBox="0 0 512 512" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <filter id="glow" filterUnits="userSpaceOnUse" x="-80" y="-80" width="672" height="672"><feGaussianBlur stdDeviation="5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
    <filter id="bigglow" filterUnits="userSpaceOnUse" x="-40" y="-40" width="592" height="592"><feGaussianBlur stdDeviation="16"/></filter>
    <radialGradient id="gold" cx=".38" cy=".35" r=".75"><stop offset="0" stop-color="#fff0a8"/><stop offset=".45" stop-color="#f6c435"/><stop offset="1" stop-color="#c98a0c"/></radialGradient>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#07021a"/><stop offset="1" stop-color="#22074a"/></linearGradient>
    <linearGradient id="sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1a0a4a"/><stop offset="1" stop-color="#0a0424"/></linearGradient>
  </defs>
  <rect width="512" height="512" fill="url(#sky)"/>
  <rect y="336" width="512" height="176" fill="url(#sea)"/>
  <!-- neon reflection of the hump in the water -->
  <path d="M 120 358 L 392 358" stroke="#ff2fa0" stroke-width="5" opacity=".35" filter="url(#glow)" stroke-dasharray="26 18"/>
  <path d="M 150 382 L 360 382" stroke="#ff2fa0" stroke-width="4" opacity=".22" filter="url(#glow)" stroke-dasharray="18 22"/>
  <path d="M -10 336 L 522 336" fill="none" stroke="#1fe3ff" stroke-width="23.400000000000002" stroke-linecap="round" opacity=".55" filter="url(#bigglow)"/>
  <path d="M -10 336 L 522 336" fill="none" stroke="#1fe3ff" stroke-width="9" stroke-linecap="round" filter="url(#glow)"/>
  <path d="M -10 336 L 522 336" fill="none" stroke="#fff4fb" stroke-width="3.06" stroke-linecap="round"/>
  <path d="M 84 336 C 96 256, 214 250, 440 336" fill="none" stroke="#ff2fa0" stroke-width="57.2" stroke-linecap="round" opacity=".55" filter="url(#bigglow)"/>
  <path d="M 84 336 C 96 256, 214 250, 440 336" fill="none" stroke="#ff2fa0" stroke-width="22" stroke-linecap="round" filter="url(#glow)"/>
  <path d="M 84 336 C 96 256, 214 250, 440 336" fill="none" stroke="#fff4fb" stroke-width="7.48" stroke-linecap="round"/>
<g transform="translate(185.8 237.7) rotate(-30) scale(1 1)">
  <circle r="26" fill="#ffc83a" opacity=".85" filter="url(#glow)"/>
  <circle r="24" fill="url(#gold)" stroke="#8a5a06" stroke-width="2"/>
  <circle r="16.3" fill="none" stroke="#b07a12" stroke-width="1.6"/>
  <ellipse cx="-7.2" cy="-8.4" rx="7.7" ry="3.8" fill="#fff6c8" opacity=".85" transform="rotate(-30 -7.2 -8.4)"/></g><g transform="translate(242.9 129.9) rotate(7) scale(1 0.6)">
  <circle r="35" fill="#ffc83a" opacity=".85" filter="url(#glow)"/>
  <circle r="33" fill="url(#gold)" stroke="#8a5a06" stroke-width="2"/>
  <circle r="22.4" fill="none" stroke="#b07a12" stroke-width="1.6"/>
  <ellipse cx="-9.9" cy="-11.5" rx="10.6" ry="5.3" fill="#fff6c8" opacity=".85" transform="rotate(-30 -9.9 -11.5)"/></g><g transform="translate(198.2 63.9) rotate(-16) scale(1 1)">
  <circle r="38" fill="#ffc83a" opacity=".85" filter="url(#glow)"/>
  <circle r="36" fill="url(#gold)" stroke="#8a5a06" stroke-width="2"/>
  <circle r="24.5" fill="none" stroke="#b07a12" stroke-width="1.6"/>
  <ellipse cx="-10.8" cy="-12.6" rx="11.5" ry="5.8" fill="#fff6c8" opacity=".85" transform="rotate(-30 -10.8 -12.6)"/></g><g transform="translate(139.3 60.0) rotate(21) scale(1 0.55)">
  <circle r="36" fill="#ffc83a" opacity=".85" filter="url(#glow)"/>
  <circle r="34" fill="url(#gold)" stroke="#8a5a06" stroke-width="2"/>
  <circle r="23.1" fill="none" stroke="#b07a12" stroke-width="1.6"/>
  <ellipse cx="-10.2" cy="-11.9" rx="10.9" ry="5.4" fill="#fff6c8" opacity=".85" transform="rotate(-30 -10.2 -11.9)"/></g><g transform="translate(94.5 129.9) rotate(-2) scale(1 1)">
  <circle r="35" fill="#ffc83a" opacity=".85" filter="url(#glow)"/>
  <circle r="33" fill="url(#gold)" stroke="#8a5a06" stroke-width="2"/>
  <circle r="22.4" fill="none" stroke="#b07a12" stroke-width="1.6"/>
  <ellipse cx="-9.9" cy="-11.5" rx="10.6" ry="5.3" fill="#fff6c8" opacity=".85" transform="rotate(-30 -9.9 -11.5)"/></g><g transform="translate(297.1 71.6) rotate(-25) scale(1 0.7)">
  <circle r="38" fill="#ffc83a" opacity=".85" filter="url(#glow)"/>
  <circle r="36" fill="url(#gold)" stroke="#8a5a06" stroke-width="2"/>
  <circle r="24.5" fill="none" stroke="#b07a12" stroke-width="1.6"/>
  <ellipse cx="-10.8" cy="-12.6" rx="11.5" ry="5.8" fill="#fff6c8" opacity=".85" transform="rotate(-30 -10.8 -12.6)"/></g><g transform="translate(356.0 52.2) rotate(12) scale(1 1)">
  <circle r="36" fill="#ffc83a" opacity=".85" filter="url(#glow)"/>
  <circle r="34" fill="url(#gold)" stroke="#8a5a06" stroke-width="2"/>
  <circle r="23.1" fill="none" stroke="#b07a12" stroke-width="1.6"/>
  <ellipse cx="-10.2" cy="-11.9" rx="10.9" ry="5.4" fill="#fff6c8" opacity=".85" transform="rotate(-30 -10.2 -11.9)"/></g><g transform="translate(407.8 110.5) rotate(-11) scale(1 0.5)">
  <circle r="35" fill="#ffc83a" opacity=".85" filter="url(#glow)"/>
  <circle r="33" fill="url(#gold)" stroke="#8a5a06" stroke-width="2"/>
  <circle r="22.4" fill="none" stroke="#b07a12" stroke-width="1.6"/>
  <ellipse cx="-9.9" cy="-11.5" rx="10.6" ry="5.3" fill="#fff6c8" opacity=".85" transform="rotate(-30 -9.9 -11.5)"/></g><g transform="translate(436.0 192.1) rotate(26) scale(1 1)">
  <circle r="30" fill="#ffc83a" opacity=".85" filter="url(#glow)"/>
  <circle r="28" fill="url(#gold)" stroke="#8a5a06" stroke-width="2"/>
  <circle r="19.0" fill="none" stroke="#b07a12" stroke-width="1.6"/>
  <ellipse cx="-8.4" cy="-9.8" rx="9.0" ry="4.5" fill="#fff6c8" opacity=".85" transform="rotate(-30 -8.4 -9.8)"/></g><g transform="translate(78.0 211.5) rotate(3) scale(1 0.7)">
  <circle r="30" fill="#ffc83a" opacity=".85" filter="url(#glow)"/>
  <circle r="28" fill="url(#gold)" stroke="#8a5a06" stroke-width="2"/>
  <circle r="19.0" fill="none" stroke="#b07a12" stroke-width="1.6"/>
  <ellipse cx="-8.4" cy="-9.8" rx="9.0" ry="4.5" fill="#fff6c8" opacity=".85" transform="rotate(-30 -8.4 -9.8)"/></g><g transform="translate(214.0 171.6) rotate(18) scale(1 0.6)">
  <circle r="24" fill="#ffc83a" opacity=".85" filter="url(#glow)"/>
  <circle r="22" fill="url(#gold)" stroke="#8a5a06" stroke-width="2"/>
  <circle r="15.0" fill="none" stroke="#b07a12" stroke-width="1.6"/>
  <ellipse cx="-6.6" cy="-7.7" rx="7.0" ry="3.5" fill="#fff6c8" opacity=".85" transform="rotate(-30 -6.6 -7.7)"/></g><g transform="translate(160.0 180.5) rotate(-22) scale(1 1)">
  <circle r="22" fill="#ffc83a" opacity=".85" filter="url(#glow)"/>
  <circle r="20" fill="url(#gold)" stroke="#8a5a06" stroke-width="2"/>
  <circle r="13.6" fill="none" stroke="#b07a12" stroke-width="1.6"/>
  <ellipse cx="-6.0" cy="-7.0" rx="6.4" ry="3.2" fill="#fff6c8" opacity=".85" transform="rotate(-30 -6.0 -7.0)"/></g><g transform="translate(262.0 191.6) rotate(-8) scale(1 0.55)">
  <circle r="22" fill="#ffc83a" opacity=".85" filter="url(#glow)"/>
  <circle r="20" fill="url(#gold)" stroke="#8a5a06" stroke-width="2"/>
  <circle r="13.6" fill="none" stroke="#b07a12" stroke-width="1.6"/>
  <ellipse cx="-6.0" cy="-7.0" rx="6.4" ry="3.2" fill="#fff6c8" opacity=".85" transform="rotate(-30 -6.0 -7.0)"/></g>
  
</svg>`;
(async () => {
  const b = await chromium.launch();
  for (const size of [512, 192, 180]) {
    const p = await b.newPage({ viewport: { width: 512, height: 512 }, deviceScaleFactor: size / 512 });
    await p.setContent('<body style="margin:0;background:#000">' + svg + '</body>');
    await p.locator('svg').screenshot({ path: path.join(root, `icon-${size}.png`) });
    await p.close();
  }
  await b.close();
})();
