// ops.select-in.com/api/* — Cloudflare Pages Function
// 1) Cloudflare Access가 붙인 로그인 증명(JWT)을 직접 검증  2) 대표 허용 목록 확인  3) 서명해서 읽기 전용 서버로 전달
// 환경값(비밀): ACCESS_TEAM, ACCESS_AUD, OWNERS(이메일 쉼표 구분), GATE_URL, GATE_KEY — 하나라도 없으면 전부 거부한다.
const GROUPS = ['core', 'goods', 'gongu', 'source'];
const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
const b64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const txt = s => JSON.parse(new TextDecoder().decode(b64(s)));
let certs = { at: 0, keys: [] };
export async function verify(jwt, env, now = Date.now(), f = fetch) {
  const [h, p, s] = String(jwt || '').split('.'); if (!s) return null;
  const iss = `https://${env.ACCESS_TEAM}.cloudflareaccess.com`; let H, P; try { H = txt(h); P = txt(p); } catch { return null; }
  if (H.alg !== 'RS256') return null;
  if (now - certs.at > 36e5 || !certs.keys.some(k => k.kid === H.kid)) { const r = await f(iss + '/cdn-cgi/access/certs'); if (!r.ok) return null; certs = { at: now, keys: (await r.json()).keys || [] }; }
  const k = certs.keys.find(k => k.kid === H.kid); if (!k) return null;
  const key = await crypto.subtle.importKey('jwk', { kty: k.kty, n: k.n, e: k.e, alg: 'RS256', ext: true }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  if (!await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64(s), new TextEncoder().encode(h + '.' + p))) return null;
  const aud = [].concat(P.aud || []);
  if (P.iss !== iss || !aud.includes(env.ACCESS_AUD) || !(P.exp * 1000 > now) || (P.nbf && P.nbf * 1000 > now + 6e4)) return null;
  return String(P.email || '').toLowerCase() || null;
}
export async function sign(env, payload) {
  const p = JSON.stringify(payload), ts = Date.now(), nonce = crypto.randomUUID();
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(env.GATE_KEY), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const m = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${ts}.${nonce}.${p}`));
  return { ts, nonce, p, sig: [...new Uint8Array(m)].map(b => b.toString(16).padStart(2, '0')).join('') };
}
export async function onRequest({ request, env }) {
  if (!env.ACCESS_TEAM || !env.ACCESS_AUD || !env.OWNERS || !env.GATE_URL || String(env.GATE_KEY || '').length < 32) return J({ error: '서버 설정 전' }, 503);
  const who = await verify(request.headers.get('cf-access-jwt-assertion'), env).catch(() => null);
  if (!who) return J({ error: '로그인 필요' }, 401);
  if (!env.OWNERS.toLowerCase().split(',').map(x => x.trim()).includes(who)) return J({ error: '대표 계정만 볼 수 있어요' }, 403);
  const u = new URL(request.url), path = u.pathname.replace(/^\/api\//, ''); let payload;
  if (path === 'tables' && request.method === 'GET') { const g = u.searchParams.get('g'); if (!GROUPS.includes(g)) return J({ error: '없는 자료' }, 400); payload = { action: 'tables', group: g }; }
  else if (path === 'state' && request.method === 'GET') payload = { action: 'state_get' };
  else if (path === 'state' && request.method === 'POST') {
    if (request.headers.get('origin') !== u.origin || request.headers.get('x-ops2') !== '1') return J({ error: '허용되지 않은 요청' }, 403);
    const t = await request.text(); if (t.length > 250000) return J({ error: '너무 큼' }, 413);
    try { payload = { action: 'state_put', store: JSON.parse(t).store }; } catch { return J({ error: '형식 오류' }, 400); }
  } else return J({ error: '없는 주소' }, 404);
  try { const r = await fetch(env.GATE_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(await sign(env, payload)) }), j = await r.json(); return J(j, j.error ? 502 : 200); } catch { return J({ error: '자료 서버 응답 없음' }, 502); }
}
