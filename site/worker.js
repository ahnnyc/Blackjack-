// playvegaswhale.com (Mike, 2026-12-28: "Can we rename the URL?"). A Cloudflare Worker that shows the game under its own
// address. The files still live on GitHub, so putting a change live works as before. FROM is where they are, with no / at
// the end. It keeps nothing and passes on nothing about the player: no cookies, no address they came from.
const TYPES = { html:'text/html; charset=utf-8', js:'text/javascript; charset=utf-8', json:'application/json', webmanifest:'application/manifest+json', png:'image/png', jpg:'image/jpeg', webp:'image/webp', svg:'image/svg+xml', mp4:'video/mp4', webm:'video/webm', css:'text/css; charset=utf-8' };
export default {
  async fetch(req, env){
    const url = new URL(req.url);
    // one address only: a phone would keep a second saved game under www. or http
    if (url.hostname.startsWith('www.') || url.protocol === 'http:'){ url.hostname = url.hostname.replace(/^www\./, ''); url.protocol = 'https:'; return Response.redirect(url.href, 301); }
    // the old address asks this before sending anyone here (move.js)
    if (url.pathname === '/here') return new Response('{"here":"vegas-whale"}', { headers: { 'content-type':'application/json', 'access-control-allow-origin':'*', 'cache-control':'no-store' } });
    if (req.method !== 'GET' && req.method !== 'HEAD') return new Response('Not here', { status: 405 });
    let path = url.pathname;
    const last = path.slice(path.lastIndexOf('/') + 1);
    if (last && !last.includes('.')){ url.pathname += '/'; return Response.redirect(url.href, 301); }   // /install is /install/
    if (!last) path += 'index.html';
    const ask = new Headers();
    for (const h of ['range', 'if-range', 'if-none-match', 'if-modified-since']) if (req.headers.get(h)) ask.set(h, req.headers.get(h));   // phones ask for the videos in pieces
    const res = await fetch(env.FROM + path + (url.searchParams.has('fresh') ? '?fresh=' + Date.now() : ''), { method: req.method, headers: ask, redirect: 'manual' });
    if (![200, 206, 304, 416].includes(res.status)) return new Response('Not here', { status: res.status === 404 ? 404 : 502, headers: { 'content-type':'text/plain' } });
    const head = new Headers();
    for (const h of ['etag', 'last-modified', 'cache-control', 'content-range', 'accept-ranges']) if (res.headers.get(h)) head.set(h, res.headers.get(h));
    if (!res.headers.get('content-encoding') && res.headers.get('content-length')) head.set('content-length', res.headers.get('content-length'));
    head.set('cache-control', (head.get('cache-control') || 'max-age=600') + ', no-transform');   // or Cloudflare adds its visitor counter to the page
    head.set('content-type', TYPES[path.slice(path.lastIndexOf('.') + 1)] || 'application/octet-stream');
    return new Response(res.status === 304 ? null : res.body, { status: res.status, headers: head });
  }
};
