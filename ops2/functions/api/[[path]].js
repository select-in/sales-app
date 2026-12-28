// ops.select-in.com/api/* — 로그인 검사 뒤 서명해서 읽기 전용 자료 서버로 전달한다. 검사는 lib/auth.js.
import { J, guard, sign } from '../../lib/auth.js';
const GROUPS = ['core', 'goods', 'gongu', 'source'];
export async function onRequest({ request, env }) {
  const no = await guard(request, env); if (no) return no;                 // 미들웨어가 빠져도 여기서 한 번 더 막는다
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
