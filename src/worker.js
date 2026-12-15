// プレゼント交換くじ：API と、参加者ページのリンクプレビュー（OGP）
// データは Cloudflare KV（binding: EVENTS）に 60 日間だけ保存する。

const TTL = 60 * 24 * 60 * 60;
const LIMIT = { title: 30, budget: 20, date: 20, name: 16, minMembers: 3, maxMembers: 30 };
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';

function randomId(len) {
  const bytes = crypto.getRandomValues(new Uint8Array(len));
  let s = '';
  for (const b of bytes) s += ALPHABET[b % ALPHABET.length];
  return s;
}

// 全員を1つの輪にする並べ方：自分を引くことがなく、2人だけで交換し合うこともない
function drawCycle(n) {
  const order = Array.from({ length: n }, (_, i) => i);
  const rnd = crypto.getRandomValues(new Uint32Array(n));
  for (let i = n - 1; i > 0; i--) {
    const j = rnd[i] % (i + 1);
    [order[i], order[j]] = [order[j], order[i]];
  }
  const target = new Array(n);
  for (let i = 0; i < n; i++) target[order[i]] = order[(i + 1) % n];
  return target;
}

const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status,
  headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
});
const fail = (msg, status = 400) => json({ error: msg }, status);

function cleanText(v, max) {
  if (typeof v !== 'string') return '';
  return Array.from(v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim()).slice(0, max).join('');
}

function sameKey(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function loadEvent(env, id) {
  if (!/^[A-Za-z0-9]{10}$/.test(id || '')) return null;
  return env.EVENTS.get(`ev:${id}`, 'json');
}
const saveEvent = (env, id, ev) => env.EVENTS.put(`ev:${id}`, JSON.stringify(ev), { expirationTtl: TTL });

async function createEvent(request, env) {
  let body;
  try { body = await request.json(); } catch { return fail('リクエストの形式が正しくありません'); }
  const title = cleanText(body.title, LIMIT.title) || 'プレゼント交換会';
  const budget = cleanText(body.budget, LIMIT.budget);
  const date = cleanText(body.date, LIMIT.date);
  const names = Array.isArray(body.members) ? body.members.map((m) => cleanText(m, LIMIT.name)).filter(Boolean) : [];
  if (names.length < LIMIT.minMembers) return fail(`参加者は${LIMIT.minMembers}人以上にしてね`);
  if (names.length > LIMIT.maxMembers) return fail(`参加者は${LIMIT.maxMembers}人までです`);
  if (new Set(names).size !== names.length) return fail('同じ名前の人がいます。区別できるように変えてね');

  const id = randomId(10);
  const adminKey = randomId(20);
  const target = drawCycle(names.length);
  const ev = {
    v: 1, title, budget, date, createdAt: Date.now(), adminKey,
    members: names.map((name, i) => ({ name, token: randomId(16), target: target[i], openedAt: null })),
  };
  await saveEvent(env, id, ev);
  return json({ id, adminKey });
}

async function adminView(env, id, key) {
  const ev = await loadEvent(env, id);
  if (!ev || !sameKey(ev.adminKey, key)) return fail('くじが見つかりません', 404);
  return json({
    title: ev.title, budget: ev.budget, date: ev.date, createdAt: ev.createdAt,
    members: ev.members.map((m) => ({ name: m.name, token: m.token, opened: !!m.openedAt })),
  });
}

function findMember(ev, token) {
  return ev ? ev.members.find((m) => sameKey(m.token, token)) : null;
}

async function memberView(env, id, token) {
  const ev = await loadEvent(env, id);
  const me = findMember(ev, token);
  if (!me) return fail('くじが見つかりません', 404);
  return json({
    title: ev.title, budget: ev.budget, date: ev.date,
    name: me.name, target: ev.members[me.target].name, opened: !!me.openedAt,
    names: ev.members.map((m) => m.name),
  });
}

async function markOpened(env, id, token) {
  const ev = await loadEvent(env, id);
  const me = findMember(ev, token);
  if (!me) return fail('くじが見つかりません', 404);
  if (!me.openedAt) {
    me.openedAt = Date.now();
    await saveEvent(env, id, ev);
  }
  return json({ ok: true });
}

async function memberPage(request, env, id, token) {
  const url = new URL(request.url);
  const page = await env.ASSETS.fetch(new URL('/member', url).toString());
  const ev = await loadEvent(env, id).catch(() => null);
  const me = findMember(ev, token);
  const title = ev ? `🎁 ${ev.title}｜プレゼント交換くじ` : '🎁 プレゼント交換くじ';
  const desc = me ? `${me.name}さん専用のくじです。タップして引いてね！` : 'あなた専用のくじです。';
  const set = (v) => ({ element(el) { el.setAttribute('content', v); } });
  const res = new HTMLRewriter()
    .on('title', { element(el) { el.setInnerContent(title); } })
    .on('meta[property="og:title"]', set(title))
    .on('meta[property="og:description"], meta[name="description"]', set(desc))
    .on('meta[property="og:image"]', set(`${url.origin}/og.png`))
    .on('meta[property="og:url"]', set(url.toString()))
    .transform(page);
  const headers = new Headers(res.headers);
  headers.set('Cache-Control', 'no-store');
  return new Response(res.body, { status: 200, headers });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const parts = url.pathname.split('/').filter(Boolean);
    const method = request.method;

    try {
      if (parts[0] === 'api') {
        if (parts[1] === 'events' && parts.length === 2 && method === 'POST') return await createEvent(request, env);
        if (parts[1] === 'admin' && parts.length === 4 && method === 'GET') return await adminView(env, parts[2], parts[3]);
        if (parts[1] === 'member' && parts.length === 4 && method === 'GET') return await memberView(env, parts[2], parts[3]);
        if (parts[1] === 'member' && parts.length === 5 && parts[4] === 'open' && method === 'POST') return await markOpened(env, parts[2], parts[3]);
        return fail('見つかりません', 404);
      }
      if (parts[0] === 'm' && parts.length === 3) return await memberPage(request, env, parts[1], parts[2]);
      if (parts[0] === 'admin' && parts.length === 3) {
        const res = await env.ASSETS.fetch(new URL('/admin', url).toString());
        const headers = new Headers(res.headers);
        headers.set('Cache-Control', 'no-store');
        headers.set('X-Robots-Tag', 'noindex');
        return new Response(res.body, { status: 200, headers });
      }
    } catch (err) {
      console.error(err);
      return fail('サーバーでエラーが起きました。少し待ってからもう一度試してね', 500);
    }
    return env.ASSETS.fetch(request);
  },
};
