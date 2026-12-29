// The email list for the high-roller rooms (Mike, 2026-12-28). A Cloudflare Worker with its own D1 database, bound as DB
// (schema.sql), apart from the leaderboard's. LIMIT is Cloudflare's rate limiter: a few tries a minute from one connection.
// One address, POST only, the body is JSON sent as plain text:  { email }  to sign up, or  { reached }  to count a phone or browser
// that got to Swordfish (a random number it made for this, so one that sends twice counts once).
// It only ever takes an address in. Nothing here reads the list back, and it never says whether an address was already on it.
const MAX = 20000;
const HOMES = ['https://ahnnyc.github.io', 'https://playvegaswhale.com', 'https://www.playvegaswhale.com'];
const HEAD = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'content-type', 'cache-control': 'no-store', 'content-type': 'application/json; charset=utf-8' };
const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: HEAD });
const goodEmail = t => t.length <= 254 && /^[^\s@<>"(),;:\\[\]]{1,64}@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(t);

export default {
  async fetch(req, env){
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: HEAD });
    if (req.method !== 'POST') return reply({ error: 'post only' }, 405);
    let b; try { const t = await req.text(); if (t.length > 1000) return reply({ error: 'too long' }, 413); b = JSON.parse(t); } catch (e) { return reply({ error: 'bad request' }, 400); }
    if (b && b.reached !== undefined){
      if (typeof b.reached !== 'string' || !/^[0-9a-f]{32}$/.test(b.reached)) return reply({ error: 'reached' }, 400);
      try {
        // its own allowance, so being counted never uses up a try at signing up
        if (env.LIMIT && !(await env.LIMIT.limit({ key: 'reached ' + (req.headers.get('cf-connecting-ip') || 'none') })).success) return reply({ error: 'slow down' }, 429);
        if ((await env.DB.prepare('SELECT COUNT(*) AS c FROM reached').first()).c >= MAX) return reply({ error: 'full' }, 503);
        await env.DB.prepare('INSERT INTO reached (id, at, test) VALUES (?1, ?2, ?3) ON CONFLICT (id) DO NOTHING').bind(b.reached, Date.now(), HOMES.includes(req.headers.get('origin')) ? 0 : 1).run();
        return reply({ ok: true });
      } catch (e) { return reply({ error: 'server' }, 500); }
    }
    const email = b && typeof b.email === 'string' ? b.email.trim().toLowerCase() : '';
    if (!goodEmail(email)) return reply({ error: 'email' }, 400);
    try {
      if (env.LIMIT && !(await env.LIMIT.limit({ key: req.headers.get('cf-connecting-ip') || 'none' })).success) return reply({ error: 'slow down' }, 429);
      const test = HOMES.includes(req.headers.get('origin')) ? 0 : 1;
      if ((await env.DB.prepare('SELECT COUNT(*) AS c FROM signups').first()).c >= MAX) return reply({ error: 'full' }, 503);
      // signing up in the real game after trying a preview makes it a real one
      await env.DB.prepare('INSERT INTO signups (email, at, test) VALUES (?1, ?2, ?3) ON CONFLICT (email) DO UPDATE SET test = MIN(test, ?3)').bind(email, Date.now(), test).run();
      return reply({ ok: true });
    } catch (e) { return reply({ error: 'server' }, 500); }
  }
};
