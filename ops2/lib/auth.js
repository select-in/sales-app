// 로그인 증명(Cloudflare Access JWT) 검증과 자료 서버 요청 서명. 화면 파일과 /api 가 같은 검사를 쓴다.
// 환경값(비밀): ACCESS_TEAM, ACCESS_AUD, OWNERS(이메일 쉼표 구분), GATE_URL, GATE_KEY — 하나라도 없으면 전부 거부한다.
// 응답 보안 머리글. 정적 파일의 _headers 가 빠지는 경우에도 같은 값이 붙도록 코드에서 한 번 더 넣는다
export const SAFE = {
  'cache-control': 'no-store, private', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'x-robots-tag': 'noindex, nofollow', 'x-frame-options': 'DENY', 'strict-transport-security': 'max-age=31536000', 'cross-origin-opener-policy': 'same-origin', 'cross-origin-resource-policy': 'same-origin', 'permissions-policy': 'camera=(), microphone=(), geolocation=(), payment=()',
  'content-security-policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; font-src https://cdn.jsdelivr.net; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"
};
export const harden = r => { const x = new Response(r.body, r); for (const k in SAFE) x.headers.set(k, SAFE[k]); x.headers.delete('access-control-allow-origin'); return x; };
export const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json; charset=utf-8', ...SAFE } });
const b64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const txt = s => JSON.parse(new TextDecoder().decode(b64(s)));
let certs = { at: 0, tried: 0, iss: '', keys: [] };
export const resetCerts = () => { certs = { at: 0, tried: 0, iss: '', keys: [] }; };
async function keyFor(iss, kid, now, f) {
  const have = () => certs.iss === iss && now - certs.at < 36e5 ? certs.keys.find(k => k.kid === kid) : null;
  if (have()) return have();
  if (certs.iss === iss && now - certs.tried < 3e4) return null;      // 모르는 키 번호로 인증 서버를 계속 두드리지 못하게 30초에 한 번만
  certs.tried = now; const r = await f(iss + '/cdn-cgi/access/certs'); if (!r.ok) return null;
  certs = { at: now, tried: now, iss, keys: (await r.json()).keys || [] }; return have();
}
export async function verify(jwt, env, now = Date.now(), f = fetch) {
  const part = String(jwt || '').split('.'); if (part.length !== 3 || !part[2]) return null; const [h, p, s] = part;
  const iss = `https://${env.ACCESS_TEAM}.cloudflareaccess.com`; let H, P; try { H = txt(h); P = txt(p); } catch { return null; }
  if (H.alg !== 'RS256' || typeof H.kid !== 'string') return null;
  const k = await keyFor(iss, H.kid, now, f); if (!k || k.kty !== 'RSA') return null;
  const key = await crypto.subtle.importKey('jwk', { kty: k.kty, n: k.n, e: k.e, alg: 'RS256', ext: true }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  if (!await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64(s), new TextEncoder().encode(h + '.' + p))) return null;
  const num = v => typeof v === 'number' && Number.isFinite(v);
  if (P.iss !== iss || ![].concat(P.aud || []).includes(env.ACCESS_AUD) || !num(P.exp) || P.exp * 1000 <= now) return null;
  if ((P.nbf != null && !(num(P.nbf) && P.nbf * 1000 <= now + 6e4)) || (P.iat != null && !(num(P.iat) && P.iat * 1000 <= now + 6e4)) || (P.type != null && P.type !== 'app')) return null;
  return typeof P.email === 'string' && P.email.includes('@') ? P.email.toLowerCase() : null;
}
export async function sign(env, payload) {
  const p = JSON.stringify(payload), ts = Date.now(), nonce = crypto.randomUUID();
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(env.GATE_KEY), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const m = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`ops2.v1.${ts}.${nonce}.${p}`));
  return { ts, nonce, p, sig: [...new Uint8Array(m)].map(b => b.toString(16).padStart(2, '0')).join('') };
}
/* 통과하면 null, 아니면 거부 응답 */
export async function guard(request, env) {
  if (!env.ACCESS_TEAM || !env.ACCESS_AUD || !env.OWNERS || !env.GATE_URL || !/^https:\/\//.test(env.GATE_URL) || String(env.GATE_KEY || '').length < 32) return J({ error: '서버 설정 전' }, 503);
  const who = await verify(request.headers.get('cf-access-jwt-assertion'), env).catch(() => null);
  if (!who) return J({ error: '로그인 필요' }, 401);
  if (!env.OWNERS.toLowerCase().split(',').map(x => x.trim()).filter(x => x.includes('@')).includes(who)) return J({ error: '대표 계정만 볼 수 있어요' }, 403);
  return null;
}
